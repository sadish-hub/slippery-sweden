import { trace, type Span as OtelSpan, type Tracer as OtelApiTracer } from '@opentelemetry/api';
import {
  NoopTracer,
  type Span,
  type SpanAttributes,
  type Tracer,
} from './tracing.stub';

export type TracerResolveOptions = {
  otelEnabled: boolean;
  nodeEnv: string;
  serviceName: string;
};

class OtelSpanAdapter implements Span {
  constructor(private readonly inner: OtelSpan) {}

  setAttributes(attrs: SpanAttributes): void {
    this.inner.setAttributes(attrs);
  }

  end(): void {
    this.inner.end();
  }
}

class OtelTracerAdapter implements Tracer {
  constructor(private readonly inner: OtelApiTracer) {}

  startSpan(name: string, attributes?: SpanAttributes): Span {
    const span = this.inner.startSpan(name, { attributes });
    return new OtelSpanAdapter(span);
  }
}

/** Resolve production tracer: noop in tests or when OTEL is off. */
export function createTracer(opts: TracerResolveOptions): Tracer {
  if (!opts.otelEnabled || opts.nodeEnv === 'test') {
    return new NoopTracer();
  }
  return new OtelTracerAdapter(trace.getTracer(opts.serviceName));
}