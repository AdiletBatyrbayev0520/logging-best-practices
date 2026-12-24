# Logging Best Practices Skill

A skill for AI coding assistants to apply logging best practices when writing or reviewing code.

## Overview

This skill teaches the **wide events** pattern (also known as canonical log lines) - emit a single, context-rich event per request per service instead of scattered log statements.

## Key Concepts

- **Wide Events**: One comprehensive event per request, emitted at completion
- **High Cardinality**: Support fields with millions of unique values (user_id, request_id)
- **High Dimensionality**: Include many fields (20+) per event
- **Business Context**: Always include user subscription, cart value, feature flags
- **Environment Context**: Always include commit hash, version, region, instance ID
- **Sensitive Data**: Allowlist fields; never log secrets, direct identifiers, or user content
- **Single Logger**: One logger instance configured at startup, used everywhere
- **Middleware Pattern**: Handle logging infrastructure in middleware, business context in handlers

## Structure

```
logging-best-practices/
├── SKILL.md              # Agent instructions
├── README.md             # This file
├── metadata.json         # Version and references
└── rules/
    ├── wide-events.md    # Core pattern (CRITICAL)
    ├── context.md        # Cardinality, business & environment context (CRITICAL)
    ├── sensitive-data.md # What must never be logged (CRITICAL)
    ├── structure.md      # Single logger, middleware, JSON format (HIGH)
    ├── reliability.md    # Logging never fails a request; archive events (HIGH)
    ├── sampling.md       # Tail sampling that keeps errors and slow requests (HIGH)
    ├── operations.md     # Centralization, alerts, retention, documentation (MEDIUM)
    ├── performance.md    # Overhead, load testing, rotation (MEDIUM)
    ├── what-to-log.md    # Decisions, step outcomes, retries, audit events (HIGH)
    ├── units-of-work.md  # Queues, jobs, batches (1 + N events) (HIGH)
    └── pitfalls.md       # Common mistakes (MEDIUM)
```

## Rules

1. **Wide Events** (CRITICAL) - One event per request, emit in finally block, request ID correlation
2. **Context** (CRITICAL) - High cardinality, dimensionality, business context, environment characteristics
3. **Sensitive Data** (CRITICAL) - Field allowlist, forbidden data, redaction backstop
4. **Structure** (HIGH) - Single logger, middleware pattern, JSON format, consistent schema
5. **Reliable Emission** (HIGH) - Logging never fails a request; archive events
6. **Sampling** (HIGH) - Tail sampling that keeps errors and slow requests
7. **Operating Logs** (MEDIUM) - Centralization, alerts, retention, documentation
8. **Logging Performance** (MEDIUM) - Overhead, load testing, rotation
9. **What to Log** (HIGH) - Decisions, step outcomes, retries, audit events
10. **Units of Work Beyond HTTP** (HIGH) - Queues, jobs, batches (1 + N events)
11. **Pitfalls** (MEDIUM) - Scattered logs, unknown unknowns, missing request correlation

## Reference

- [Boris Tane's Blog - Logging Sucks](https://loggingsucks.com)
- [Boris Tane's Blog - Observability wide events 101](https://boristane.com/blog/observability-wide-events-101/)
- [Stripe Blog - Canonical Log Lines](https://stripe.com/blog/canonical-log-lines)
