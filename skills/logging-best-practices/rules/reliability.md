---
title: Reliable Emission
impact: HIGH
tags: logging, reliability, error-handling, warehouse
---

## Reliable Emission

**Impact: HIGH**

The wide event is often the only record of a request. Losing it during an incident leaves you blind, and letting it break a request is worse.

### Logging Must Never Fail the Request

Wrap emission in its own error handler, separate from the request's. Report failures through a path that someone watches, and fix them promptly.

```typescript
// lib/emitWideEvent.ts
import { logger } from './logger';

export function emitWideEvent(event: Record<string, unknown>) {
  // Jobs and messages have no status_code: use their outcome (see units-of-work.md)
  const failed = event.status_code === undefined
    ? event.outcome === 'error'
    : Number(event.status_code) >= 500;
  try {
    // Failures at error level so level-based alerts fire
    logger[failed ? 'error' : 'info'](event);
  } catch (error) {
    // The logger itself failed, so this is the one place that bypasses it.
    // Alert on this line.
    console.error(JSON.stringify({
      event: 'wide_event_emit_failed',
      request_id: String(event.request_id),
      error_message: error instanceof Error ? error.message : String(error),
    }));
  }
}
```

Call it from the middleware's `finally` block. An exception thrown inside `finally` would otherwise replace the real response or the original error.

### Archive Events for Analytics

Wide events are compact enough to keep long after verbose logs are deleted. For long-term questions (adoption of a client version, usage per customer), copy them to a warehouse:

- Send them asynchronously, through a stream or a log shipper, never in the request path
- Load them in batches into object storage or a SQL warehouse
- Apply the same sensitive-data rules: an archive lives longer and has more readers

### Buffered Logging Needs a Flush

Synchronous logging ties request latency to the log destination. Asynchronous logging removes that, but a crash loses whatever is still in the buffer.

```typescript
const destination = pino.destination({ sync: false, minLength: 4096 });
export const logger = pino({ level: 'info' }, destination);

process.on('SIGTERM', () => {
  server.close(() => {
    destination.flushSync();  // after in-flight requests have emitted their events
    process.exit(0);
  });
});
```

- Use async on hot paths only, and always flush on shutdown
- Write audit events synchronously; consider the same for `error` and `fatal`
