import { describe, expect, it } from 'vitest';
import { redactSecrets } from './redact';

describe('redactSecrets', () => {
  it('redacts GOOGLE_API_KEY and TRAFIKVERKET_API_KEY values in nested objects', () => {
    const input = {
      message: 'calling provider',
      GOOGLE_API_KEY: 'AIzaSySecretGoogleKey123',
      nested: {
        TRAFIKVERKET_API_KEY: 'tv-secret-key-xyz',
        location: 'Stockholm',
      },
    };

    const result = redactSecrets(input);

    expect(JSON.stringify(result)).not.toContain('AIzaSySecretGoogleKey123');
    expect(JSON.stringify(result)).not.toContain('tv-secret-key-xyz');
    expect(result.GOOGLE_API_KEY).toBe('[REDACTED]');
    expect(result.nested.TRAFIKVERKET_API_KEY).toBe('[REDACTED]');
    expect(result.nested.location).toBe('Stockholm');
  });

  it('redacts common secret-looking keys (apiKey, authorization, password)', () => {
    const input = {
      apiKey: 'sk-live-abc',
      authorization: 'Bearer tok_secret',
      password: 'hunter2',
      tool: 'geocodeLocation',
    };

    const result = redactSecrets(input);

    expect(result.apiKey).toBe('[REDACTED]');
    expect(result.authorization).toBe('[REDACTED]');
    expect(result.password).toBe('[REDACTED]');
    expect(result.tool).toBe('geocodeLocation');
  });

  it('redacts secret substrings that appear inside string values', () => {
    const secret = 'AIzaSyEmbeddedInUrl';
    const input = {
      url: `https://example.com?key=${secret}`,
    };

    const result = redactSecrets(input, { knownSecrets: [secret] });

    expect(JSON.stringify(result)).not.toContain(secret);
    expect(result.url).toContain('[REDACTED]');
  });

  it('redacts inline GOOGLE_API_KEY=value assignments in error strings', () => {
    const input = {
      event: 'end',
      error: 'GOOGLE_API_KEY=secret-leak Gemini upstream boom',
    };

    const result = redactSecrets(input);

    expect(JSON.stringify(result)).not.toContain('secret-leak');
    expect(result.error).toBe('GOOGLE_API_KEY=[REDACTED] Gemini upstream boom');
  });
});
