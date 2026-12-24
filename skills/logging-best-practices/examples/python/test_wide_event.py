"""pip install fastapi httpx pytest && pytest"""
import io
import json
import logging

import pytest
import wide_event
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient


@pytest.fixture
def output():
    return io.StringIO()


@pytest.fixture
def client(output):
    app = FastAPI()
    wide_event.setup_logging()
    logging.getLogger().handlers[0].setStream(output)
    app.add_middleware(wide_event.WideEventMiddleware)

    @app.get("/items/{item_id}")
    def get_item(item_id: int):  # sync handlers run in a thread and still reach the event
        wide_event.add_context(item={"id": item_id})
        if item_id == 404:
            raise HTTPException(404)
        return {"id": item_id}

    @app.get("/boom")
    async def boom():
        raise RuntimeError("db down")

    @app.get("/slow")
    async def slow():
        await wide_event.asyncio.sleep(0.15)

    return TestClient(app, raise_server_exceptions=False)


def events(output):
    return [json.loads(line) for line in output.getvalue().splitlines() if '"request_id"' in line]


def test_success_emits_one_event_without_secrets(client, output):
    response = client.get("/items/7?token=SECRET", headers={"x-request-id": "req-valid-1", "authorization": "SECRET"})
    [event] = events(output)
    assert response.headers["x-request-id"] == event["request_id"] == "req-valid-1"
    assert (event["level"], event["route"], event["item"]) == ("info", "/items/{item_id}", {"id": 7})
    assert "SECRET" not in json.dumps(event)


def test_failure_carries_its_cause_at_error_level(client, output):
    assert client.get("/boom").status_code == 500
    [event] = events(output)
    assert (event["level"], event["status_code"]) == ("error", 500)
    assert (event["error"]["type"], event["error"]["message"]) == ("RuntimeError", "db down")


def test_client_errors_stay_at_info_and_bad_ids_are_replaced(client, output):
    client.get("/items/404", headers={"x-request-id": 'bad "id"'})
    [event] = events(output)
    assert (event["level"], event["outcome"]) == ("info", "error")
    assert "bad" not in event["request_id"]


def test_a_hanging_request_leaves_a_warning(client, output, monkeypatch):
    monkeypatch.setattr(wide_event, "STILL_RUNNING_SECONDS", 0.05)
    client.get("/slow")
    assert [event["level"] for event in events(output)] == ["warning", "info"]


def test_objects_are_not_dumped_and_a_logging_failure_is_contained(client, capsys, monkeypatch):
    class User:
        def __repr__(self):
            return "person@example.com"

    assert "person" not in json.dumps({"user": User()}, default=wide_event._to_json)
    monkeypatch.setattr(wide_event.logger, "log", lambda *a, **k: 1 / 0)
    assert client.get("/items/1").status_code == 200
    assert "wide_event_emit_failed" in capsys.readouterr().err
