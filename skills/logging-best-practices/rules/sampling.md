---
title: Sampling
impact: HIGH
tags: logging, sampling, cost, tail-sampling
---

## Sampling

**Impact: HIGH**

Sampling controls cost by keeping only some events. Random sampling alone can drop the one request that explains an outage, so decide **after** the request completes (tail sampling), when its outcome is known.

### Keep What Matters, Sample the Rest

```typescript
// lib/sampling.ts
const SLOW_MS = 2000;          // set near this service's p99
const BASELINE_RATE = 0.05;    // healthy, fast requests: 1-5%

// Returns the rate the event was kept at, or 0 to drop it
export function sampleRate(event: Record<string, any>): number {
  if (event.status_code >= 500 || event.error) return 1;           // all errors
  if (event.duration_ms > SLOW_MS) return 1;                       // all slow requests
  if (event.user?.subscription === 'enterprise') return 1;         // key customers
  if (event.feature_flags?.new_checkout_flow) return 1;            // active rollouts
  return Math.random() < BASELINE_RATE ? BASELINE_RATE : 0;
}
```

Apply it at the top of the `try` block in `emitWideEvent`:

```typescript
const rate = sampleRate(event);
if (rate === 0) return;
event.sample_rate = rate;
```

- Store `sample_rate` on the event. Without it, counts are wrong: each event kept at 0.05 stands for 20 requests
- Start without sampling. Add it when volume or cost calls for it
- Never sample audit events
- This decides per service. To keep or drop a whole distributed trace together, sample in a collector that sees all of its spans

### Adapt the Rate to Load

A fixed baseline rate keeps too little at night and too much during a spike. Where traffic varies widely, lower the baseline as volume rises, for example by targeting a fixed number of kept healthy events per second. Keep the always-keep rules unchanged, and record the actual rate in `sample_rate`.
