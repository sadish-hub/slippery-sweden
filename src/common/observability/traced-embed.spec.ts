import { describe, expect, it } from 'vitest';
import { tracedEmbed } from './traced-embed';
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

describe('tracedEmbed', () => {
  it('opens and ends a tool.embedding span with tool, label, and model', async () => {
    const { tracer, spans } = mockTracer();

    const value = await tracedEmbed(
      async () => [0.1, 0.2],
      {
        tracer,
        tool: 'retrieveKnowledgeBase',
        label: 'gemini.embedQuery',
        model: 'gemini-embedding-2',
      },
    );

    expect(value).toEqual([0.1, 0.2]);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.name).toBe('tool.embedding');
    expect(spans[0]?.attrs.tool).toBe('retrieveKnowledgeBase');
    expect(spans[0]?.attrs.label).toBe('gemini.embedQuery');
    expect(spans[0]?.attrs['embedding.model']).toBe('gemini-embedding-2');
    expect(spans[0]?.ended).toBe(true);
    expect(spans[0]?.attrs.durationMs).toEqual(expect.any(Number));
  });

  it('records error on failure', async () => {
    const { tracer, spans } = mockTracer();

    await expect(
      tracedEmbed(
        async () => {
          throw new Error('rate limited');
        },
        { tracer, tool: 'retrieveKnowledgeBase', label: 'gemini.embedQuery' },
      ),
    ).rejects.toThrow('rate limited');

    expect(spans[0]?.attrs.error).toBe(true);
    expect(spans[0]?.ended).toBe(true);
  });
});