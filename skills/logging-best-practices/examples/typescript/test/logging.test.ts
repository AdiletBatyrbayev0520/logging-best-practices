import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { sampleRate } from '../src/sampling.js';

const run = spawnSync(process.execPath, [fileURLToPath(new URL('./scenario.js', import.meta.url))], {
  encoding: 'utf8',
  env: { ...process.env, SERVICE_NAME: 'test-service' },
});
const lines = run.stdout.trim().split('\n');
const events = lines.map((line) => JSON.parse(line));
const byPath = (path: string) => events.filter((e) => e.path === path);

test('each request emits exactly one event', () => {
  assert.equal(run.status, 0, run.stderr);
  for (const path of ['/ok', '/missing', '/boom']) assert.equal(byPath(path).length, 1);
});

test('a thrown handler error is recorded at error level', () => {
  const [event] = byPath('/boom');
  assert.equal(event.level, 'error');
  assert.equal(event.status_code, 500);
  assert.deepEqual(event.error, { type: 'TypeError', message: 'db down' });
});

test('4xx stays at info', () => {
  assert.equal(byPath('/missing')[0].level, 'info');
});

test('well-formed request IDs are reused, others replaced', () => {
  assert.equal(byPath('/ok')[0].request_id, 'req_valid_1');
  assert.match(byPath('/missing')[0].request_id, /^[0-9a-f-]{36}$/);
});

test('sensitive values do not reach the output', () => {
  assert.ok(!run.stdout.includes('person@example.com'));
  assert.ok(!run.stdout.includes('secret'));
});

test('a request that hangs leaves a warning before its event', () => {
  assert.deepEqual(byPath('/slow').map((e) => e.level), ['warn', 'info']);
});

test('successful health checks are skipped', () => {
  assert.equal(byPath('/health').length, 0);
});

test('environment keys are not duplicated', () => {
  for (const line of lines) assert.equal(line.split('"service":').length - 1, 1);
});

test('a batch emits one event per message plus a summary', () => {
  const items = events.filter((e) => e.kind === 'queue_message');
  const [summary] = events.filter((e) => e.kind === 'queue_batch');
  assert.deepEqual(items.map((e) => e.level), ['info', 'error']);
  assert.equal(summary.failed_count, 1);
  assert.ok(items.every((e) => e.batch_id === summary.batch_id));
});

test('a logging failure does not throw and is reported', () => {
  assert.match(run.stderr, /wide_event_emit_failed.*req_broken/);
});

test('sampling keeps errors and slow requests', () => {
  assert.equal(sampleRate({ status_code: 500 }), 1);
  assert.equal(sampleRate({ status_code: 200, duration_ms: 5000 }), 1);
  const kept = Array.from({ length: 20000 }, () => sampleRate({ status_code: 200, duration_ms: 5 }))
    .filter((rate) => rate > 0).length;
  assert.ok(kept > 600 && kept < 1400, `kept ${kept}`);
});
