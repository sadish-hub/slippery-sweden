/**
 * Phase 3 RAG — ingest foothold (chunking only; embeddings/retrieval later).
 */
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