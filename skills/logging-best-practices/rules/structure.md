---
title: Structure and Format
impact: HIGH
tags: logging, json, structured-logging, schema, middleware
---

## Structure and Format

**Impact: HIGH**

Structured logging with consistent formats enables efficient querying and analysis. The right structure transforms logs from text files into queryable data.

### Use a Single Logger Throughout the Codebase

Use one logger instance configured at application startup and import it everywhere. This ensures consistent formatting, log levels, and output destinations across all modules.

```typescript
// lib/logger.ts - Single logger configuration
import pino from 'pino';

// Configure once at startup
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: {
    // Environment context added to ALL logs automatically
    service: process.env.SERVICE_NAME,
    version: process.env.SERVICE_VERSION,
    commit_hash: process.env.COMMIT_SHA,
    region: process.env.AWS_REGION,
    environment: process.env.NODE_ENV,
    instance_id: process.env.HOSTNAME,
  },
  // Backstop only: see sensitive-data.md
  redact: ['password', 'token', 'email', '*.password', '*.token', '*.email'],
});

// Usage everywhere else - just import
// services/checkout.ts
import { logger } from '../lib/logger';

logger.info({ event: 'checkout_completed', orderId });
```

**Benefits:**
- Consistent log format across all modules
- Environment context automatically included
- Single place to change log level or destination
- No risk of misconfigured loggers in different files

**Avoid:**
```typescript
// DON'T create new loggers in each file
const logger = new Logger(); // Each file creates its own
console.log('some event');   // Bypasses the logger entirely
```

### Use Middleware for Consistent Wide Events

Implement wide event collection as middleware that wraps all request handlers. The middleware initializes the event, captures timing, handles emission in the finally block, and makes the event accessible to handlers for enrichment.

```typescript
// middleware/wideEvent.ts
import { emitWideEvent } from '../lib/emitWideEvent';  // see reliability.md

function describeError(error: unknown) {
  return error instanceof Error
    ? { type: error.name, message: error.message }
    : { type: 'NonError', message: String(error) };
}

export function wideEventMiddleware() {
  return async (c: Context, next: Next) => {
    const startTime = Date.now();

    // Standard fields only: the logger's base config adds the environment
    const wideEvent: Record<string, unknown> = {
      request_id: c.get('requestId') || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      method: c.req.method,
      path: c.req.path,
      user_agent: c.req.header('user-agent'),
    };

    // Make event accessible to handlers for enrichment
    c.set('wideEvent', wideEvent);

    try {
      await next();
      wideEvent.status_code = c.res.status;
      wideEvent.outcome = c.res.status < 400 ? 'success' : 'error';
      // Hono catches handler errors itself, so next() does not throw them.
      // It exposes them on c.error instead.
      if (c.error) wideEvent.error = describeError(c.error);
    } catch (error) {
      // Fallback for frameworks where next() rejects
      wideEvent.status_code = 500;
      wideEvent.outcome = 'error';
      wideEvent.error = describeError(error);
      throw error;
    } finally {
      wideEvent.duration_ms = Date.now() - startTime;
      emitWideEvent(wideEvent);  // Picks the level, never throws
    }
  };
}

// Apply middleware globally
app.use('*', wideEventMiddleware());
```

**Handlers just enrich with business context:**

```typescript
app.post('/checkout', async (c) => {
  const wideEvent = c.get('wideEvent');
  const user = c.get('user');

  // Add business context - environment already included by the logger
  wideEvent.user = { id: user.id, subscription: user.subscription };

  const cart = await getCart(user.id);
  wideEvent.cart = { id: cart.id, total: cart.total };

  const order = await createOrder(cart);
  wideEvent.order = { id: order.id };

  return c.json(order, 201);
});
// Logger handles: environment
// Middleware handles: timing, status, errors, emission
// Handler handles: business context only
```

### Use JSON Format

Use JSON as your logging format. JSON is universally supported, enables nested objects for complex context, works across all programming languages, and is easily parsed.

```typescript
const wideEvent = {
  timestamp: '2024-09-08T06:14:05.680Z',
  service: 'articles',
  request_id: 'req_abc123',
  message: 'Article created',
  user: { id: 'user_123', subscription: 'premium' },
  article: { id: 'article_456', published: true },
  duration_ms: 268,
  status_code: 201,
};

// Pass the object itself: the logger serializes it to single-line JSON.
// logger.info(JSON.stringify(wideEvent)) would nest it as a string in `msg`.
logger.info(wideEvent);
```

### Maintain Consistent Schema

Use consistent field names across all services. If one service uses `user_id` and another uses `userId`, querying becomes painful.

```typescript
// All services use the same schema
{
  request_id: 'req_abc',
  user: { id: 'user_123' },
  duration_ms: 268,
  status_code: 200,
}
```

Define your schema once and share it across services via a common library or documented standard.

Treat the schema as a contract. Dashboards, alerts, and people's habits depend on field names:

- Adding an optional field is safe
- Renaming, removing, or changing the type of a field is a breaking change: emit old and new names in parallel, migrate consumers, then drop the old one
- Where several teams or a warehouse consume the events, formalize the contract (Protocol Buffers, JSON Schema, or a shared type)

#### Prefer Standard Names

For a new schema, start from the OpenTelemetry semantic conventions (`service.name`, `http.request.method`, `http.response.status_code`) rather than inventing names, so libraries and vendor tools understand them. In an existing codebase, consistency wins: keep its convention (the examples here use `snake_case`) and map names in the collector if needed. Keep types consistent too: a `user_id` that is a number in one service and a string in another breaks queries.

### Use Log Levels Consistently

Wide events use two levels:

- **INFO**: successful requests and client errors (4xx)
- **ERROR**: server failures (5xx) and other failed operations

Use the other levels only for lines that are not a request's wide event:

- **WARN**: abnormal but handled, and likely to need attention (fallback used, pool nearly exhausted)
- **FATAL**: the process cannot continue and is about to exit
- **DEBUG**: extra detail for an investigation, off in production by default

If information about a request is worth keeping, add it to the wide event instead of a debug line. Make the level changeable without a redeploy, and restore it after the investigation:

```typescript
logger.level = 'debug';  // e.g. from an authenticated admin endpoint or a config watcher
```

### Never Log Unstructured Strings

Every log must be structured with queryable fields. `console.log('User logged in')` is useless for debugging at scale.

```typescript
// Add the data to your wide event instead
wideEvent.order = { id: orderId, status: 'created' };
wideEvent.payment = { error: { message: error.message } };
// Now it's queryable: WHERE order.status = 'created'
```

If you're tempted to write `console.log('something happened')`, ask: "What fields would make this queryable?" Then add those fields to your wide event instead.

### Keep Messages Constant

If an event has a message, make it a fixed string and put the variables in fields. Constant messages can be grouped and counted.

```typescript
logger.warn({ provider: 'stripe', attempt: 3 }, 'payment provider retry');  // not `retry 3 for stripe`
```

### Use Precise Timestamps

Record event time at the source, in UTC, with at least millisecond precision. Collectors add their own receive time; do not use it for ordering, since buffering reorders events during incidents.

### Log to stdout in Containers

Write to stdout and let the platform collect it. Files inside a container need rotation and shipping, and disappear with the container.

### Keep the Shape Flat and Predictable

- Limit nesting to one level (`user.id`, `cart.total_cents`). Deeper structures are harder to index and query
- Do not log arrays of objects: they are hidden sub-records. Log a count, or emit one event per item (see `units-of-work.md`)
- Never build keys from data (`header_${name}`, `item_${n}`). The number of columns becomes unbounded

```typescript
wideEvent.cart = { item_count: 3 };                       // not items: [{ sku, price }, ...]
wideEvent.flags = { name: 'new_checkout', enabled: true };  // not { [flagName]: true } for arbitrary names
```

Small maps with a fixed, known set of keys, such as your own feature flags, are fine.

### Treat the Event as Write-Only

Handlers add to the event but never read business data back from it. Otherwise it becomes hidden global state, and changing a log field can break behavior.
