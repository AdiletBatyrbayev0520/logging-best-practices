---
title: Sensitive Data
impact: CRITICAL
tags: logging, privacy, pii, security, redaction
---

## Sensitive Data

**Impact: CRITICAL**

Wide events collect a lot of context, and logs are often readable by more people and kept longer than the primary database. Decide what may be logged; do not rely on remembering what may not.

### Allowlist Fields

Pick each field by name. Never assign or spread whole objects: a column added to `user` later would leak silently.

**Incorrect:**

```typescript
wideEvent.user = user;               // email, password hash, address...
wideEvent.request = { ...body };     // whatever the client sent
wideEvent.headers = c.req.header();  // Authorization, Cookie
```

**Correct:**

```typescript
wideEvent.user = { id: user.id, subscription: user.subscription };
wideEvent.request = { body_bytes: rawBody.length, item_count: body.items.length };
```

### Never Log

- **Secrets**: passwords, tokens, API keys, cookies, `Authorization` headers
- **Direct identifiers**: email, phone, full name, address, government IDs
- **Payment data**: card numbers, CVV, bank accounts
- **User content**: request/response bodies, messages, documents, LLM prompts and completions

Log a safe substitute that still answers the debugging question: an internal ID, a length, a count, a category, or a boolean such as `has_phone: true`. An internal user ID still points to a person, so apply access control and retention limits to logs too.

### Watch for Indirect Leaks

- **Error messages** can embed input (`duplicate key: (email)=(a@b.com)`). Prefer an error type and code; sanitize messages from databases and validators.
- **URLs** can carry tokens and emails in the query string. Log the path or route template, not the full URL.

### Redact as a Backstop

Configure redaction in the single logger, in case a field slips through:

```typescript
export const logger = pino({
  redact: ['password', 'token', 'email', '*.password', '*.token', '*.email'],
});
```

In pino, `*.email` matches one level of nesting only, and redaction does not inspect the text of string values. It supplements the allowlist and does not replace it.
