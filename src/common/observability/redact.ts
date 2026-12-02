const SECRET_KEY_PATTERN =
  /^(.*_)?(api[_-]?key|authorization|password|secret|token|credential)s?$/i;

const DEFAULT_SECRET_KEYS = new Set([
  'GOOGLE_API_KEY',
  'TRAFIKVERKET_API_KEY',
  'apiKey',
  'api_key',
  'authorization',
  'password',
  'secret',
  'token',
]);

export type RedactOptions = {
  knownSecrets?: string[];
};

function isSecretKey(key: string): boolean {
  return DEFAULT_SECRET_KEYS.has(key) || SECRET_KEY_PATTERN.test(key);
}

/** Inline `GOOGLE_API_KEY=…` / `api_key=…` assignments embedded in free text. */
const INLINE_SECRET_ASSIGNMENT =
  /\b((?:GOOGLE_API_KEY|TRAFIKVERKET_API_KEY|(?:[\w-]*_)?(?:api[_-]?key|authorization|password|secret|token|credential)s?))\s*=\s*([^\s&,;]+)/gi;

function redactString(value: string, knownSecrets: string[]): string {
  let out = value;
  for (const secret of knownSecrets) {
    if (!secret) continue;
    if (out.includes(secret)) {
      out = out.split(secret).join('[REDACTED]');
    }
  }
  out = out.replace(INLINE_SECRET_ASSIGNMENT, '$1=[REDACTED]');
  return out;
}

function redactValue(value: unknown, knownSecrets: string[]): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return redactString(value, knownSecrets);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, knownSecrets));
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (isSecretKey(key)) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = redactValue(nested, knownSecrets);
      }
    }
    return result;
  }
  return value;
}

/**
 * Deep-clone-ish redaction of secret keys and known secret substrings.
 * Safe for structured JSON log payloads — never mutate caller input.
 */
export function redactSecrets<T>(input: T, options: RedactOptions = {}): T {
  const knownSecrets = options.knownSecrets ?? [];
  return redactValue(input, knownSecrets) as T;
}
