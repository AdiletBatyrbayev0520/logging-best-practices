---
title: Units of Work Beyond HTTP
impact: HIGH
tags: logging, queues, jobs, batch
---

## Units of Work Beyond HTTP

**Impact: HIGH**

The pattern applies to any unit of work, not only HTTP requests. Emit one event per:

- Message (or batch) consumed from a queue or stream
- Run of a scheduled or background job
- Webhook delivery

Use the same shape as for requests: create the context at the start, enrich it, emit once in `finally`. Replace the HTTP fields with `kind`, a job or queue name, and an explicit `outcome`. These events have no `status_code`, so `emitWideEvent` (see `reliability.md`) chooses the level from `outcome`.

### Batches: 1 + N Events

When a unit contains many identical items, one event cannot describe each of them. Emit one summary for the batch and one event per item, linked by an ID:

```typescript
async function handleBatch(messages: Message[]) {
  const batch_id = crypto.randomUUID();
  const startTime = Date.now();
  let failed = 0;

  for (const message of messages) {
    const itemStart = Date.now();
    const item: Record<string, unknown> = {
      kind: 'queue_message', queue: 'orders', batch_id,
      message_id: message.id, correlation_id: message.correlation_id,
    };
    try {
      await processMessage(message, item);  // adds business context to `item`
      item.outcome = 'success';
    } catch (error) {
      failed++;
      item.outcome = 'error';
      item.error = describeError(error);
      // Retry or dead-letter the message here; do not swallow the failure
    } finally {
      item.duration_ms = Date.now() - itemStart;
      emitWideEvent(item);
    }
  }

  // The summary is one line per batch, so it is not sampled
  logger.info({
    kind: 'queue_batch', queue: 'orders', batch_id,
    batch_size: messages.length, failed_count: failed,
    outcome: failed === 0 ? 'success' : 'partial_failure',
    duration_ms: Date.now() - startTime,
  });
}
```

Use 1 + N only for repeated, identical items. Something that happens once per request belongs in the main event. For large batches, sample the successful items and keep all failures.
