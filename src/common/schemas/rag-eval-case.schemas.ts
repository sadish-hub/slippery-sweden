import { z } from 'zod';
import { knowledgeSourceIdSchema } from '../../rag/ingest.schemas';

export const ragRelevantChunkSchema = z.object({
  chunkId: z.string().min(1).optional(),
  sourceId: knowledgeSourceIdSchema,
  url: z.string().url(),
  text: z.string().min(1),
});

export const ragEvalCaseSchema = z.object({
  id: z.string().min(1),
  source: z.literal('hand-labeled'),
  query: z.string().min(1),
  relevantChunks: z.array(ragRelevantChunkSchema).min(1),
  minRetrievalRecall: z.number().min(0).max(1).default(1),
});

export const ragEvalDatasetSchema = z.object({
  version: z.string().min(1),
  description: z.string().min(1),
  cases: z.array(ragEvalCaseSchema).min(1),
});

export type RagRelevantChunk = z.infer<typeof ragRelevantChunkSchema>;
export type RagEvalCase = z.infer<typeof ragEvalCaseSchema>;
export type RagEvalDataset = z.infer<typeof ragEvalDatasetSchema>;