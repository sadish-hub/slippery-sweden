import { describe, expect, it, vi } from 'vitest';
import { EMBEDDING_DIMENSIONS } from './embedding.constants';
import type { QueryEmbedder } from './embedding.service';
import { InMemoryVectorStore } from './in-memory-vector-store';
import { RagRetrievalService } from './rag-retrieval.service';

const dim = EMBEDDING_DIMENSIONS;

function unitVector(index: number): number[] {
  const v = Array.from({ length: dim }, () => 0);
  v[index] = 1;
  return v;
}

describe('RagRetrievalService', () => {
  it('retrieveKnowledgeBase returns topK chunks ranked by cosine similarity', async () => {
    const store = new InMemoryVectorStore();
    await store.insertEmbeddings([
      {
        content: 'Leta efter CE-märkta halkskydd',
        metadata: {
          chunkId: 'ntf-0',
          sourceId: 'ntf',
          url: 'https://ntf.se/konsumentupplysning/gaende/halkskydd/',
          title: 'NTF: Halkskydd',
          section: 'Köpråd',
        },
        embedding: unitVector(0),
      },
      {
        content: 'Salt används vid temperaturer ner till cirka 6–10 minusgrader',
        metadata: {
          chunkId: 'tv-0',
          sourceId: 'trafikverket',
          url: 'https://www.trafikverket.se/resa-och-trafik/underhall/sa-skotervi-vagar/vintervaghallning/',
          title: 'Trafikverket: Vinterväghållning',
        },
        embedding: unitVector(1),
      },
    ]);

    const queryEmbedder: QueryEmbedder = {
      embedQuery: vi.fn().mockResolvedValue(unitVector(0)),
    };

    const service = new RagRetrievalService(queryEmbedder, store);
    const result = await service.retrieveKnowledgeBase({
      query: 'CE-märkta halkskydd',
      topK: 2,
    });

    expect(queryEmbedder.embedQuery).toHaveBeenCalledWith('CE-märkta halkskydd');
    expect(result.chunks).toHaveLength(2);
    expect(result.chunks[0]!.sourceId).toBe('ntf');
    expect(result.chunks[0]!.score).toBeGreaterThan(result.chunks[1]!.score);
    expect(result.chunks[0]!.snippet).toContain('CE-märkta');
  });

  it('rejects invalid input before embedding', async () => {
    const queryEmbedder: QueryEmbedder = {
      embedQuery: vi.fn(),
    };
    const store = new InMemoryVectorStore();
    const service = new RagRetrievalService(queryEmbedder, store);

    await expect(
      service.retrieveKnowledgeBase({ query: '', topK: 3 }),
    ).rejects.toThrow();

    expect(queryEmbedder.embedQuery).not.toHaveBeenCalled();
  });
});