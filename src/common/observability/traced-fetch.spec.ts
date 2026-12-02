import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { tracedFetch } from './traced-fetch';
import type { Span, Tracer } from './tracing.stub';

function mockTracer(): {
  tracer: Tracer;
  spans: Array<{ name: string; attrs: Record<string, unknown>; ended: boolean }>;
} {
  const spans: Array<{
    name: string;
    attrs: Record<string, unknown>;
    ended: boolean;
  }> = [];

  const tracer: Tracer = {
    startSpan(name, attributes) {
      const record = {
        name,
        attrs: { ...(attributes ?? {}) },
        ended: false,
      };
      spans.push(record);
      const span: Span = {
        setAttributes(attrs) {
          Object.assign(record.attrs, attrs);
        },
        end() {
          record.ended = true;
        },
      };
      return span;
    },
  };

  return { tracer, spans };
}

describe('tracedFetch', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('opens and ends a tool.http span with method, host, and status', async () => {
    const { tracer, spans } = mockTracer();
    vi.mocked(globalThis.fetch).mockResolvedValue(
      new Response('{}', { status: 200, statusText: 'OK' }),
    );

    const response = await tracedFetch(
      'https://api.example.test/v1/data',
      { method: 'GET' },
      { tracer, tool: 'fetchWeatherHistory', label: 'stations' },
    );

    expect(response.status).toBe(200);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.name).toBe('tool.http');
    expect(spans[0]?.attrs.tool).toBe('fetchWeatherHistory');
    expect(spans[0]?.attrs.label).toBe('stations');
    expect(spans[0]?.attrs['http.method']).toBe('GET');
    expect(spans[0]?.attrs['http.url.host']).toBe('api.example.test');
    expect(spans[0]?.attrs['http.status_code']).toBe(200);
    expect(spans[0]?.ended).toBe(true);
    expect(spans[0]?.attrs.durationMs).toEqual(expect.any(Number));
  });

  it('records error on network failure', async () => {
    const { tracer, spans } = mockTracer();
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('connection reset'));

    await expect(
      tracedFetch('https://api.example.test/fail', undefined, {
        tracer,
        tool: 'geocodeLocation',
      }),
    ).rejects.toThrow('connection reset');

    expect(spans[0]?.attrs.error).toBe(true);
    expect(spans[0]?.ended).toBe(true);
  });
});