import { TaskType } from '@google/generative-ai';
import { describe, expect, it, vi } from 'vitest';
import type { Span, Tracer } from '../common/observability/tracing.stub';
import {
  EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
} from './embedding.constants';
import { GeminiEmbeddingService, type ChunkEmbedder } from './embedding.service';

describe('GeminiEmbeddingService', () => {
  it('calls gemini-embedding-2 with RETRIEVAL_DOCUMENT and returns 768-dim vector', async () => {
    const embedContent = vi.fn().mockResolvedValue({
      embedding: { values: Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => i / 1000) },
    });
    const getGenerativeModel = vi.fn().mockReturnValue({ embedContent });
    const client = { getGenerativeModel } as never;

    const service = new GeminiEmbeddingService('test-key', undefined, client);
    const vector = await service.embedDocumentChunk('Halka på is', 'Fall prevention');

    expect(getGenerativeModel).toHaveBeenCalledWith({ model: GEMINI_EMBEDDING_MODEL });
    expect(embedContent).toHaveBeenCalledWith({
      content: { role: 'user', parts: [{ text: 'Halka på is' }] },
      taskType: TaskType.RETRIEVAL_DOCUMENT,
      title: 'Fall prevention',
    });
    expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
  });

  it('rejects unexpected embedding dimensions', async () => {
    const embedContent = vi.fn().mockResolvedValue({
      embedding: { values: [0.1, 0.2] },
    });
    const client = {
      getGenerativeModel: () => ({ embedContent }),
    } as never;

    const service = new GeminiEmbeddingService('test-key', undefined, client);
    await expect(service.embedDocumentChunk('short')).rejects.toThrow(/768/);
  });

  it('calls gemini-embedding-2 with RETRIEVAL_QUERY for queries', async () => {
    const embedContent = vi.fn().mockResolvedValue({
      embedding: { values: Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.3) },
    });
    const client = {
      getGenerativeModel: vi.fn().mockReturnValue({ embedContent }),
    } as never;

    const service = new GeminiEmbeddingService('test-key', undefined, client);
    await service.embedQuery('ice cleat selection');

    expect(embedContent).toHaveBeenCalledWith({
      content: { role: 'user', parts: [{ text: 'ice cleat selection' }] },
      taskType: TaskType.RETRIEVAL_QUERY,
    });
  });

  it('exposes ChunkEmbedder interface for pipeline injection', () => {
    const mock: ChunkEmbedder = {
      embedDocumentChunk: vi.fn().mockResolvedValue([]),
    };
    expect(mock.embedDocumentChunk).toBeDefined();
  });

  it('emits tool.embedding span for embedQuery when tracer is provided', async () => {
    const embedContent = vi.fn().mockResolvedValue({
      embedding: { values: Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.3) },
    });
    const client = {
      getGenerativeModel: vi.fn().mockReturnValue({ embedContent }),
    } as never;

    const spans: Array<{ name: string; attrs: Record<string, unknown> }> = [];
    const tracer: Tracer = {
      startSpan(name, attributes) {
        const record = { name, attrs: { ...(attributes ?? {}) } };
        spans.push(record);
        const span: Span = {
          setAttributes(attrs) {
            Object.assign(record.attrs, attrs);
          },
          end() {},
        };
        return span;
      },
    };

    const service = new GeminiEmbeddingService('test-key', undefined, client, tracer);
    await service.embedQuery('halka');

    expect(spans[0]?.name).toBe('tool.embedding');
    expect(spans[0]?.attrs.tool).toBe('retrieveKnowledgeBase');
    expect(spans[0]?.attrs.label).toBe('gemini.embedQuery');
  });
});