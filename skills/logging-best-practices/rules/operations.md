---
title: Operating Logs
impact: MEDIUM
tags: logging, alerting, retention, documentation
---

## Operating Logs

**Impact: MEDIUM**

Emitting good events is half the work. They also need to be collected, acted on, and eventually deleted.

### Centralize

Send events from every service to one searchable system. Correlating by `request_id` only works if both sides are in the same place.

### Alert

- Alert on `error` and `fatal` events, and on specific conditions such as repeated login failures
- Alert on **silence** too: a service that stops emitting events may be down

### Set Retention Deliberately

Choose how long each category of log is kept and automate deletion. Storage cost pushes retention down, investigations and audits push it up, and privacy law such as GDPR can require deletion.

### Document the Logging Contract

Keep one page next to the code covering:

- Field names, types, and meaning
- What each log level means
- Which fields are sensitive and how they are handled
- Retention per category, and where logs are searched
