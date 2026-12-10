import crypto from 'node:crypto';

// Security events as one JSON line each, so a log service can count and alert on them
// (for example many failed sign-ins from one address). Emails are never written out in full:
// emailRef gives a short hash that still lets you group events for the same account.
export function securityEvent(event: string, details: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === 'test' && process.env.GG_LOG_SECURITY !== '1') return;
  console.warn(JSON.stringify({ at: new Date().toISOString(), type: 'security', event, ...details }));
}

export const emailRef = (email: string) => crypto.createHash('sha256').update(String(email).toLowerCase()).digest('hex').slice(0, 12);
