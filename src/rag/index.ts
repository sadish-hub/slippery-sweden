/**
 * Phase 3 RAG — ingest, embeddings, pgvector persist, retrieveKnowledgeBase.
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
export { InMemoryVectorStore } from './in-memory-vector-store';
export {
  KnowledgeBaseRetrievalTool,
  retrieveKnowledgeBaseInputSchema,
  retrieveKnowledgeBaseOutputSchema,
  retrievedKnowledgeChunkSchema,
  type RetrieveKnowledgeBaseInput,
  type RetrieveKnowledgeBaseOutput,
  type RetrievedKnowledgeChunk,
} from './rag-retrieval.tool';
export { RagRetrievalService } from './rag-retrieval.service';
export type {
  EmbeddingRecord,
  SimilaritySearchHit,
  VectorStoreReader,
  VectorStoreWriter,
} from './vector-store.port';
export {
  FixtureDocumentScraper,
  HttpDocumentScraper,
  type DocumentScraper,
} from './document-scraper';
export {
  createDocumentScraper,
  DOCUMENT_SCRAPER,
  isLiveIngestHttpEnabled,
  loadDefaultIngestFixtures,
} from './document-scraper.factory';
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
export { RagModule, RAG_PG_POOL } from './rag.module';