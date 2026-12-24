# Event Fields: What to Record and How to Name It

A field earns its place if it would help explain a failure at 2 AM. Check anything personal or secret against `sensitive-data.md`.

## Example

```typescript
{
  request_id: 'req_abc123',
  timestamp: '2026-01-15T06:14:05.680Z',
  method: 'POST',
  path: '/checkout',
  status_code: 500,
  outcome: 'error',
  duration_ms: 1268,

  user: { id: 'user_456', subscription: 'enterprise', account_age_days: 847 },
  cart: { id: 'cart_xyz', item_count: 3, total_cents: 249900 },
  payment: { provider: 'stripe', attempt: 3, latency_ms: 989 },
  feature_flags: { new_checkout_flow: true },

  auth: { method: 'api_key', key_id: 'key_123' },
  rate_limit: { quota: 100, remaining: 12 },
  db: { query_count: 7, duration_ms: 41 },

  error: { type: 'PaymentError', code: 'provider_timeout', retriable: true },
  // service, version, commit_hash, region, instance_id come from the logger's base config
}
```

This says that an enterprise customer cannot place a $2,499 order while a new flow is enabled, not just that "checkout failed".

## What to Record

- **Identifiers**: user, request, order, and job IDs. Fields with millions of unique values are what lets you debug one user's problem
- **Business context**: plan, amounts, account age, feature flags. It shows impact and which group is affected
- **Decisions**: which path the code took and why

  ```typescript
  wideEvent.checkout = { variant: 'express', variant_reason: 'feature_flag' };
  ```

- **Outcomes of multi-step work**: what came in, what came out, and a separate count for each skip reason

  ```typescript
  wideEvent.import = { received: 120, created: 97, skipped_missing_name: 3, skipped_duplicate: 20 };
  ```

- **Rejections**: why a login, token, or input was refused (`wrong_password`, names of invalid fields), never the submitted values
- **Limits and auth**, where they exist: authentication method, key ID (never the key), rate-limit state
- **Where time went** (optional): latency of external calls, database time and query count. Add these where a hook or an existing measurement provides them, not by wrapping the driver

## Errors and Retries

- Record `type`, `message`, a stable `code` that can be grouped, `retriable`, and the upstream provider's code
- Record a failure once, where it is handled. Logging it again at every layer inflates alert counts
- If an error tracker captures the exception, store its event ID instead of a second copy of the stack trace
- A retry that succeeded is context: record the attempt count and last upstream status. Use `error` only when the limit is reached

## Naming

- Follow the project's existing convention, even if it differs from the examples here
- With no convention, start from OpenTelemetry semantic conventions (`service.name`, `http.request.method`) so tools understand the fields
- One name and one type per concept across all services. `user_id` and `userId`, or a number here and a string there, break queries
- Names are a contract. Adding an optional field is safe. To rename one, emit both names, migrate dashboards and alerts, then drop the old one

## Shape

- Keep one level of nesting at most (`user.id`). Deeper structures are hard to index and query
- No arrays of objects. Record a count, or emit one event per item (see `async-and-tracing.md`)
- No keys built from data (`header_${name}`), because the number of columns becomes unbounded. A fixed set of known flags is fine
- Treat the event as write-only. Code that reads business data back from it turns a log field into hidden state

## Audit Events

Record creates, updates, deletes, permission changes, and access to sensitive records as **separate** events: who, what action, which object, and the outcome. They have different readers and retention from wide events, and are never sampled. Name the fields that changed, not their sensitive values.

## What Not to Record

- Every function call: use tracing or a profiler
- Whole payloads: pick fields
- Temporary investigation lines, once the investigation ends. Move the useful fields into the wide event
