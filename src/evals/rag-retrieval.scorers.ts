import { createScorer } from '@mastra/core/evals';
import type { RetrieveKnowledgeBaseOutput } from '../common/schemas/rag-retrieval.schemas';
import {
  ragEvalDatasetSchema,
  type RagEvalCase,
  type RagEvalDataset,
} from '../common/schemas/rag-eval-case.schemas';

export const RAG_RETRIEVAL_RECALL_SCORER_ID = 'rag-retrieval-recall-scorer';

export interface RagRetrievalRecallInput {
  case: RagEvalCase;
  retrieval: RetrieveKnowledgeBaseOutput;
}

function chunkMatchesRelevant(
  snippet: string,
  url: string,
  relevant: RagEvalCase['relevantChunks'][number],
): boolean {
  if (url !== relevant.url) {
    return false;
  }
  const needle = relevant.text.toLowerCase();
  return snippet.toLowerCase().includes(needle);
}

export function scoreRetrievalRecall({
  case: evalCase,
  retrieval,
}: RagRetrievalRecallInput): number {
  if (evalCase.relevantChunks.length === 0) {
    return 0;
  }
  let hits = 0;
  for (const relevant of evalCase.relevantChunks) {
    const found = retrieval.chunks.some(chunk =>
      chunkMatchesRelevant(chunk.snippet, chunk.url, relevant),
    );
    if (found) {
      hits += 1;
    }
  }
  return hits / evalCase.relevantChunks.length;
}

export interface RagRecallScorerOptions {
  mockScore?: (input: RagRetrievalRecallInput) => number;
}

/**
 * Offline recall scorer for labeled RAG queries (no live DB).
 * Supply `retrieval` output from mocked stores in unit tests.
 */
export function createRagRetrievalRecallScorer(
  options: RagRecallScorerOptions = {},
) {
  return createScorer({
    id: RAG_RETRIEVAL_RECALL_SCORER_ID,
    description:
      'Fraction of hand-labeled relevant chunks present in retrieveKnowledgeBase results',
  })
    .analyze(async ({ run }) => {
      if (options.mockScore) {
        return options.mockScore({
          case: run.groundTruth as RagEvalCase,
          retrieval: run.output as RetrieveKnowledgeBaseOutput,
        });
      }
      return scoreRetrievalRecall({
        case: run.groundTruth as RagEvalCase,
        retrieval: run.output as RetrieveKnowledgeBaseOutput,
      });
    })
    .generateScore(({ results, run }) => {
      if (options.mockScore) {
        const v = results.analyzeStepResult;
        return typeof v === 'number' ? v : 0;
      }
      const recall =
        typeof results.analyzeStepResult === 'number'
          ? results.analyzeStepResult
          : 0;
      const evalCase = run.groundTruth as RagEvalCase;
      const minRecall = evalCase?.minRetrievalRecall ?? 1;
      return recall >= minRecall ? 1 : recall;
    });
}

export interface RunRagRetrievalEvalsOptions {
  dataset: RagEvalDataset;
  retrieve: (query: string, topK: number) => Promise<RetrieveKnowledgeBaseOutput>;
  topK?: number;
}

export async function runRagRetrievalEvals({
  dataset,
  retrieve,
  topK = 5,
}: RunRagRetrievalEvalsOptions): Promise<{
  cases: Array<{ id: string; recall: number; passed: boolean }>;
  meanRecall: number;
}> {
  const parsed = ragEvalDatasetSchema.parse(dataset);
  const scorer = createRagRetrievalRecallScorer();
  const cases: Array<{ id: string; recall: number; passed: boolean }> = [];

  for (const evalCase of parsed.cases) {
    const retrieval = await retrieve(evalCase.query, topK);
    const recall = scoreRetrievalRecall({ case: evalCase, retrieval });
    const scored = await scorer.run({
      input: evalCase.query,
      output: retrieval,
      groundTruth: evalCase,
    });
    cases.push({
      id: evalCase.id,
      recall,
      passed: (scored.score ?? 0) >= evalCase.minRetrievalRecall,
    });
  }

  const meanRecall =
    cases.length === 0
      ? 0
      : cases.reduce((sum, c) => sum + c.recall, 0) / cases.length;

  return { cases, meanRecall };
}