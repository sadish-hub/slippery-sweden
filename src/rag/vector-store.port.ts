export interface EmbeddingRecord {
  content: string;
  metadata: Record<string, unknown>;
  embedding: number[];
}

export interface SimilaritySearchHit {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  /** Cosine similarity in [0, 1] (1 = identical direction). */
  score: number;
}

export interface VectorStoreWriter {
  insertEmbeddings(records: EmbeddingRecord[]): Promise<string[]>;
}

export interface VectorStoreReader {
  searchSimilar(embedding: number[], limit: number): Promise<SimilaritySearchHit[]>;
}