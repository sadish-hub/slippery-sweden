import { afterEach, describe, expect, it } from 'vitest';
import { NoopTracer } from './tracing.stub';
import { createTracer, type TracerResolveOptions } from './tracing.factory';

const ORIGINAL_ENV = { ...process.env };

function resetEnv(overrides: Record<string, string | undefined> = {}) {
  for (const key of Object.keys(process.env)) {
    delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV, overrides);
}

describe('createTracer', () => {
  afterEach(() => {
    resetEnv();
  });

  it('returns NoopTracer when OTEL is disabled', () => {
    const tracer = createTracer({
      otelEnabled: false,
      nodeEnv: 'development',
      serviceName: 'slippery-sweden',
    });
    expect(tracer).toBeInstanceOf(NoopTracer);
  });

  it('returns NoopTracer in test NODE_ENV even when OTEL_ENABLED is true', () => {
    const tracer = createTracer({
      otelEnabled: true,
      nodeEnv: 'test',
      serviceName: 'slippery-sweden',
    });
    expect(tracer).toBeInstanceOf(NoopTracer);
  });

  it('returns an OpenTelemetry-backed tracer when enabled outside test', () => {
    const tracer = createTracer({
      otelEnabled: true,
      nodeEnv: 'development',
      serviceName: 'slippery-sweden-test',
    });
    expect(tracer).not.toBeInstanceOf(NoopTracer);
    const span = tracer.startSpan('unit.span', { runId: 'abc' });
    span.setAttributes({ tool: 'geocodeLocation' });
    expect(() => span.end()).not.toThrow();
  });

  it('maps resolve options from AppConfig-shaped fields', () => {
    const opts: TracerResolveOptions = {
      otelEnabled: false,
      nodeEnv: 'production',
      serviceName: 'x',
    };
    expect(createTracer(opts)).toBeInstanceOf(NoopTracer);
  });
});