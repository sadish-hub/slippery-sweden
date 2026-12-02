import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Agent } from '@mastra/core/agent';
import phase0Dataset from '../../test/phase0-geocoding.json';
import {
  runMastraKeywordEvals,
  runMastraPhase0GeocodingEvals,
  createStubEvalAgent,
} from './mastra-evals.harness';

/** Fixture centers used when stubbing agent geocode answers (no live Nominatim/Gemini). */
const FIXTURE_COORDS: Record<string, { lat: number; lon: number }> = {
  Stockholm: { lat: 59.3293, lon: 18.0686 },
  'Nacka, Stockholm': { lat: 59.3104, lon: 18.1636 },
  Göteborg: { lat: 57.7089, lon: 11.9746 },
  Malmö: { lat: 55.605, lon: 13.0038 },
  Kiruna: { lat: 67.8558, lon: 20.2253 },
};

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

  it('runs Phase 0 geocoding fixtures with Mastra createScorer (mocked, no Gemini)', async () => {
    agent.generate = vi.fn().mockImplementation(async (prompt: string) => {
      const match = Object.entries(FIXTURE_COORDS).find(([name]) =>
        prompt.includes(name),
      );
      if (!match) {
        return { text: 'No coordinates found' };
      }
      const [name, coords] = match;
      return {
        text: `${name}: lat=${coords.lat}, lon=${coords.lon}`,
      };
    });

    const result = await runMastraPhase0GeocodingEvals({
      target: agent,
      dataset: phase0Dataset,
    });

    expect(result.summary.totalItems).toBe(phase0Dataset.cases.length);
    expect(result.verdict).toBe('passed');
    expect(result.scores['geocode-range-scorer']).toBe(1);
    expect(result.thresholdResults[0]?.passed).toBe(true);
    expect(agent.generate).toHaveBeenCalledTimes(phase0Dataset.cases.length);
  });

  it('fails Phase 0 geocoding Mastra path when coords fall outside ranges', async () => {
    agent.generate = vi.fn().mockResolvedValue({
      text: 'Somewhere: lat=0, lon=0',
    });

    const result = await runMastraPhase0GeocodingEvals({
      target: agent,
      dataset: phase0Dataset,
    });

    expect(result.verdict).toBe('failed');
    expect(result.scores['geocode-range-scorer']).toBe(0);
  });
});
