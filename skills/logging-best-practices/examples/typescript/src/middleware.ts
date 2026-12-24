import { randomUUID } from 'node:crypto';
import type { Context, Next } from 'hono';
import { describeError, emitWideEvent, type WideEvent } from './emitWideEvent.js';
import { logger } from './logger.js';

export type WideEventEnv = { Variables: { requestId: string; wideEvent: WideEvent } };

const VALID_REQUEST_ID = /^[\w-]{8,128}$/;
const HEALTH_CHECK_PATHS = new Set(['/health']);

export function wideEventMiddleware({ stillRunningMs = 10_000 } = {}) {
  return async (c: Context<WideEventEnv>, next: Next) => {
    const startTime = Date.now();

    // The header is untrusted input: reuse it only if it is well formed
    const incomingId = c.req.header('x-request-id');
    const requestId = incomingId && VALID_REQUEST_ID.test(incomingId) ? incomingId : randomUUID();

    const wideEvent: WideEvent = {
      request_id: requestId,
      timestamp: new Date().toISOString(),
      method: c.req.method,
      path: c.req.path, // no query string: it can carry tokens and emails
      user_agent: c.req.header('user-agent'),
    };
    c.set('requestId', requestId);
    c.set('wideEvent', wideEvent);

    // A request that hangs never reaches the event below, so leave a trace of it
    const stillRunning = setTimeout(() => {
      logger.warn({ request_id: requestId, method: c.req.method, path: c.req.path }, 'request still running');
    }, stillRunningMs);

    try {
      await next();
      wideEvent.status_code = c.res.status;
      wideEvent.outcome = c.res.status < 400 ? 'success' : 'error';
      // Hono catches handler errors itself, so next() does not throw them.
      // It exposes them on c.error instead.
      if (c.error) wideEvent.error = describeError(c.error);
    } catch (error) {
      // Fallback for frameworks where next() rejects
      wideEvent.status_code = 500;
      wideEvent.outcome = 'error';
      wideEvent.error = describeError(error);
      throw error;
    } finally {
      clearTimeout(stillRunning);
      wideEvent.duration_ms = Date.now() - startTime;
      const healthy = HEALTH_CHECK_PATHS.has(c.req.path) && wideEvent.outcome === 'success';
      if (!healthy) emitWideEvent(wideEvent);
    }
  };
}
