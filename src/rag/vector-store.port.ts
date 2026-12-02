export interface EmbeddingRecord {
  content: string;
  metadata: Record<string, unknown>;
  embedding: number[];
}

export interface VectorStoreWriter {
  insertEmbeddings(records: EmbeddingRecord[]): Promise<string[]>;
}