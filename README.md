# logging-best-practices

A skill for Claude Code that writes and reviews server-side logging using wide events (canonical log lines): one structured, context-rich event per request, message, or job. It covers setup, field choice, sensitive data, queues, sampling, and code review.

## Install

Two steps: adding the marketplace alone installs nothing.

```
/plugin marketplace add AdiletBatyrbayev0520/logging-best-practices
/plugin install logging-best-practices@logging-best-practices
/reload-plugins
```

Or copy the skill without the plugin:

```bash
git clone https://github.com/AdiletBatyrbayev0520/logging-best-practices
mkdir -p ~/.claude/skills
cp -r logging-best-practices/skills/logging-best-practices ~/.claude/skills/
```

## Usage

The skill is meant to load by itself on requests such as:

- `Add logging to this endpoint`
- `Review the logging in src/api`
- `Set up structured logging for this service`

To call it explicitly: `/logging-best-practices:logging-best-practices` (plugin) or `/logging-best-practices` (copied skill).

## Troubleshooting

- **`/logging-best-practices` matches nothing**: the marketplace was added but the plugin was not installed. Run the `/plugin install` line, then `/reload-plugins`.
- **The count printed by `/reload-plugins` looks wrong**: it includes all your plugins, not only this one.
- **An old version stays installed**: run `/plugin marketplace update logging-best-practices`, then `/reload-plugins`.

## Files

```
.claude-plugin/             plugin and marketplace manifests
skills/logging-best-practices/
├── SKILL.md                core rules and which file to read for each task
├── references/
│   ├── setup.md            logger, middleware, levels, shutdown
│   ├── event-fields.md     what to record, naming, errors, audit events
│   ├── sensitive-data.md   what must never be logged, and backstops
│   ├── async-and-tracing.md  queues, batches, correlation, OpenTelemetry
│   ├── production.md       sampling, storage, alerts
│   └── review-checklist.md  checks for existing code
└── examples/
    ├── typescript/         tested pino and Hono code (npm install && npm test)
    └── python/             tested FastAPI middleware (pytest)
```

## Credits

Based on [boristane/agent-skills](https://github.com/boristane/agent-skills) by Boris Tane. Additional sources:

- [Stripe: Canonical Log Lines](https://stripe.com/blog/canonical-log-lines)
- [Logging Sucks](https://loggingsucks.com)
- [Honeycomb: Engineer's Checklist](https://www.honeycomb.io/blog/engineers-checklist-logging-best-practices)
- [Better Stack: Logging Best Practices](https://betterstack.com/community/guides/logging/logging-best-practices/)
- [Sematext: 14 Dos and Don'ts](https://sematext.com/blog/best-logging-practices-14-dos-and-donts-for-better-logging/)
- [Coralogix: Application Logging Best Practices](https://coralogix.com/guides/application-performance-monitoring/application-logging-best-practices/)
- [Sentry: Logging Best Practices](https://blog.sentry.io/logging-best-practices/)
- [Jared Hatfield: One Canonical Record per Unit of Work](https://medium.com/@jaredhatfield/one-canonical-structured-log-record-per-unit-of-work-1f95d60aa57f)

## License

MIT
