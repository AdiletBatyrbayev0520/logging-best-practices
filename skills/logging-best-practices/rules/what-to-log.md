---
title: What to Log
impact: HIGH
tags: logging, decisions, audit, retries
---

## What to Log

**Impact: HIGH**

Log enough that a new feature can be debugged without another deployment. Most of it belongs in the wide event.

### Runtime Decisions

Record which path the code chose and why, not only the result.

```typescript
wideEvent.checkout = { variant: 'express', variant_reason: 'feature_flag' };
```

### Outcomes of Multi-Step Work

For imports, matching, and other algorithms, record what went in, what came out, and why items were dropped. Give each reason its own numeric field, so it can be charted.

```typescript
wideEvent.import = {
  source: 'csv',
  received: 120,
  created: 97,
  skipped_missing_name: 3,
  skipped_already_imported: 20,
};
```

### Retries

A recovered retry is context, not an error. Record the attempt count and the last upstream status in the wide event, and use `error` only when the retry limit is reached.

### Audit Events

Log creates, updates, deletes, permission changes, and access to sensitive records: who, what action, on which object, and the outcome. Emit them as separate events with their own retention, and never sample them. Record which fields changed, not their sensitive values. Audit logs alone do not make a system compliant.

### What Not to Log

- **Every function call**: use tracing or profiling
- **Whole payloads**: webhook bodies, documents, and LLM prompts are large and carry personal data. Pick fields
- **Exceptions twice**: if an error tracker captures the exception, put its event ID in the wide event instead of adding another log line with the same stack trace

### Temporary Logs

Extra lines added for an investigation are fine if they are structured and follow the sensitive-data rules. Remove them when it ends, and move any field that proved useful into the wide event.
