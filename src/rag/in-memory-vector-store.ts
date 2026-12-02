import type {
  EmbeddingRecord,
  SimilaritySearchHit,
  VectorStoreReader,
  VectorStoreWriter,
} from './vector-store.port';

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Deterministic in-memory store for retrieval unit tests (no Docker / pg).
 */
export class InMemoryVectorStore implements VectorStoreWriter, VectorStoreReader {
  private readonly rows: Array<EmbeddingRecord & { id: string }> = [];
  private seq = 0;

  async insertEmbeddings(records: EmbeddingRecord[]): Promise<string[]> {
    const ids: string[] = [];
    for (const record of records) {
      const id = `mem-${++this.seq}`;
      this.rows.push({ ...record, id });
      ids.push(id);
    }
    return ids;
  }

  async searchSimilar(
    embedding: number[],
    limit: number,
  ): Promise<SimilaritySearchHit[]> {
    const ranked = this.rows
      .map(row => ({
        id: row.id,
        content: row.content,
        metadata: row.metadata,
        score: cosineSimilarity(embedding, row.embedding),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return ranked;
  }
}