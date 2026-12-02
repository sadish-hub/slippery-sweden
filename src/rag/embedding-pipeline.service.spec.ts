import { describe, expect, it, vi } from 'vitest';
import type { DocumentChunk } from './ingest.schemas';
import { EmbeddingPipelineService } from './embedding-pipeline.service';
import type { ChunkEmbedder } from './embedding.service';
import type { VectorStoreWriter } from './vector-store.port';

const sampleChunk: DocumentChunk = {
  chunkId: '1177-0',
  sourceId: '1177',
  url: 'https://www.1177.se/fallskador/',
  title: 'Fall prevention',
  section: 'Tips',
  content: 'Use ice cleats outdoors.',
  index: 0,
};

describe('EmbeddingPipelineService', () => {
  it('embeds each chunk and persists via vector store (no live Gemini or Postgres)', async () => {
    const vector = Array.from({ length: 768 }, () => 0.5);
    const embedder: ChunkEmbedder = {
      embedDocumentChunk: vi.fn().mockResolvedValue(vector),
    };
    const store: VectorStoreWriter = {
      insertEmbeddings: vi.fn().mockResolvedValue(['uuid-1']),
    };

    const pipeline = new EmbeddingPipelineService(embedder, store);
    const ids = await pipeline.embedAndPersist([sampleChunk]);

    expect(embedder.embedDocumentChunk).toHaveBeenCalledWith(
      sampleChunk.content,
      sampleChunk.title,
    );
    expect(store.insertEmbeddings).toHaveBeenCalledWith([
      expect.objectContaining({
        content: sampleChunk.content,
        metadata: expect.objectContaining({
          chunkId: '1177-0',
          sourceId: '1177',
          url: sampleChunk.url,
          title: sampleChunk.title,
          section: 'Tips',
          index: 0,
        }),
        embedding: vector,
      }),
    ]);
    expect(ids).toEqual(['uuid-1']);
  });
});