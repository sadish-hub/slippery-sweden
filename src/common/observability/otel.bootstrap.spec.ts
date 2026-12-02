import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config/app.config';
import { maybeInitOpenTelemetry } from './otel.bootstrap';

const ORIGINAL_ENV = { ...process.env };

function resetEnv(overrides: Record<string, string | undefined> = {}) {
  for (const key of Object.keys(process.env)) {
    delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV, overrides);
}

describe('maybeInitOpenTelemetry', () => {
  afterEach(() => {
    resetEnv();
  });

  it('no-ops when OTEL is disabled', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      GOOGLE_API_KEY: 'k',
      OTEL_ENABLED: 'false',
    } as NodeJS.ProcessEnv);
    expect(() => maybeInitOpenTelemetry(config)).not.toThrow();
  });

  it('no-ops in test NODE_ENV even when OTEL_ENABLED is true', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      OTEL_ENABLED: 'true',
    } as NodeJS.ProcessEnv);
    expect(config.OTEL_ENABLED).toBe(true);
    expect(() => maybeInitOpenTelemetry(config)).not.toThrow();
  });
});