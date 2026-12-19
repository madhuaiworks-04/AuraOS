import type { Breadcrumb, ErrorEvent, EventHint } from '@sentry/nextjs';

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|cookie|authorization|service_role|api_key|apikey|resettoken/i;

const SENSITIVE_HEADER_KEYS = new Set([
  'cookie',
  'set-cookie',
  'authorization',
  'x-supabase-auth',
  'apikey',
]);

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function scrubSentryEvent(
  event: ErrorEvent,
  _hint?: EventHint
): ErrorEvent {
  if (event.request) {
    delete event.request.cookies;
    if (event.request.headers) {
      const cleanHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(event.request.headers)) {
        cleanHeaders[k] = SENSITIVE_HEADER_KEYS.has(k.toLowerCase())
          ? '[REDACTED]'
          : v;
      }
      event.request.headers = cleanHeaders;
    }
    if (event.request.data) {
      event.request.data = redactValue(event.request.data);
    }
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
  }

  if (event.extra) {
    event.extra = redactValue(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = redactValue(event.contexts) as ErrorEvent['contexts'];
  }

  return event;
}

export function scrubSentryBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.data) {
    breadcrumb.data = redactValue(breadcrumb.data) as Record<string, unknown>;
  }
  return breadcrumb;
}
