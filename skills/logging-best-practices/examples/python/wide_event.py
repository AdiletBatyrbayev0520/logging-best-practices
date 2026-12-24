"""One JSON log event per request for FastAPI or Starlette, using the standard library.

    app = FastAPI()
    setup_logging()
    app.add_middleware(WideEventMiddleware)   # add last, so that it wraps the others

    add_context(user={"id": user.id})         # in a handler or exception handler
"""
import asyncio
import json
import logging
import os
import re
import sys
import time
import traceback
import uuid
from contextvars import ContextVar
from datetime import date, datetime, timezone
from decimal import Decimal

logger = logging.getLogger("app.request")
STILL_RUNNING_SECONDS = 10
VALID_REQUEST_ID = re.compile(r"[\w-]{8,128}", re.ASCII)
_event: ContextVar[dict | None] = ContextVar("wide_event", default=None)


def add_context(**fields) -> None:
    """Add fields to the current request's event. Does nothing outside a request."""
    event = _event.get()
    if event is not None:
        event.update(fields)


def _to_json(value):
    if isinstance(value, (uuid.UUID, date, Decimal)):
        return str(value)
    return f"<{type(value).__name__}>"  # never the repr of an object: it can hold personal data


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {
            "timestamp": datetime.fromtimestamp(record.created, timezone.utc).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "message": record.getMessage(),
            "service": os.getenv("SERVICE_NAME"),
            "version": os.getenv("SERVICE_VERSION"),
            **getattr(record, "fields", {}),
        }
        if record.exc_info:
            line["stack"] = self.formatException(record.exc_info)
        return json.dumps(line, default=_to_json)


def setup_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), handlers=[handler], force=True)
    # The wide event replaces uvicorn's access line, which includes the query string
    logging.getLogger("uvicorn.access").disabled = True
    # Route uvicorn's other messages here, minus tracebacks that an event already carries
    for name in ("uvicorn", "uvicorn.error"):
        logging.getLogger(name).handlers.clear()
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.error").addFilter(
        lambda record: not (record.exc_info and getattr(record.exc_info[1], "logged_in_event", False))
    )


class WideEventMiddleware:
    """Plain ASGI middleware: unlike BaseHTTPMiddleware, it sees exceptions and streamed bodies."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        # The header is untrusted input: reuse it only if it is well formed
        incoming = dict(scope["headers"]).get(b"x-request-id", b"").decode("latin-1")
        request_id = incoming if VALID_REQUEST_ID.fullmatch(incoming) else str(uuid.uuid4())
        event = {"request_id": request_id, "method": scope["method"]}
        token = _event.set(event)
        started = time.perf_counter()

        async def send_with_id(message):
            if message["type"] == "http.response.start":
                event["status_code"] = message["status"]
                message = {**message, "headers": [*message.get("headers", []), (b"x-request-id", request_id.encode())]}
            await send(message)

        # A request that hangs never reaches the event below, so leave a trace of it
        still_running = asyncio.get_running_loop().call_later(
            STILL_RUNNING_SECONDS,
            lambda: logger.warning("request still running", extra={"fields": {**event, "path": scope["path"]}}),
        )
        try:
            await self.app(scope, receive, send_with_id)
        except Exception as error:
            event["status_code"] = 500
            event["error"] = {
                "type": type(error).__name__,
                "message": str(error),  # database errors can embed input: sanitize if yours do
                "stack": "".join(traceback.format_tb(error.__traceback__)),
            }
            error.logged_in_event = True
            raise
        finally:
            still_running.cancel()
            _event.reset(token)
            self._emit(event, scope, started)

    @staticmethod
    def _emit(event, scope, started):
        try:
            status = event.setdefault("status_code", 499)  # no response: the client went away
            # Prefer the template, because raw paths can contain names or emails. No query string.
            event["route"] = getattr(scope.get("route"), "path", None) or scope["path"]
            event["outcome"] = "success" if status < 400 else "error"
            event["duration_ms"] = round((time.perf_counter() - started) * 1000, 1)
            level = logging.ERROR if status >= 500 else logging.INFO
            logger.log(level, "request completed", extra={"fields": event})
        except Exception as error:  # logging must never break the request
            print(json.dumps({"event": "wide_event_emit_failed", "error": type(error).__name__}), file=sys.stderr)
