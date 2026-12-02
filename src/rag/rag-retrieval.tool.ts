import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  retrieveKnowledgeBaseInputSchema,
  retrieveKnowledgeBaseOutputSchema,
  type RetrieveKnowledgeBaseInput,
  type RetrieveKnowledgeBaseOutput,
} from '../common/schemas/rag-retrieval.schemas';
import type { QueryEmbedder } from './embedding.service';
import { RagRetrievalService } from './rag-retrieval.service';
import type { VectorStoreReader } from './vector-store.port';

export {
  retrieveKnowledgeBaseInputSchema,
  retrieveKnowledgeBaseOutputSchema,
  retrievedKnowledgeChunkSchema,
  type RetrieveKnowledgeBaseInput,
  type RetrieveKnowledgeBaseOutput,
  type RetrievedKnowledgeChunk,
} from '../common/schemas/rag-retrieval.schemas';

type SkipReason =
  | 'missing_api_key'
  | 'missing_database_url'
  | 'not_configured';

/**
 * Agent-facing `retrieveKnowledgeBase` tool — query embedding + pgvector similarity.
 * When `GOOGLE_API_KEY` or `DATABASE_URL` is unset (or deps not injected), returns
 * `{ status: 'skipped' }` so the agent can continue with weather data only.
 * Inject mocked embedder/store in unit tests (no live Gemini / Docker).
 */
@Injectable()
export class KnowledgeBaseRetrievalTool {
  private readonly retrieval: RagRetrievalService | null;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() queryEmbedder?: QueryEmbedder,
    @Optional() vectorStore?: VectorStoreReader,
  ) {
    if (queryEmbedder && vectorStore) {
      this.retrieval = new RagRetrievalService(queryEmbedder, vectorStore);
    } else {
      this.retrieval = null;
    }
  }

  async execute(
    input: RetrieveKnowledgeBaseInput,
  ): Promise<RetrieveKnowledgeBaseOutput> {
    const validated = retrieveKnowledgeBaseInputSchema.parse(input);

    if (!this.retrieval) {
      const skip = this.resolveSkipReason();
      return retrieveKnowledgeBaseOutputSchema.parse({
        status: 'skipped',
        reason: skip.reason,
        message: skip.message,
        query: validated.query,
        topK: validated.topK,
        chunks: [],
      });
    }

    const result = await this.retrieval.retrieveKnowledgeBase(validated);
    return retrieveKnowledgeBaseOutputSchema.parse({
      status: 'ok',
      ...result,
    });
  }

  private resolveSkipReason(): { reason: SkipReason; message: string } {
    const apiKey =
      this.configService?.get<string>('GOOGLE_API_KEY') ??
      process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      return {
        reason: 'missing_api_key',
        message:
          'GOOGLE_API_KEY is not set; knowledge-base retrieval skipped. Proceed with weather and general reasoning only.',
      };
    }
    const databaseUrl =
      this.configService?.get<string>('DATABASE_URL') ??
      process.env.DATABASE_URL;
    if (!databaseUrl) {
      return {
        reason: 'missing_database_url',
        message:
          'DATABASE_URL is not set; knowledge-base retrieval skipped. Proceed without RAG context.',
      };
    }
    return {
      reason: 'not_configured',
      message:
        'RAG retrieval is not fully configured in this runtime; proceed without knowledge-base chunks.',
    };
  }
}