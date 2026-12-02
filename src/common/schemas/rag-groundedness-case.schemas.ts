import { z } from 'zod';
import { ragRelevantChunkSchema } from './rag-eval-case.schemas';

export const ragExpectedAdviceSchema = z.object({
  mustInclude: z.array(z.string().min(1)).default([]),
  mustCite: z.array(z.string().min(1)).default([]),
  mustNotInclude: z.array(z.string().min(1)).optional(),
});

export const ragGroundednessEvalCaseSchema = z.object({
  id: z.string().min(1),
  source: z.literal('hand-labeled'),
  query: z.string().min(1),
  retrievalChunks: z.array(ragRelevantChunkSchema).min(1),
  sampleAgentOutput: z.string().min(1),
  ungroundedSampleOutput: z.string().min(1).optional(),
  uncitedSampleOutput: z.string().min(1).optional(),
  expectedAdvice: ragExpectedAdviceSchema,
  minGroundedness: z.number().min(0).max(1).default(1),
  minCitationCorrectness: z.number().min(0).max(1).default(1),
});

export const ragGroundednessEvalDatasetSchema = z.object({
  version: z.string().min(1),
  description: z.string().min(1),
  cases: z.array(ragGroundednessEvalCaseSchema).min(1),
});

export type RagExpectedAdvice = z.infer<typeof ragExpectedAdviceSchema>;
export type RagGroundednessEvalCase = z.infer<
  typeof ragGroundednessEvalCaseSchema
>;
export type RagGroundednessEvalDataset = z.infer<
  typeof ragGroundednessEvalDatasetSchema
>;