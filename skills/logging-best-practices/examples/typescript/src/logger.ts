import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: { level: (label) => ({ level: label }) },
  // Environment fields live here only. Adding them to events too duplicates the keys.
  base: {
    service: process.env.SERVICE_NAME,
    version: process.env.SERVICE_VERSION,
    commit_hash: process.env.COMMIT_SHA,
    region: process.env.AWS_REGION,
    environment: process.env.NODE_ENV,
    instance_id: process.env.HOSTNAME,
  },
  // Backstop only: choose safe fields when enriching the event
  redact: ['password', 'token', 'email', '*.password', '*.token', '*.email'],
});
