# Review Checklist

Report problems in this order; the first group can cause harm or hide outages. Each item links to the file that explains it. Suggest changes within the project's existing logger and conventions.

## Fix First

- [ ] Could any field hold a secret, direct identifier, or user content, including through error messages, URLs, or whole objects? (`sensitive-data.md`)
- [ ] Does a failing handler produce an event with its error type and message? Check the framework really passes the error to the middleware (`setup.md`)
- [ ] Are 5xx and failed jobs logged at `error`? (`setup.md`)
- [ ] Can a logging failure break the request? (`setup.md`)
- [ ] Is an object passed to the logger, not a string or `JSON.stringify(event)`? (`setup.md`)

## Then

- [ ] Is there one event per unit of work instead of scattered lines? Audit events, start events for crash-prone work, and batch items are legitimate separate lines (`event-fields.md`, `async-and-tracing.md`)
- [ ] Is each error logged once, not at every layer? (`event-fields.md`)
- [ ] Does the event carry IDs, business context, and the decisions taken, or only technical details? (`event-fields.md`)
- [ ] Do field names and types match the rest of the system? (`event-fields.md`)
- [ ] Are there arrays of objects, deep nesting, or keys built from data? (`event-fields.md`)
- [ ] Does an ID cross every service and queue boundary? (`async-and-tracing.md`)
- [ ] If events are sampled, are errors always kept and `sample_rate` recorded? (`production.md`)

## Example: Scattered Lines to One Event

```typescript
// Before: disconnected lines, and an email in the log
app.post('/checkout', async (c) => {
  console.log('Received checkout request');
  const user = await getUser(c.get('userId'));
  console.log(`User fetched: ${user.email}`);
  const payment = await processPayment(await getCart(user.id));
  console.log(`Payment processed: ${payment.status}`);
  return c.json({ orderId: payment.orderId });
});

// After: the middleware emits one event, the handler enriches it
app.post('/checkout', async (c) => {
  const wideEvent = c.get('wideEvent');
  const user = await getUser(c.get('userId'));
  wideEvent.user = { id: user.id, subscription: user.subscription };
  const payment = await processPayment(await getCart(user.id));
  wideEvent.payment = { status: payment.status, order_id: payment.orderId };
  return c.json({ orderId: payment.orderId });
});
```
