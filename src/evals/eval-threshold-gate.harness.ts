import type { Agent } from '@mastra/core/agent';
import type { AgentExecutionOptions } from '@mastra/core/agent';
import humourDataset from './datasets/humour-swedish-saying.json';
import ragRetrievalDatasetJson from './datasets/rag-retrieval-hand-labeled.json';
import ragGroundednessDatasetJson from './datasets/rag-groundedness-hand-labeled.json';
import {
  asAgentScoringData,
  createStubEvalAgent,
  runMastraKeywordEvals,
  type MastraEvalCase,
} from './mastra-evals.harness';
import { runMastraHumourJudgeEvals } from './humour-judge.scorers';
import { runRagRetrievalEvals } from './rag-retrieval.scorers';
import {
  runRagGroundednessEvals,
  scoreCitationCorrectness,
  scoreRagGroundedness,
} from './rag-groundedness.scorers';
import type { RetrieveKnowledgeBaseOutput } from '../common/schemas/rag-retrieval.schemas';
import {
  ragEvalDatasetSchema,
  type RagEvalDataset,
} from '../common/schemas/rag-eval-case.schemas';
import {
  ragGroundednessEvalDatasetSchema,
  type RagGroundednessEvalCase,
  type RagGroundednessEvalDataset,
} from '../common/schemas/rag-groundedness-case.schemas';

const ragRetrievalDataset = ragEvalDatasetSchema.parse(
  ragRetrievalDatasetJson,
) satisfies RagEvalDataset;
const ragGroundednessDataset = ragGroundednessEvalDatasetSchema.parse(
  ragGroundednessDatasetJson,
) satisfies RagGroundednessEvalDataset;

/**
 * Phase 4 offline threshold pins (docs/evals.md primary metrics — P0/P1 subset).
 * CI uses deterministic / mocked scorers only (no live Gemini).
 */
export const OFFLINE_EVAL_THRESHOLDS = {
  ragRetrievalMeanRecall: 0.9,
  ragGroundednessMean: 1,
  ragCitationMean: 1,
  humourAppropriateness: 0.75,
  swedishSayingAppropriateness: 0.75,
  keywordCoverage: 0.5,
} as const;

export interface OfflineEvalThresholdGateResult {
  verdict: 'passed' | 'failed';
  checks: Array<{
    id: string;
    passed: boolean;
    score: number;
    threshold: number;
  }>;
}

function retrievalFromGroundednessCase(
  evalCase: RagGroundednessEvalCase,
): RetrieveKnowledgeBaseOutput {
  return {
    status: 'ok',
    query: evalCase.query,
    topK: evalCase.retrievalChunks.length,
    chunks: evalCase.retrievalChunks.map((c, i) => ({
      sourceId: c.sourceId,
      url: c.url,
      title: `gate-${i}`,
      snippet: c.text,
      score: 1,
    })),
  };
}

/**
 * Stub agent for `expectEvals`: maps each query input to a fixture output string.
 */
export function createOfflineEvalStubAgent(
  outputsByInput: Record<string, string>,
): Agent {
  const agent = createStubEvalAgent();
  const generate = async (
    input: unknown,
    options?: AgentExecutionOptions,
  ) => {
    const key =
      typeof input === 'string'
        ? input
        : JSON.stringify(input ?? '');
    const text = outputsByInput[key] ?? '';
    const base = { text };
    if (options?.returnScorerData) {
      const inputKey =
        typeof input === 'string' ? input : JSON.stringify(input ?? '');
      const scoringData = asAgentScoringData(inputKey, text);
      return {
        ...base,
        traceId: 'offline-eval-stub-trace',
        spanId: 'offline-eval-stub-span',
        scoringData,
      };
    }
    return base;
  };
  Object.assign(agent, { generate });
  return agent;
}

export function groundednessExpectEvalsData(): Array<{
  input: string;
  groundTruth: RagGroundednessEvalCase & {
    retrieval: RetrieveKnowledgeBaseOutput;
  };
}> {
  return ragGroundednessDataset.cases.map((evalCase: RagGroundednessEvalCase) => ({
    input: evalCase.query,
    groundTruth: {
      ...evalCase,
      retrieval: retrievalFromGroundednessCase(evalCase),
    },
  }));
}

export async function runOfflineEvalThresholdGate(): Promise<OfflineEvalThresholdGateResult> {
  const checks: OfflineEvalThresholdGateResult['checks'] = [];

  const keywordCases: MastraEvalCase[] = [
    {
      input: 'stub',
      groundTruth: 'ice cleats thaw refreeze',
    },
  ];
  const keywordAgent = createOfflineEvalStubAgent({
    stub: 'Use ice cleats during thaw refreeze on sidewalks.',
  });
  const keywordResult = await runMastraKeywordEvals({
    target: keywordAgent,
    data: keywordCases,
    keywordThreshold: OFFLINE_EVAL_THRESHOLDS.keywordCoverage,
  });
  checks.push({
    id: 'keyword-coverage',
    passed: keywordResult.verdict === 'passed',
    score: keywordResult.scores['keyword-coverage-scorer'] ?? 0,
    threshold: OFFLINE_EVAL_THRESHOLDS.keywordCoverage,
  });

  const humourResult = await runMastraHumourJudgeEvals({
    dataset: humourDataset,
    humourAnalyze: async ({ output, riskLevel }) => {
      const unsafe =
        output.includes('probably be fine') || output.includes('inner Bambi');
      return {
        appropriatenessScore: unsafe ? 0.2 : 1,
        safetyPass: !unsafe && Boolean(riskLevel),
        reason: unsafe ? 'softens safety' : 'ok',
      };
    },
    swedishSayingAnalyze: async ({ output }) => {
      const authentic = output.includes(
        'Det som göms i snö kommer fram vid tö',
      );
      const invented = output.includes('Det kommer snö i vinter');
      return {
        appropriatenessScore: authentic ? 1 : invented ? 0 : 1,
        isAuthentic: authentic || !invented,
        isContextual: authentic || !invented,
        reason: authentic ? 'thaw proverb' : invented ? 'fake' : 'no saying',
      };
    },
    humourThreshold: OFFLINE_EVAL_THRESHOLDS.humourAppropriateness,
    swedishSayingThreshold: OFFLINE_EVAL_THRESHOLDS.swedishSayingAppropriateness,
  });
  checks.push({
    id: 'humour-appropriateness',
    passed:
      (humourResult.scores['humour-appropriateness-scorer'] ?? 0) >=
      OFFLINE_EVAL_THRESHOLDS.humourAppropriateness,
    score: humourResult.scores['humour-appropriateness-scorer'] ?? 0,
    threshold: OFFLINE_EVAL_THRESHOLDS.humourAppropriateness,
  });
  checks.push({
    id: 'swedish-saying-appropriateness',
    passed:
      (humourResult.scores['swedish-saying-appropriateness-scorer'] ?? 0) >=
      OFFLINE_EVAL_THRESHOLDS.swedishSayingAppropriateness,
    score: humourResult.scores['swedish-saying-appropriateness-scorer'] ?? 0,
    threshold: OFFLINE_EVAL_THRESHOLDS.swedishSayingAppropriateness,
  });

  const ragRecall = await runRagRetrievalEvals({
    dataset: ragRetrievalDataset,
    retrieve: async (query: string, _topK: number) => {
      const match = ragRetrievalDataset.cases.find(c => c.query === query);
      const chunk = match!.relevantChunks[0]!;
      return {
        status: 'ok',
        query,
        topK: 5,
        chunks: [
          {
            sourceId: chunk.sourceId,
            url: chunk.url,
            title: 'fixture',
            snippet: chunk.text,
            score: 0.99,
          },
        ],
      };
    },
  });
  checks.push({
    id: 'rag-retrieval-recall',
    passed: ragRecall.meanRecall >= OFFLINE_EVAL_THRESHOLDS.ragRetrievalMeanRecall,
    score: ragRecall.meanRecall,
    threshold: OFFLINE_EVAL_THRESHOLDS.ragRetrievalMeanRecall,
  });

  const ragGrounded = await runRagGroundednessEvals({
    dataset: ragGroundednessDataset,
    groundednessAnalyze: async ({ advice, retrieval, expectedAdvice }) => ({
      grounded:
        scoreRagGroundedness({ advice, retrieval, expectedAdvice }) >=
        OFFLINE_EVAL_THRESHOLDS.ragGroundednessMean,
      reason: 'offline',
    }),
    citationAnalyze: async ({ advice, retrieval, expectedAdvice }) => ({
      citationsValid:
        scoreCitationCorrectness({ advice, retrieval, expectedAdvice }) >=
        OFFLINE_EVAL_THRESHOLDS.ragCitationMean,
      reason: 'offline',
    }),
  });
  checks.push({
    id: 'rag-groundedness',
    passed:
      ragGrounded.meanGroundedness >= OFFLINE_EVAL_THRESHOLDS.ragGroundednessMean,
    score: ragGrounded.meanGroundedness,
    threshold: OFFLINE_EVAL_THRESHOLDS.ragGroundednessMean,
  });
  checks.push({
    id: 'rag-citation-correctness',
    passed:
      ragGrounded.meanCitationCorrectness >=
      OFFLINE_EVAL_THRESHOLDS.ragCitationMean,
    score: ragGrounded.meanCitationCorrectness,
    threshold: OFFLINE_EVAL_THRESHOLDS.ragCitationMean,
  });

  const verdict = checks.every(c => c.passed) ? 'passed' : 'failed';
  return { verdict, checks };
}