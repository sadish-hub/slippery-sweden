import { z } from 'zod';
import {
  retrieveKnowledgeBaseInputSchema,
  retrieveKnowledgeBaseOkSchema,
  type RetrieveKnowledgeBaseInput,
  type RetrievedKnowledgeChunk,
} from '../common/schemas/rag-retrieval.schemas';
import type { QueryEmbedder } from './embedding.service';
import { knowledgeSourceIdSchema } from './ingest.schemas';
import type { SimilaritySearchHit, VectorStoreReader } from './vector-store.port';

const SNIPPET_MAX_CHARS = 500;

const metadataSchema = z.object({
  chunkId: z.string().min(1).optional(),
  sourceId: knowledgeSourceIdSchema,
  url: z.string().url(),
  title: z.string().min(1),
  section: z.string().min(1).optional(),
});

function toSnippet(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length <= SNIPPET_MAX_CHARS) {
    return trimmed;
  }
  return `${trimmed.slice(0, SNIPPET_MAX_CHARS - 1)}…`;
}

function mapHit(hit: SimilaritySearchHit): RetrievedKnowledgeChunk {
  const meta = metadataSchema.parse(hit.metadata);
  return {
    chunkId: meta.chunkId,
    sourceId: meta.sourceId,
    url: meta.url,
    title: meta.title,
    section: meta.section,
    snippet: toSnippet(hit.content),
    score: Math.min(1, Math.max(0, hit.score)),
  };
}

export class RagRetrievalService {
  constructor(
    private readonly queryEmbedder: QueryEmbedder,
    private readonly vectorStore: VectorStoreReader,
  ) {}

  async retrieveKnowledgeBase(
    input: RetrieveKnowledgeBaseInput,
  ): Promise<{
    query: string;
    topK: number;
    chunks: RetrievedKnowledgeChunk[];
  }> {
    const { query, topK } = retrieveKnowledgeBaseInputSchema.parse(input);
    const queryVector = await this.queryEmbedder.embedQuery(query);
    const hits = await this.vectorStore.searchSimilar(queryVector, topK);
    const output = {
      query,
      topK,
      chunks: hits.map(mapHit),
    };
    return retrieveKnowledgeBaseOkSchema
      .omit({ status: true })
      .parse(output);
  }
}