# Queues, Jobs, and Tracing

## Units of Work Other Than Requests

Emit one event per message consumed, scheduled or background job run, and webhook delivery. Create the context at the start, enrich it, and emit it in `finally`, as for a request. Replace the HTTP fields with `kind`, the queue or job name, and an explicit `outcome`. Without a `status_code`, `emitWideEvent` chooses the level from `outcome`.

## Batches: 1 + N Events

One event cannot describe every item of a batch. Emit one summary for the batch and one event per item, linked by `batch_id`. See `examples/typescript/src/batch.ts`.

- Use this only for repeated, identical items. Something that happens once per unit of work belongs in its main event
- For large batches, sample the successful items and keep every failure
- Logging a failed item does not handle it: still retry or dead-letter the message

## Correlation

Pass `request_id` to downstream services in a header and use the same field name on both sides.

HTTP context is lost at queues, batch jobs, and webhooks, so put the ID in the payload too:

```typescript
await queue.send({ ...job, correlation_id: wideEvent.request_id });

// Consumer
wideEvent.correlation_id = message.correlation_id;
```

## Work That Can Kill the Process

`finally` does not run on an out-of-memory kill or `SIGKILL`. For work that can crash the process (running untrusted code, large files, model inference), also log a small start event with the same ID. A start without an end identifies the victim.

If a supervisor launches the work, let the supervisor emit the final event: it survives the crash and knows the exit code or signal.

## OpenTelemetry

OpenTelemetry collects and transports telemetry. It does not decide what is worth recording, and default instrumentation captures little beyond name, duration, and status.

Tracing shows how a request moved between services; a wide event explains what happened inside one. If the service already uses OpenTelemetry, add context to the active span rather than maintaining two parallel records:

```typescript
import { trace } from '@opentelemetry/api';

const span = trace.getActiveSpan();
span?.setAttributes({ 'user.subscription': user.subscription, 'cart.total_cents': cart.total });
wideEvent.trace_id = span?.spanContext().traceId;  // if you also emit a log event
```
