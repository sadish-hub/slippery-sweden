import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from './app.config';

const ORIGINAL_ENV = { ...process.env };

function resetEnv(overrides: Record<string, string | undefined> = {}) {
  for (const key of Object.keys(process.env)) {
    delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV, overrides);
}

describe('loadConfig', () => {
  afterEach(() => {
    resetEnv();
  });

  it('loads valid env including GOOGLE_API_KEY and GEMINI_MODEL', () => {
    resetEnv({
      NODE_ENV: 'development',
      PORT: '3000',
      GOOGLE_API_KEY: 'test-key',
      GEMINI_MODEL: 'gemini-3.8-flash',
      LOG_LEVEL: 'info',
    });

    const config = loadConfig();

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.GOOGLE_API_KEY).toBe('test-key');
    expect(config.GEMINI_MODEL).toBe('gemini-3.8-flash');
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.TRAFIKVERKET_API_KEY).toBeUndefined();
  });

  it('accepts optional TRAFIKVERKET_API_KEY', () => {
    resetEnv({
      NODE_ENV: 'development',
      GOOGLE_API_KEY: 'test-key',
      TRAFIKVERKET_API_KEY: 'tv-key',
    });

    const config = loadConfig();
    expect(config.TRAFIKVERKET_API_KEY).toBe('tv-key');
  });

  it('fails clearly when GOOGLE_API_KEY is missing outside test', () => {
    resetEnv({
      NODE_ENV: 'development',
      PORT: '3000',
      GEMINI_MODEL: 'gemini-3.8-flash',
    });
    delete process.env.GOOGLE_API_KEY;

    expect(() => loadConfig()).toThrow(/GOOGLE_API_KEY/);
  });

  it('allows missing GOOGLE_API_KEY when NODE_ENV is test', () => {
    resetEnv({
      NODE_ENV: 'test',
      PORT: '3000',
    });
    delete process.env.GOOGLE_API_KEY;

    const config = loadConfig();
    expect(config.NODE_ENV).toBe('test');
    expect(config.GOOGLE_API_KEY).toBeUndefined();
  });

  it('applies defaults for NODE_ENV, PORT, GEMINI_MODEL, and LOG_LEVEL', () => {
    resetEnv({
      GOOGLE_API_KEY: 'test-key',
    });
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.GEMINI_MODEL;
    delete process.env.LOG_LEVEL;

    const config = loadConfig();

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3000);
    expect(config.GEMINI_MODEL).toBe('gemini-3.8-flash');
    expect(config.LOG_LEVEL).toBe('info');
  });

  it('rejects invalid NODE_ENV and LOG_LEVEL', () => {
    resetEnv({
      NODE_ENV: 'staging',
      GOOGLE_API_KEY: 'test-key',
      LOG_LEVEL: 'verbose',
    });

    expect(() => loadConfig()).toThrow(/Config validation failed/);
  });

  it('defaults OTEL flags off and sets service name', () => {
    resetEnv({
      NODE_ENV: 'test',
    });
    delete process.env.OTEL_ENABLED;
    delete process.env.OTEL_SERVICE_NAME;
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

    const config = loadConfig();
    expect(config.OTEL_ENABLED).toBe(false);
    expect(config.OTEL_SERVICE_NAME).toBe('slippery-sweden');
    expect(config.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it('coerces OTEL_ENABLED and accepts OTLP endpoint', () => {
    resetEnv({
      NODE_ENV: 'test',
      OTEL_ENABLED: 'true',
      OTEL_SERVICE_NAME: 'ss-dev',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318/v1/traces',
    });

    const config = loadConfig();
    expect(config.OTEL_ENABLED).toBe(true);
    expect(config.OTEL_SERVICE_NAME).toBe('ss-dev');
    expect(config.OTEL_EXPORTER_OTLP_ENDPOINT).toBe(
      'http://localhost:4318/v1/traces',
    );
  });
});