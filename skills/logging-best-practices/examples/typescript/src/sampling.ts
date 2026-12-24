import type { WideEvent } from './emitWideEvent.js';

const SLOW_MS = 2000; // set near the service's p99
const BASELINE_RATE = 0.05; // healthy, fast requests

/** Returns the rate the event is kept at, or 0 to drop it. Adapt the rules to your service. */
export function sampleRate(event: WideEvent): number {
  const user = event.user as { subscription?: string } | undefined;
  const flags = event.feature_flags as Record<string, boolean> | undefined;

  if (Number(event.status_code) >= 500 || event.error) return 1; // all errors
  if (Number(event.duration_ms) > SLOW_MS) return 1; // all slow requests
  if (user?.subscription === 'enterprise') return 1; // key customers
  if (flags?.new_checkout_flow) return 1; // active rollouts
  return Math.random() < BASELINE_RATE ? BASELINE_RATE : 0;
}
