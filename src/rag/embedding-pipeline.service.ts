import type { DocumentChunk } from './ingest.schemas';
import type { ChunkEmbedder } from './embedding.service';
import type { EmbeddingRecord, VectorStoreWriter } from './vector-store.port';

/**
 * Chunks → Gemini embeddings → pgvector `embeddings` table. No retrieval yet.
 */
export class EmbeddingPipelineService {
  constructor(
    private readonly embedder: ChunkEmbedder,
    private readonly store: VectorStoreWriter,
  ) {}

  async embedAndPersist(chunks: DocumentChunk[]): Promise<string[]> {
    if (chunks.length === 0) {
      return [];
    }

    const records: EmbeddingRecord[] = [];
    for (const chunk of chunks) {
      const embedding = await this.embedder.embedDocumentChunk(
        chunk.content,
        chunk.title,
      );
      records.push({
        content: chunk.content,
        metadata: {
          chunkId: chunk.chunkId,
          sourceId: chunk.sourceId,
          url: chunk.url,
          title: chunk.title,
          section: chunk.section,
          index: chunk.index,
        },
        embedding,
      });
    }

    return this.store.insertEmbeddings(records);
  }
}