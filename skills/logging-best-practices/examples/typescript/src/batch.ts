import { randomUUID } from 'node:crypto';
import { describeError, emitWideEvent, type WideEvent } from './emitWideEvent.js';

export type Message = { id: string; correlation_id?: string };

/** One event per message plus one summary, linked by batch_id. Returns the messages that failed. */
export async function handleBatch<M extends Message>(
  queue: string,
  messages: M[],
  processMessage: (message: M, event: WideEvent) => Promise<void>,
): Promise<M[]> {
  const batch_id = randomUUID();
  const startTime = Date.now();
  const failed: M[] = [];

  for (const message of messages) {
    const itemStart = Date.now();
    const event: WideEvent = {
      kind: 'queue_message',
      queue,
      batch_id,
      message_id: message.id,
      correlation_id: message.correlation_id,
    };
    try {
      await processMessage(message, event); // adds business context to the event
      event.outcome = 'success';
    } catch (error) {
      failed.push(message);
      event.outcome = 'error';
      event.error = describeError(error);
    } finally {
      event.duration_ms = Date.now() - itemStart;
      emitWideEvent(event);
    }
  }

  // Never sampled: one line per batch
  emitWideEvent({
    kind: 'queue_batch',
    queue,
    batch_id,
    batch_size: messages.length,
    failed_count: failed.length,
    outcome: failed.length === 0 ? 'success' : 'partial_failure',
    duration_ms: Date.now() - startTime,
  });

  return failed; // the caller retries or dead-letters these
}
