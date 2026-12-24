import { logger } from './logger.js';

export type WideEvent = Record<string, unknown>;

export function describeError(error: unknown) {
  return error instanceof Error
    ? { type: error.name, message: error.message }
    : { type: 'NonError', message: String(error) };
}

/** Writes the event once at the right level. Never throws. */
export function emitWideEvent(
  event: WideEvent,
  { sample }: { sample?: (event: WideEvent) => number } = {},
) {
  try {
    if (sample) {
      const rate = sample(event);
      if (rate === 0) return;
      event.sample_rate = rate;
    }
    // Jobs and messages have no status_code: use their outcome
    const failed = event.status_code === undefined
      ? event.outcome === 'error'
      : Number(event.status_code) >= 500;
    logger[failed ? 'error' : 'info'](event);
  } catch (error) {
    // Logging itself failed, so this is the one place that bypasses the logger.
    // Alert on this line.
    console.error(JSON.stringify({
      event: 'wide_event_emit_failed',
      request_id: event.request_id,
      error: describeError(error),
    }));
  }
}
