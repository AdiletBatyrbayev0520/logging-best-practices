---
name: logging-best-practices
description: Structured logging for server-side code using wide events (canonical log lines), one context-rich event per request, message, or job. Use whenever adding, changing, or reviewing logs in HTTP APIs, RPC services, webhooks, serverless handlers, queue consumers, or scheduled jobs, when setting up a logger or logging middleware, and when production failures are hard to debug because logs lack context, even if the user only says "add some logs". Not for CLI output, browser code, tests, one-off scripts, or temporary debug prints.
license: MIT
metadata:
  author: Adilet Batyrbayev
  based-on: https://github.com/boristane/agent-skills
  version: "2.1.0"
---

# Logging Best Practices

Emit **one wide event per unit of work** (request, message, job run): a single structured record, built up while the work runs and written once when it ends. Ten scattered lines have to be stitched together during an incident; one event with all the context can be filtered and grouped by any field.

```typescript
app.post('/checkout', async (c) => {
  const wideEvent = c.get('wideEvent');            // created and emitted by the middleware

  const user = await getUser(c.get('userId'));
  wideEvent.user = { id: user.id, subscription: user.subscription };

  const cart = await getCart(user.id);
  wideEvent.cart = { item_count: cart.items.length, total_cents: cart.total };

  return c.json(await createOrder(cart), 201);
});
```

## Before You Start

Look at how the project already logs. Keep its logger, field naming convention, and telemetry stack, and apply the rules below within them. Replace or add a logging library only if the user asks for it or there is none.

**Make the smallest change that gives a useful event.** All of this code has to be maintained. Extend the existing logger and middleware instead of adding layers next to them; one middleware plus a few added fields per handler is usually enough.

| Always | Only if asked, or if the project already has a hook for it |
|---|---|
| One event with request ID, route, status, duration | Database query counts and timing |
| Error type, message, and stack for failures | Sampling, audit events, OpenTelemetry attributes |
| Correct levels, no sensitive data, safe emission | Runtime level switching, async or buffered logging |
| ID of the affected entity, and the reason for a rejection | Process-wide crash handlers, extra configuration options |
| A trace of requests that hang | Documentation beyond a few lines |

Do not wrap database drivers, clients, or connections just to fill a field. If an optional item looks valuable, name it in your summary instead of building it.

## Core Rules

1. **One event per unit of work, emitted in `finally`**, so failures are recorded too. Add fields to the event instead of adding log lines.
2. **Infrastructure in middleware, context in handlers.** Middleware owns timing, status, errors, and emission. Handlers only add business fields.
3. **Record who, what, and why**: IDs, business context, feature flags, and the decisions the code made. Aim for questions you have not thought of yet.
4. **Choose fields by name.** Never log secrets, direct identifiers, bodies, or whole objects; logs have more readers than the database.
5. **Failures at `error`, everything else at `info`.** A 5xx logged at `info` never triggers an alert.
6. **Logging never breaks the work.** Emission has its own error handler.
7. **Pass an object to the logger**, not a string or `JSON.stringify(event)`, with the same field names and types everywhere.
8. **Carry an ID across every boundary**, including queues, so events from different services can be joined.

## What to Read

Open only what the task needs:

| Task | Read |
|---|---|
| Set up logging in a service: logger, middleware, levels, shutdown | `references/setup.md` |
| Add or change logs in a handler; choose or name fields | `references/event-fields.md` |
| Anything touching users, payments, payloads, tokens, or LLM prompts | `references/sensitive-data.md` |
| Queues, batches, scheduled jobs, webhooks, tracing, OpenTelemetry | `references/async-and-tracing.md` |
| Sampling, cost, alerts, retention, where to store logs | `references/production.md` |
| Review existing logging code | `references/review-checklist.md` |

Tested code to start from:

- TypeScript (pino, Hono): `examples/typescript/src/`
- Python (FastAPI or Starlette, standard `logging`): `examples/python/wide_event.py`

Copy and trim when the stack matches. Otherwise use the closest one as the reference for behavior.

## Before You Finish

- Trigger one success and one failure: each produces exactly one event, and the failure carries its error type and message at `error` level.
- If the project has tests, cover three things and stop: a failure is logged with its cause, a secret sent in the request does not appear in the output, and a request produces one event.
- Read the emitted fields once as an outsider: is anything there that identifies a person or grants access?
