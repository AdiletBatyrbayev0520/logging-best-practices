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

### Make Objects Safe by Default

Someone will eventually log a whole object. Define its safe form once, so that only the listed fields come out even then. In pino, use serializers:

```typescript
export const logger = pino({
  serializers: {
    user: (u) => ({ id: u.id, subscription: u.subscription }),
  },
});

logger.info({ user });  // only id and subscription are written
```

Pino serializers match top-level keys only. Other languages have equivalents, such as `LogValuer` in Go's `slog`. If services use several languages, add a shared redaction step in the pipeline (for example the OpenTelemetry Collector) as a last line of defense.

### Protect the Logs Themselves

- Restrict access to people who need it, and keep an audit trail of access
- Encrypt logs in transit and at rest
- Check how a third-party provider stores, accesses, and disposes of them

### Treat Logged Input as Untrusted

User-controlled strings containing line breaks can forge log entries in plain-text logs. JSON encoding escapes them, which is another reason never to concatenate input into a message. Limit the length of logged input, and escape it again wherever logs are displayed as HTML.

### Hash to Correlate Without Revealing

To tell whether two requests carried the same large or sensitive value, log a hash of it. Use a keyed hash (HMAC with a secret key) for anything guessable: plain hashes of emails, phone numbers, or short codes are easily reversed by trying candidates.

```typescript
import { createHmac } from 'node:crypto';

wideEvent.document_hash = createHmac('sha256', process.env.LOG_HASH_KEY!)
  .update(documentText).digest('hex');
```
