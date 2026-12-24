# Production: Sampling, Storage, Alerts

## Sampling

Start without it, and add it when volume or cost calls for it. Random sampling can drop the one request that explains an outage, so decide **after** the work completes, when its outcome is known (tail sampling).

Always keep errors, slow requests (above roughly the service's p99), key customers, and active rollouts. Keep 1-5% of the rest. `examples/typescript/src/sampling.ts` implements this:

```typescript
emitWideEvent(event, { sample: sampleRate });
```

- Store `sample_rate` on the event. Without it counts are wrong: an event kept at 0.05 stands for 20 requests
- Never sample audit events or batch summaries
- If traffic varies widely, lower the baseline rate as volume rises
- This decides per service. To keep or drop a whole distributed trace, sample in a collector that sees all of its spans

## Storage and Retention

- Send all services to one searchable store. High-cardinality fields are cheap in columnar stores such as ClickHouse or BigQuery and expensive in systems built for string search
- Set retention per category, in infrastructure as code. Vendor defaults range from weeks to forever, and privacy or audit rules may set a minimum or maximum
- Archive wide events for analytics asynchronously, never in the request path
- Restrict and audit access, and encrypt logs in transit and at rest

## Alerts

- Alert on error rate above the normal baseline rather than on every error line
- Alert on silence: a service that stopped emitting events may be down
- Use metrics for continuous signals such as request rate and latency, and events to find out why a metric moved
- Exclude 4xx from latency charts: they fail fast and make an endpoint look healthier than it is

## Cost of Logging

Load-test with production logging enabled, and watch log volume, dropped events, and time spent logging in the request path.
