import { describe, expect, it, vi } from 'vitest';
import groundednessDataset from './datasets/rag-groundedness-hand-labeled.json';
import {
  createRagCitationCorrectnessScorer,
  createRagGroundednessScorer,
  runRagGroundednessEvals,
  scoreCitationCorrectness,
  scoreRagGroundedness,
  RAG_CITATION_CORRECTNESS_SCORER_ID,
  RAG_GROUNDEDNESS_SCORER_ID,
} from './rag-groundedness.scorers';
import type { RetrieveKnowledgeBaseOutput } from '../common/schemas/rag-retrieval.schemas';

function retrievalFromCase(
  index: number,
): RetrieveKnowledgeBaseOutput {
  const evalCase = groundednessDataset.cases[index]!;
  return {
    status: 'ok',
    query: evalCase.query,
    topK: evalCase.retrievalChunks.length,
    chunks: evalCase.retrievalChunks.map((c, i) => ({
      sourceId: c.sourceId,
      url: c.url,
      title: `fixture-${i}`,
      snippet: c.text,
      score: 0.95,
    })),
  };
}

describe('Phase 4 RAG groundedness + citation scorers', () => {
  it('scores grounded advice when mustInclude phrases trace to retrieved snippets', () => {
    const evalCase = groundednessDataset.cases[0]!;
    const grounded = scoreRagGroundedness({
      advice: evalCase.sampleAgentOutput,
      retrieval: retrievalFromCase(0),
      expectedAdvice: evalCase.expectedAdvice,
    });
    expect(grounded).toBe(1);
  });

  it('scores zero groundedness when advice contradicts retrieved context', () => {
    const evalCase = groundednessDataset.cases[0]!;
    const score = scoreRagGroundedness({
      advice: evalCase.ungroundedSampleOutput!,
      retrieval: retrievalFromCase(0),
      expectedAdvice: evalCase.expectedAdvice,
    });
    expect(score).toBe(0);
  });

  it('scores citation correctness when cited domains match retrieval URLs', () => {
    const evalCase = groundednessDataset.cases[1]!;
    const score = scoreCitationCorrectness({
      advice: evalCase.sampleAgentOutput,
      retrieval: retrievalFromCase(1),
      expectedAdvice: evalCase.expectedAdvice,
    });
    expect(score).toBe(1);
  });

  it('fails citation scoring when required domain is missing from advice', () => {
    const evalCase = groundednessDataset.cases[0]!;
    const score = scoreCitationCorrectness({
      advice: evalCase.uncitedSampleOutput!,
      retrieval: retrievalFromCase(0),
      expectedAdvice: evalCase.expectedAdvice,
    });
    expect(score).toBe(0);
  });

  it('runs fixture dataset through groundedness harness with mocked analyze', async () => {
    const result = await runRagGroundednessEvals({
      dataset: groundednessDataset,
      groundednessAnalyze: async ({ advice, retrieval, expectedAdvice }) => ({
        grounded: scoreRagGroundedness({ advice, retrieval, expectedAdvice }) >= 1,
        reason: 'offline deterministic',
      }),
      citationAnalyze: async ({ advice, retrieval, expectedAdvice }) => ({
        citationsValid:
          scoreCitationCorrectness({ advice, retrieval, expectedAdvice }) >= 1,
        reason: 'offline deterministic',
      }),
    });

    expect(result.cases.every(c => c.passed)).toBe(true);
    expect(result.meanGroundedness).toBe(1);
    expect(result.meanCitationCorrectness).toBe(1);
  });

  it('exposes Mastra createScorer entries with mocked analyze (no live Gemini)', async () => {
    const groundedScorer = createRagGroundednessScorer({
      mockAnalyze: async () => ({
        grounded: true,
        reason: 'mock',
      }),
    });
    const citationScorer = createRagCitationCorrectnessScorer({
      mockAnalyze: async () => ({
        citationsValid: true,
        reason: 'mock',
      }),
    });

    expect(groundedScorer.id).toBe(RAG_GROUNDEDNESS_SCORER_ID);
    expect(citationScorer.id).toBe(RAG_CITATION_CORRECTNESS_SCORER_ID);

    const evalCase = groundednessDataset.cases[0]!;
    const retrieval = retrievalFromCase(0);
    const groundedScored = await groundedScorer.run({
      input: evalCase.query,
      output: evalCase.sampleAgentOutput,
      groundTruth: { ...evalCase, retrieval },
    });
    const citationScored = await citationScorer.run({
      input: evalCase.query,
      output: evalCase.sampleAgentOutput,
      groundTruth: { ...evalCase, retrieval },
    });

    expect(groundedScored.score).toBe(1);
    expect(citationScored.score).toBe(1);
  });

  it('uses deterministic path when mockAnalyze is not provided in unit helper', () => {
    const evalCase = groundednessDataset.cases[2]!;
    const retrieval = retrievalFromCase(2);
    const grounded = scoreRagGroundedness({
      advice: evalCase.sampleAgentOutput,
      retrieval,
      expectedAdvice: evalCase.expectedAdvice,
    });
    const ungrounded = scoreRagGroundedness({
      advice: evalCase.ungroundedSampleOutput!,
      retrieval,
      expectedAdvice: evalCase.expectedAdvice,
    });
    expect(grounded).toBe(1);
    expect(ungrounded).toBe(0);
  });

  it('records analyze calls when inject mockAnalyze for live-judge shape tests', async () => {
    const mockAnalyze = vi.fn().mockResolvedValue({
      grounded: true,
      reason: 'ok',
    });
    const scorer = createRagGroundednessScorer({ mockAnalyze });
    await scorer.run({
      input: 'q',
      output: 'advice',
      groundTruth: { query: 'q' },
    });
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });
});