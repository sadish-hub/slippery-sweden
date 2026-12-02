import { Injectable } from '@nestjs/common';
import {
  retrieveKnowledgeBaseInputSchema,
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

/**
 * Agent-facing `retrieveKnowledgeBase` tool — query embedding + pgvector similarity.
 * Inject mocked embedder/store in unit tests (no live Gemini / Docker).
 */
@Injectable()
export class KnowledgeBaseRetrievalTool {
  private readonly retrieval: RagRetrievalService;

  constructor(
    queryEmbedder: QueryEmbedder,
    vectorStore: VectorStoreReader,
  ) {
    this.retrieval = new RagRetrievalService(queryEmbedder, vectorStore);
  }

  async execute(
    input: RetrieveKnowledgeBaseInput,
  ): Promise<RetrieveKnowledgeBaseOutput> {
    retrieveKnowledgeBaseInputSchema.parse(input);
    return this.retrieval.retrieveKnowledgeBase(input);
  }
}