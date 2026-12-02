/**
 * Phase 3 RAG — ingest, Gemini embeddings, pgvector persist (retrieval later).
 */
export {
  EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
} from './embedding.constants';
export {
  GeminiEmbeddingService,
  type ChunkEmbedder,
  type GeminiEmbeddingClient,
} from './embedding.service';
export { EmbeddingPipelineService } from './embedding-pipeline.service';
export { PgVectorStore } from './pg-vector-store';
export type { EmbeddingRecord, VectorStoreWriter } from './vector-store.port';
export {
  FixtureDocumentScraper,
  HttpDocumentScraper,
  type DocumentScraper,
} from './document-scraper';
export {
  documentChunkSchema,
  knowledgeSourceIdSchema,
  ragSourceCatalog,
  scrapedDocumentSchema,
  type DocumentChunk,
  type KnowledgeSourceId,
  type RagSourceDescriptor,
  type ScrapedDocument,
} from './ingest.schemas';
export { IngestionService } from './ingestion.service';