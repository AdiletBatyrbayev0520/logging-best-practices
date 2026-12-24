---
name: logging-best-practices
description: Use when writing or reviewing logging in server-side code (HTTP APIs, RPC services, webhooks, serverless handlers, queue consumers, scheduled jobs), or when designing a service's logging strategy. Covers wide events (canonical log lines), structured context, and keeping sensitive data out of logs. Not for CLI output, browser code, tests, one-off scripts, or temporary debug prints.
license: MIT
metadata:
  author: boristane
  version: "1.9.0"
---

# Logging Best Practices Skill

Version: 1.9.0

## Purpose

This skill provides guidelines for implementing effective logging in applications. It focuses on **wide events** (also called canonical log lines) - a pattern where you emit a single, context-rich event per request per service, enabling powerful debugging and analytics.

## When to Apply

Apply these guidelines when:
- Writing or reviewing logging in server-side request handlers, middleware, queue consumers, and background jobs
- Designing logging strategy for new services
- Setting up logging infrastructure for a service

Do not apply them to CLI output, browser code, tests, one-off scripts, training jobs, or temporary debug prints that will be removed before commit.

## Core Principles

### 1. Wide Events (CRITICAL)

Emit **one context-rich event per request per service**. Instead of scattering log lines throughout your handler, consolidate everything into a single structured event emitted at request completion.

```typescript
const startTime = Date.now();
const wideEvent: Record<string, unknown> = {
  method: 'POST',
  path: '/checkout',
  request_id: c.get('requestId'),
  timestamp: new Date().toISOString(),
};

try {
  const user = await getUser(c.get('userId'));
  wideEvent.user = { id: user.id, subscription: user.subscription };

  const cart = await getCart(user.id);
  wideEvent.cart = { total_cents: cart.total, item_count: cart.items.length };

  wideEvent.status_code = 200;
  wideEvent.outcome = 'success';
  return c.json({ success: true });
} catch (error) {
  wideEvent.status_code = 500;
  wideEvent.outcome = 'error';
  wideEvent.error = { message: error.message, type: error.name };
  throw error;
} finally {
  wideEvent.duration_ms = Date.now() - startTime;
  logger[Number(wideEvent.status_code) >= 500 ? 'error' : 'info'](wideEvent);
}
```

### 2. High Cardinality & Dimensionality (CRITICAL)

Include fields with high cardinality (user IDs, request IDs - millions of unique values) and high dimensionality (many fields per event). This enables querying by specific users and answering questions you haven't anticipated yet.

### 3. Business Context (CRITICAL)

Always include business context: user subscription tier, cart value, feature flags, account age. The goal is to know "a premium customer couldn't complete a $2,499 purchase" not just "checkout failed."

### 4. Environment Characteristics (CRITICAL)

Include environment and deployment info in every event: commit hash, service version, region, instance ID. This enables correlating issues with deployments and identifying region-specific problems.

### 5. Sensitive Data (CRITICAL)

Add fields from an explicit allowlist. Never log credentials, tokens, emails, phone numbers, payment data, request/response bodies, or LLM prompts. Log IDs, sizes, counts, and categories instead, and configure logger redaction as a second line of defense.

### 6. Single Logger (HIGH)

Use one logger instance configured at startup and import it everywhere. This ensures consistent formatting. Put environment fields in the logger's base config only, so they are not duplicated in each event.

### 7. Middleware Pattern (HIGH)

Use middleware to handle wide event infrastructure (timing, status, errors, emission). Handlers should only add business context.

### 8. Structure & Consistency (HIGH)

- Use JSON format consistently
- Maintain consistent field names across services
- Emit wide events at `info`, or at `error` for 5xx; use `warn`, `fatal`, and `debug` only for lines outside a request's wide event
- Pass the event object to the logger, never `JSON.stringify(event)`
- Never log unstructured strings

## Anti-Patterns to Avoid

1. **Scattered logs**: Multiple console.log() calls per request
2. **Multiple loggers**: Different logger instances in different files
3. **Missing environment context**: No commit hash or deployment info
4. **Missing business context**: Logging technical details without user/business data
5. **Unstructured strings**: `console.log('something happened')` instead of structured data
6. **Inconsistent schemas**: Different field names across services
7. **Sensitive data in events**: Emails, tokens, bodies, or whole objects such as `wideEvent.user = user`

## Guidelines

### Wide Events (`rules/wide-events.md`)
- Emit one wide event per service hop
- Include all relevant context
- Connect events with request ID
- Emit at request completion in finally block
- With OpenTelemetry, enrich the active span and record `trace_id`
- Carry a correlation ID in queue messages and job payloads
- For work that can crash the process, also log a start event

### Context (`rules/context.md`)
- Support high cardinality fields (user_id, request_id)
- Include high dimensionality (many fields)
- Always include business context
- Always include environment characteristics (commit_hash, version, region)
- Include auth method, rate-limit state, and database time and query count
- Give errors a stable code and a `retriable` flag

### Sensitive Data (`rules/sensitive-data.md`)
- Allowlist fields, never spread whole objects
- Never log secrets, direct identifiers, or user content
- Configure logger redaction as a backstop
- Define safe serializers so logging a whole object cannot leak
- Restrict access to logs and encrypt them
- Log a keyed hash when you only need to correlate a value

### Structure (`rules/structure.md`)
- Use a single logger throughout the codebase
- Use middleware for consistent wide events
- Use JSON format
- Maintain consistent schema
- Wide events use info and error; other levels are for non-request lines
- Never log unstructured strings
- Treat field names as a contract: add freely, rename only with a migration
- For new schemas, start from OpenTelemetry semantic conventions; keep field types consistent
- Keep messages constant, timestamps in UTC, and container logs on stdout
- Keep events nearly flat: no arrays of objects, no keys built from data

### Reliable Emission (`rules/reliability.md`)
- Wrap emission in its own error handler
- Alert when emission fails
- Archive events asynchronously, outside the request path
- Flush buffered logs on shutdown

### Sampling (`rules/sampling.md`)
- Decide after the request completes, not at random up front
- Always keep errors, slow requests, key customers, and active rollouts
- Record `sample_rate` on every sampled event

### Operating Logs (`rules/operations.md`)
- Centralize events from all services
- Alert on errors, specific conditions, and silence
- Set retention per category and automate deletion
- Document fields, levels, and sensitive-data handling
- Use metrics for trends and alerts, events for the cause
- Periodically audit access and actual deletion
- Check logging in code review

### Logging Performance (`rules/performance.md`)
- Load-test with production logging enabled
- Rotate log files and limit repeated errors during storms
- Monitor log volume, dropped events, and logging time

### What to Log (`rules/what-to-log.md`)
- Record why a code path was chosen
- Record counts and skip reasons for multi-step work
- Emit audit events separately and never sample them
- Remove temporary investigation logs

### Units of Work Beyond HTTP (`rules/units-of-work.md`)
- Emit one event per message, job run, or webhook delivery
- For batches, emit one summary plus one event per item, linked by ID

### Common Pitfalls (`rules/pitfalls.md`)
- Avoid multiple log lines per request
- Design for unknown unknowns
- Always propagate request IDs across services
- Log an error once, where it is handled
- Do not store successful health checks

References:
- [Logging Sucks](https://loggingsucks.com)
- [Observability Wide Events 101](https://boristane.com/blog/observability-wide-events-101/)
- [Stripe - Canonical Log Lines](https://stripe.com/blog/canonical-log-lines)
- [Honeycomb - Engineer's Checklist: Logging Best Practices](https://www.honeycomb.io/blog/engineers-checklist-logging-best-practices)
- [Better Stack - Logging Best Practices](https://betterstack.com/community/guides/logging/logging-best-practices/)
- [Sematext - 14 Dos and Don'ts for Better Logging](https://sematext.com/blog/best-logging-practices-14-dos-and-donts-for-better-logging/)
- [Coralogix - Application Logging Best Practices](https://coralogix.com/guides/application-performance-monitoring/application-logging-best-practices/)
- [Sentry - Logging Best Practices](https://blog.sentry.io/logging-best-practices/)
- [Jared Hatfield - One Canonical Structured Log Record per Unit of Work](https://medium.com/@jaredhatfield/one-canonical-structured-log-record-per-unit-of-work-1f95d60aa57f)
