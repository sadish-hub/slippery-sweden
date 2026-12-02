import { describe, expect, it, vi } from 'vitest';
import { EMBEDDING_DIMENSIONS } from './embedding.constants';
import type { QueryEmbedder } from './embedding.service';
import { InMemoryVectorStore } from './in-memory-vector-store';
import { KnowledgeBaseRetrievalTool } from './rag-retrieval.tool';

describe('KnowledgeBaseRetrievalTool (retrieveKnowledgeBase)', () => {
  it('delegates to retrieval service and validates output schema', async () => {
    const embedQuery = vi
      .fn()
      .mockResolvedValue(Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.5));
    const queryEmbedder: QueryEmbedder = { embedQuery };
    const store = new InMemoryVectorStore();
    await store.insertEmbeddings([
      {
        content: 'Ta bort mattor och sladdar',
        metadata: {
          chunkId: '1177-0',
          sourceId: '1177',
          url: 'https://www.1177.se/olyckor--skador/skador-pa-overkropp-och-hofter/fallskador/',
          title: '1177 Vårdguiden: Fall prevention',
        },
        embedding: Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.5),
      },
    ]);

    const tool = new KnowledgeBaseRetrievalTool(queryEmbedder, store);
    const result = await tool.execute({
      query: 'prevent falls indoors',
      topK: 1,
    });

    expect(result.query).toBe('prevent falls indoors');
    expect(result.chunks[0]!.url).toContain('1177.se');
  });
});