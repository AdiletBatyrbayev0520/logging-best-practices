# Setup: Logger, Middleware, Levels

Working code: `examples/typescript/src/` and `examples/python/wide_event.py`. File names below refer to the TypeScript version.

## One Logger

Configure one logger at startup and import it everywhere, so format, level, and redaction are set in one place (`logger.ts`).

- Put environment fields (service, version, commit hash, region, instance) in the logger's base config. Do not add them in middleware as well, or the keys appear twice in the JSON
- Some integrations copy the base fields into a child logger, which also duplicates them. `hono-pino` does: with it, leave `base` empty and return the environment fields from pino's `mixin`. Check one real line for repeated keys
- Output single-line JSON. Pretty-print only in local development
- Record event time in UTC with millisecond precision, at the source. Receive times added by collectors are wrong for ordering, because buffering reorders events
- In containers, write to stdout and let the platform collect it. On hosts that write files, rotate them

## Middleware

The middleware (`middleware.ts`) creates the event, exposes it to handlers, and emits it once:

1. Take the request ID from the incoming header if it is well formed, otherwise generate one. The header is untrusted input
2. Create the event with the ID, method, path, and timestamp, and attach it to the request context
3. Run the handler
4. Record status, outcome, and error
5. In `finally`, record the duration and emit

**Check how the framework reports handler errors.** Some do not rethrow them to middleware. In Hono, `await next()` does not throw when a handler fails: the error is on `c.error`, so a `catch` block alone silently loses it. Verify with a handler that throws.

If the response is streamed, `finally` runs before the stream ends. Emit when the stream closes instead, or the duration and outcome are wrong.

An event written at the end says nothing about a request that never ends. Put timeouts on database and outbound calls, so that a hang becomes a logged failure, and have the middleware write one `warn` line if a request is still running after about 10 seconds.

Turn off the server's own access log if the wide event replaces it. Access lines usually include the query string, which can carry tokens. Also check that the server does not print a second copy of the traceback.

Skip successful health checks. They can outnumber real traffic and say almost nothing; keep the failures.

## Safe Emission

An exception thrown inside `finally` replaces the real response or the original error. `emitWideEvent.ts` therefore wraps the logger call in its own `try/catch` and reports a failure on stderr. Alert on that line: losing events unnoticed means having none during an incident.

## Levels

| Level | Use |
|---|---|
| `info` | Wide events for success and client errors (4xx) |
| `error` | Wide events for 5xx and failed jobs or messages |
| `warn` | Outside a unit of work: abnormal but handled, needs attention (pool nearly exhausted) |
| `fatal` | The process is about to exit |
| `debug` | Investigation detail, off in production |

If something about a request is worth knowing, put it in the wide event instead of a `debug` line. Make the level changeable without a redeploy.

Lines outside a wide event follow the same rules. Keep the message constant and put variables in fields, so lines can be grouped:

```typescript
logger.warn({ pool: 'primary', in_use: 48, max: 50 }, 'connection pool nearly exhausted');
```

## Buffered Logging

Synchronous logging ties request latency to the log destination. Asynchronous logging removes that, but a crash loses the buffer. Use it on hot paths, flush on shutdown, and keep audit events synchronous.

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
