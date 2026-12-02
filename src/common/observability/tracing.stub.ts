/**
 * Lightweight OpenTelemetry-shaped stub for a future full tracing stack.
 * Logs can carry span-like fields (tool, durationMs, event) today;
 * swap this for real @opentelemetry/api spans without changing call sites.
 */

export type SpanAttributes = Record<string, string | number | boolean>;

export type Span = {
  setAttributes(attrs: SpanAttributes): void;
  end(): void;
};

export type Tracer = {
  startSpan(name: string, attributes?: SpanAttributes): Span;
};

class NoopSpan implements Span {
  setAttributes(_attrs: SpanAttributes): void {}
  end(): void {}
}

export class NoopTracer implements Tracer {
  startSpan(_name: string, _attributes?: SpanAttributes): Span {
    return new NoopSpan();
  }
}

export const defaultTracer: Tracer = new NoopTracer();
