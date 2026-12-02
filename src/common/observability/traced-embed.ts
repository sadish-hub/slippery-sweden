import { defaultTracer, type SpanAttributes, type Tracer } from './tracing.stub';

export type TracedEmbedOptions = {
  tracer?: Tracer;
  /** Agent tool id for span correlation (e.g. retrieveKnowledgeBase). */
  tool: string;
  /** Optional sub-operation label (e.g. gemini.embedQuery). */
  label?: string;
  /** Embedding model name when known. */
  model?: string;
};

/**
 * Wraps a Gemini (or other) embedding call with a `tool.embedding` span via TRACER.
 */
export async function tracedEmbed<T>(
  operation: () => Promise<T>,
  opts: TracedEmbedOptions,
): Promise<T> {
  const tracer = opts.tracer ?? defaultTracer;
  const started = Date.now();
  const attributes: SpanAttributes = { tool: opts.tool };
  if (opts.label) {
    attributes.label = opts.label;
  }
  if (opts.model) {
    attributes['embedding.model'] = opts.model;
  }

  const span = tracer.startSpan('tool.embedding', attributes);
  try {
    const result = await operation();
    span.setAttributes({ durationMs: Date.now() - started });
    return result;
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