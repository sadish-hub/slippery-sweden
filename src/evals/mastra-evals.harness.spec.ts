import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Agent } from '@mastra/core/agent';
import {
  runMastraKeywordEvals,
  createStubEvalAgent,
} from './mastra-evals.harness';

describe('Mastra evals harness', () => {
  let agent: Agent;

  beforeEach(() => {
    agent = createStubEvalAgent();
  });

  it('runs keyword-coverage scorer via @mastra/evals without a live LLM', async () => {
    agent.generate = vi.fn().mockResolvedValue({
      text: 'Stockholm is the capital of Sweden near 59.33, 18.07.',
    });

    const result = await runMastraKeywordEvals({
      target: agent,
      data: [
        {
          input: 'Find coordinates for Stockholm',
          groundTruth: 'Stockholm capital Sweden',
        },
      ],
      keywordThreshold: 0.5,
    });

    expect(result.verdict).toBe('passed');
    expect(result.scores['keyword-coverage-scorer']).toBeGreaterThanOrEqual(0.5);
    expect(result.summary.totalItems).toBe(1);
    expect(result.thresholdResults[0]?.passed).toBe(true);
    expect(agent.generate).toHaveBeenCalledTimes(1);
  });

  it('fails when keyword coverage is below threshold', async () => {
    agent.generate = vi.fn().mockResolvedValue({
      text: 'I do not know that place.',
    });

    const result = await runMastraKeywordEvals({
      target: agent,
      data: [
        {
          input: 'Find coordinates for Kiruna',
          groundTruth: 'Kiruna Lapland Arctic Sweden',
        },
      ],
      keywordThreshold: 0.8,
    });

    expect(result.verdict).toBe('failed');
    expect(result.scores['keyword-coverage-scorer']).toBeLessThan(0.8);
    expect(result.thresholdResults[0]?.passed).toBe(false);
  });

  it('scores multiple cases and reports aggregate totals', async () => {
    agent.generate = vi
      .fn()
      .mockResolvedValueOnce({ text: 'Göteborg is a major city in Sweden.' })
      .mockResolvedValueOnce({ text: 'Malmö sits in southern Sweden.' });

    const result = await runMastraKeywordEvals({
      target: agent,
      data: [
        { input: 'Where is Göteborg?', groundTruth: 'Göteborg Sweden' },
        { input: 'Where is Malmö?', groundTruth: 'Malmö Sweden' },
      ],
      keywordThreshold: 0.5,
    });

    expect(result.summary.totalItems).toBe(2);
    expect(result.verdict).toBe('passed');
    expect(agent.generate).toHaveBeenCalledTimes(2);
  });
});
