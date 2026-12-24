# Sensitive Data

Wide events collect a lot of context, and logs are often readable by more people and kept longer than the primary database. Decide what may be logged; do not rely on remembering what may not.

## Allowlist Fields

Pick each field by name. If a whole object is logged, a column added to it later leaks silently.

```typescript
// Wrong
wideEvent.user = user;               // email, password hash, address...
wideEvent.request = { ...body };     // whatever the client sent
wideEvent.headers = c.req.header();  // Authorization, Cookie

// Right
wideEvent.user = { id: user.id, subscription: user.subscription };
wideEvent.request = { body_bytes: rawBody.length, item_count: body.items.length };
```

## Never Log

- **Secrets**: passwords, tokens, API keys, cookies, `Authorization` headers, connection strings
- **Direct identifiers**: email, phone, full name, address, government IDs
- **Payment data**: card numbers, CVV, bank accounts
- **User content**: request and response bodies, messages, documents, LLM prompts and completions

Log a substitute that still answers the debugging question: an internal ID, a length, a count, a category, or a boolean such as `has_phone: true`. An internal user ID still points to a person, so access control and retention limits apply to logs too.

## Indirect Leaks

- **Error messages** can embed input (`duplicate key: (email)=(a@b.com)`). Prefer type and code, and sanitize messages from databases and validators
- **URLs** can carry tokens and emails in the query string. Log the path or route template, not the full URL
- **User input** with line breaks can forge entries in plain-text logs. JSON encoding escapes them. Limit the length of logged input, and escape it again where logs are shown as HTML

## Backstops

These catch mistakes. They do not replace the allowlist.

```typescript
export const logger = pino({
  // Safe form of known objects: only these fields are written, even for logger.info({ user })
  serializers: { user: (u) => ({ id: u.id, subscription: u.subscription }) },
  redact: ['password', 'token', 'email', '*.password', '*.token', '*.email'],
});
```

In pino, serializers match top-level keys, `*.email` matches one level of nesting, and neither inspects the text of string values. Other languages have equivalents, such as `LogValuer` in Go's `slog`. With services in several languages, add a shared redaction step in the pipeline, for example in the OpenTelemetry Collector.

## Correlate Without Revealing

To tell whether two requests carried the same value, log a keyed hash. Plain hashes of emails, phone numbers, or short codes are easily reversed by trying candidates.

```typescript
import { createHmac } from 'node:crypto';

wideEvent.document_hash = createHmac('sha256', process.env.LOG_HASH_KEY!)
  .update(documentText).digest('hex');
```
