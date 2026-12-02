import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { TRACER } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
import type { DocumentScraper } from './document-scraper';
import {
  createDocumentScraper,
  DOCUMENT_SCRAPER,
  isLiveIngestHttpEnabled,
} from './document-scraper.factory';
import { EmbeddingPipelineService } from './embedding-pipeline.service';
import { GeminiEmbeddingService } from './embedding.service';
import { IngestionService } from './ingestion.service';
import { KnowledgeBaseRetrievalTool } from './rag-retrieval.tool';
import { PgVectorStore } from './pg-vector-store';

export const RAG_PG_POOL = 'RAG_PG_POOL';

export { DOCUMENT_SCRAPER } from './document-scraper.factory';

@Module({
  providers: [
    {
      provide: RAG_PG_POOL,
      useFactory: (config: ConfigService): Pool | null => {
        const url =
          config.get<string>('DATABASE_URL') ?? process.env.DATABASE_URL;
        if (!url) {
          return null;
        }
        return new Pool({ connectionString: url });
      },
      inject: [ConfigService],
    },
    {
      provide: GeminiEmbeddingService,
      useFactory: (
        config: ConfigService,
        tracer?: Tracer,
      ): GeminiEmbeddingService | null => {
        const apiKey =
          config.get<string>('GOOGLE_API_KEY') ?? process.env.GOOGLE_API_KEY;
        if (!apiKey) {
          return null;
        }
        return new GeminiEmbeddingService(apiKey, undefined, undefined, tracer);
      },
      inject: [ConfigService, { token: TRACER, optional: true }],
    },
    {
      provide: PgVectorStore,
      useFactory: (pool: Pool | null): PgVectorStore | null =>
        pool ? new PgVectorStore(pool) : null,
      inject: [RAG_PG_POOL],
    },
    {
      provide: KnowledgeBaseRetrievalTool,
      useFactory: (
        config: ConfigService,
        embedder: GeminiEmbeddingService | null,
        vectorStore: PgVectorStore | null,
      ) => {
        if (embedder && vectorStore) {
          return new KnowledgeBaseRetrievalTool(
            config,
            embedder,
            vectorStore,
          );
        }
        return new KnowledgeBaseRetrievalTool(config);
      },
      inject: [ConfigService, GeminiEmbeddingService, PgVectorStore],
    },
    {
      provide: DOCUMENT_SCRAPER,
      useFactory: (tracer?: Tracer) =>
        createDocumentScraper({
          liveHttp: isLiveIngestHttpEnabled(),
          tracer,
        }),
      inject: [{ token: TRACER, optional: true }],
    },
    {
      provide: IngestionService,
      useFactory: (scraper: DocumentScraper) => new IngestionService(scraper),
      inject: [DOCUMENT_SCRAPER],
    },
    {
      provide: EmbeddingPipelineService,
      useFactory: (
        embedder: GeminiEmbeddingService | null,
        store: PgVectorStore | null,
      ) =>
        embedder && store
          ? new EmbeddingPipelineService(embedder, store)
          : null,
      inject: [GeminiEmbeddingService, PgVectorStore],
    },
  ],
  exports: [
    KnowledgeBaseRetrievalTool,
    GeminiEmbeddingService,
    PgVectorStore,
    IngestionService,
    EmbeddingPipelineService,
    DOCUMENT_SCRAPER,
  ],
})
export class RagModule {}