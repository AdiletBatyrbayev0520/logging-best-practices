// Produces real log output; logging.test.ts runs this in a child process and checks it.
import { Hono } from 'hono';
import { handleBatch } from '../src/batch.js';
import { emitWideEvent } from '../src/emitWideEvent.js';
import { wideEventMiddleware, type WideEventEnv } from '../src/middleware.js';

const app = new Hono<WideEventEnv>();
app.use('*', wideEventMiddleware({ stillRunningMs: 50 }));
app.get('/ok', (c) => {
  c.get('wideEvent').user = { id: 'user_1', email: 'person@example.com' };
  return c.text('ok');
});
app.get('/boom', () => {
  throw new TypeError('db down');
});
app.get('/slow', async (c) => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return c.text('ok');
});
app.get('/health', (c) => c.text('ok'));

await app.request('/ok?token=secret', { headers: { 'x-request-id': 'req_valid_1' } });
await app.request('/missing', { headers: { 'x-request-id': 'bad id!' } });
await app.request('/boom');
await app.request('/slow');
await app.request('/health');

await handleBatch('orders', [{ id: 'm1' }, { id: 'm2' }], async (message) => {
  if (message.id === 'm2') throw new Error('bad message');
});

emitWideEvent({
  request_id: 'req_broken',
  get user() {
    throw new Error('getter failed');
  },
});
