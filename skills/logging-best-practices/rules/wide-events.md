---
title: Wide Events / Canonical Log Lines
impact: CRITICAL
tags: logging, wide-events, canonical-log-lines
---

## Wide Events / Canonical Log Lines

**Impact: CRITICAL**

Wide events (also called canonical log lines) are the foundation of effective logging. For each request, emit **a single context-rich event per service**. Instead of scattering 10-20 log lines throughout your request handler, consolidate everything into one comprehensive event emitted at the end of the request.

### The Pattern

Build the event throughout the request lifecycle, then emit once at completion in a `finally` block. This ensures the event is always emitted with complete context, even during failures.

**Incorrect:**

```typescript
app.post('/articles', async (c) => {
  console.log('Received POST /articles request');

  const body = await c.req.json();
  console.log('Request body parsed', { title: body.title });

  const user = await getUser(c.get('userId'));
  console.log('User fetched', { userId: user.id });

  const article = await database.saveArticle({ ...body, ownerId: user.id });
  console.log('Article saved', { articleId: article.id });

  await cache.set(article.id, article);
  console.log('Cache updated');

  console.log('Request completed successfully');
  return c.json({ article }, 201);
});
// 6 disconnected log lines with scattered context
// Cannot query: "show me all article creates by free trial users"
```

**Correct:**

```typescript
app.post('/articles', async (c) => {
  const startTime = Date.now();
  const wideEvent: Record<string, unknown> = {
    method: 'POST',
    path: '/articles',
    service: 'articles',
    request_id: c.get('requestId'),
  };

  try {
    const body = await c.req.json();
    const user = await getUser(c.get('userId'));
    wideEvent.user = {
      id: user.id,
      subscription: user.subscription,
      trial: user.trial,
    };

    const article = await database.saveArticle({ ...body, ownerId: user.id });
    wideEvent.article = {
      id: article.id,
      published: article.published,
    };

    await cache.set(article.id, article);
    wideEvent.cache = { operation: 'write', key: article.id };

    wideEvent.status_code = 201;
    wideEvent.outcome = 'success';
    return c.json({ article }, 201);
  } catch (error) {
    wideEvent.status_code = 500;
    wideEvent.outcome = 'error';
    wideEvent.error = { message: error.message, type: error.name };
    throw error;
  } finally {
    wideEvent.duration_ms = Date.now() - startTime;
    wideEvent.timestamp = new Date().toISOString();
    // Pass the object: a JSON.stringify'd event becomes one unqueryable string
    logger[Number(wideEvent.status_code) >= 500 ? 'error' : 'info'](wideEvent);
  }
});
// Single event with all context - queryable by any field
```

### Connect Events with Request ID

Every wide event must include a unique request ID that is propagated across all service hops. This is the only way to reconstruct the full journey of a request through a distributed system.

```typescript
// Service A - generate and propagate
const requestId = c.get('requestId') || crypto.randomUUID();
wideEvent.request_id = requestId;

await fetch('http://downstream-service/endpoint', {
  headers: { 'x-request-id': requestId },
  body: JSON.stringify(data),
});

// Service B - extract and use
const requestId = c.req.header('x-request-id');
wideEvent.request_id = requestId;  // Same ID links events together
```

### Emit in Finally Block

Always emit wide events in a `finally` block or equivalent. This ensures the event is emitted with complete context regardless of success or failure.

Reference: [Stripe Blog - Canonical Log Lines](https://stripe.com/blog/canonical-log-lines)

### Wide Events and OpenTelemetry

OpenTelemetry collects and transports telemetry. It does not decide what is worth recording: default instrumentation captures little beyond span name, duration, and status. Business context is still your job.

Tracing shows how a request moved between services; a wide event explains what happened inside one. They complement each other. If the service already uses OpenTelemetry, add the context to the active span rather than maintaining two parallel records:

```typescript
import { trace } from '@opentelemetry/api';

const span = trace.getActiveSpan();
span?.setAttributes({ 'user.subscription': user.subscription, 'cart.total_cents': cart.total });
wideEvent.trace_id = span?.spanContext().traceId;  // if you also emit a log event
```

### Store Events Where They Can Be Queried

High-cardinality fields are slow and costly in systems built for string search, but cheap in columnar stores such as ClickHouse or BigQuery. If a backend charges per unique value, change the backend or the indexing, not the event.

### Keep Correlation Across Async Boundaries

HTTP instrumentation propagates the W3C `traceparent` header, but context is often lost at queues, batch jobs, and webhooks. Put an ID in the message payload as well:

```typescript
await queue.send({ ...job, correlation_id: wideEvent.request_id });

// Consumer
wideEvent.correlation_id = message.correlation_id;
```

At the edge, reuse an incoming request ID only if it is well formed (length and character set). Otherwise generate a new one: the header is untrusted input.

### When a Separate Line Is Right

One event per request is the default, not a ban on every other line. Emit a separate line when the wide event cannot do the job:

- **The process may die first.** `finally` does not run on an out-of-memory kill or `SIGKILL`. For work that can crash the process, also log a small start event with the same `request_id`; a start without an end identifies the victim
- **Audit events** have different readers, retention, and guarantees (see `what-to-log.md`)
- **Batches of identical items** need one event per item as well (see `units-of-work.md`)
