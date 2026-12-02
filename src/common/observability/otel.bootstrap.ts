import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import {
  ConsoleSpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-base';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import type { AppConfig } from '../config/app.config';

let provider: NodeTracerProvider | undefined;

/**
 * Register a Node tracer provider when OTEL_ENABLED and not in test.
 * Uses OTLP HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set; otherwise console export.
 */
export function maybeInitOpenTelemetry(config: AppConfig): void {
  if (!config.OTEL_ENABLED || config.NODE_ENV === 'test') {
    return;
  }
  if (provider) {
    return;
  }

  const exporter = config.OTEL_EXPORTER_OTLP_ENDPOINT
    ? new OTLPTraceExporter({ url: config.OTEL_EXPORTER_OTLP_ENDPOINT })
    : new ConsoleSpanExporter();

  provider = new NodeTracerProvider({
    resource: new Resource({
      'service.name': config.OTEL_SERVICE_NAME,
    }),
    spanProcessors: [new SimpleSpanProcessor(exporter)],
  });
  provider.register();
}

export async function shutdownOpenTelemetry(): Promise<void> {
  await provider?.shutdown();
}