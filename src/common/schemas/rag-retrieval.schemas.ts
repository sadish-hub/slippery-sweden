import { z } from 'zod';
import { knowledgeSourceIdSchema } from '../../rag/ingest.schemas';

export const retrieveKnowledgeBaseInputSchema = z.object({
  query: z.string().min(1).max(2000),
  topK: z.number().int().min(1).max(20).default(5),
});

export type RetrieveKnowledgeBaseInput = z.infer<
  typeof retrieveKnowledgeBaseInputSchema
>;

export const retrievedKnowledgeChunkSchema = z.object({
  chunkId: z.string().min(1).optional(),
  sourceId: knowledgeSourceIdSchema,
  url: z.string().url(),
  title: z.string().min(1),
  section: z.string().min(1).optional(),
  snippet: z.string().min(1),
  score: z.number().min(0).max(1),
});

export const retrieveKnowledgeBaseOkSchema = z.object({
  status: z.literal('ok'),
  query: z.string().min(1),
  topK: z.number().int().min(1),
  chunks: z.array(retrievedKnowledgeChunkSchema),
});

export const retrieveKnowledgeBaseSkippedSchema = z.object({
  status: z.literal('skipped'),
  reason: z.enum([
    'missing_api_key',
    'missing_database_url',
    'not_configured',
  ]),
  message: z.string().min(1),
  query: z.string().min(1),
  topK: z.number().int().min(1),
  chunks: z.array(retrievedKnowledgeChunkSchema).default([]),
});

export const retrieveKnowledgeBaseOutputSchema = z.discriminatedUnion(
  'status',
  [retrieveKnowledgeBaseOkSchema, retrieveKnowledgeBaseSkippedSchema],
);

export type RetrievedKnowledgeChunk = z.infer<
  typeof retrievedKnowledgeChunkSchema
>;
export type RetrieveKnowledgeBaseOutput = z.infer<
  typeof retrieveKnowledgeBaseOutputSchema
>;