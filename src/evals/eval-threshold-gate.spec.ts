import { describe, expect, it } from 'vitest';
import { expectEvals } from '@mastra/evals/vitest';
import {
  createOfflineEvalStubAgent,
  groundednessExpectEvalsData,
  OFFLINE_EVAL_THRESHOLDS,
  runOfflineEvalThresholdGate,
} from './eval-threshold-gate.harness';
import {
  createRagCitationCorrectnessScorer,
  createRagGroundednessScorer,
} from './rag-groundedness.scorers';

describe('Phase 4 offline eval threshold gate', () => {
  it('runOfflineEvalThresholdGate passes all pinned metrics on fixtures', async () => {
    const result = await runOfflineEvalThresholdGate();
    expect(result.verdict).toBe('passed');
    for (const check of result.checks) {
      expect(
        check.passed,
        `${check.id} score ${check.score} below ${check.threshold}`,
      ).toBe(true);
    }
  });

  it('expectEvals enforces RAG groundedness + citation scorer thresholds without live Gemini', async () => {
    const data = groundednessExpectEvalsData();
    const outputs = Object.fromEntries(
      data.map(row => [row.input, row.groundTruth.sampleAgentOutput]),
    );
    const target = createOfflineEvalStubAgent(outputs);
    const groundednessScorer = createRagGroundednessScorer();
    const citationScorer = createRagCitationCorrectnessScorer();

    const result = await expectEvals({
      target,
      data,
      scorers: [
        {
          scorer: groundednessScorer,
          threshold: OFFLINE_EVAL_THRESHOLDS.ragGroundednessMean,
        },
        {
          scorer: citationScorer,
          threshold: OFFLINE_EVAL_THRESHOLDS.ragCitationMean,
        },
      ],
    }).toPass(1);

    expect(result.verdict).toMatch(/passed|scored/);
  });

});