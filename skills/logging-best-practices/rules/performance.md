---
title: Logging Performance
impact: MEDIUM
tags: logging, performance, overhead
---

## Logging Performance

**Impact: MEDIUM**

Logging runs on every request, so its cost is multiplied by all traffic.

- Choose an efficient structured logger. Libraries differ noticeably in throughput, so benchmark on your own workload before switching
- Load-test at peak sustained load **with production logging on**, and confirm the log pipeline keeps up and disks do not fill
- On hosts that write log files, rotate them, and keep them on a separate partition so logs cannot take down the service
- During error storms, limit repeated identical errors with large stack traces: keep enough to debug, and count the rest

### Monitor Logging Itself

Track the logging pipeline like any other dependency:

- Events and bytes emitted per service, so a sudden growth is noticed before the bill
- Events dropped or delayed in buffers and shippers
- Time spent logging in the request path
