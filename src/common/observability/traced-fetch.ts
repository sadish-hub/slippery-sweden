import { defaultTracer, type SpanAttributes, type Tracer } from './tracing.stub';

export type TracedFetchOptions = {
  tracer?: Tracer;
  /** Agent tool id for span correlation (e.g. geocodeLocation). */
  tool: string;
  /** Optional sub-operation label (e.g. SMHI catalogue fetch). */
  label?: string;
};

function hostFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown';
  }
}

/**
 * Wraps `fetch` with a `tool.http` span via the injected TRACER (noop in test).
 */
export async function tracedFetch(
  url: string,
  init: RequestInit | undefined,
  opts: TracedFetchOptions,
): Promise<Response> {
  const tracer = opts.tracer ?? defaultTracer;
  const method = init?.method?.toUpperCase() ?? 'GET';
  const started = Date.now();
  const attributes: SpanAttributes = {
    tool: opts.tool,
    'http.method': method,
    'http.url.host': hostFromUrl(url),
  };
  if (opts.label) {
    attributes.label = opts.label;
  }

  const span = tracer.startSpan('tool.http', attributes);
  try {
    const response = await fetch(url, init);
    span.setAttributes({
      'http.status_code': response.status,
      durationMs: Date.now() - started,
    });
    return response;
  } catch (error) {
    span.setAttributes({
      error: true,
      durationMs: Date.now() - started,
    });
    throw error;
  } finally {
    span.end();
  }
}