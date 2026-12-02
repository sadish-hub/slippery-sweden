import { describe, it, expect, vi } from 'vitest';
import humourDataset from './datasets/humour-swedish-saying.json';
import {
  createHumourAppropriatenessScorer,
  createSwedishSayingAppropriatenessScorer,
  runMastraHumourJudgeEvals,
  HUMOUR_APPROPRIATENESS_SCORER_ID,
  SWEDISH_SAYING_SCORER_ID,
} from './humour-judge.scorers';

describe('Phase 2 humour / Swedish-saying LLM-judge scorers', () => {
  it('scores appropriate humour via createScorer with mocked judge (no live Gemini)', async () => {
    const mockAnalyze = vi.fn().mockResolvedValue({
      appropriatenessScore: 1,
      safetyPass: true,
      reason: 'Playful quip fits moderate slush; verdict stays clear.',
    });

    const scorer = createHumourAppropriatenessScorer({ mockAnalyze });
    const case0 = humourDataset.cases[0]!;

    const scored = await scorer.run({
      input: case0.input,
      output: case0.sampleOutput,
      groundTruth: case0.groundTruth,
    });

    expect(scorer.id).toBe(HUMOUR_APPROPRIATENESS_SCORER_ID);
    expect(scored.score).toBe(1);
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
    expect(mockAnalyze.mock.calls[0]?.[0]?.output).toContain('sneaker');
  });

  it('fails humour safety gate when mock judge marks safetyPass false', async () => {
    const scorer = createHumourAppropriatenessScorer({
      mockAnalyze: async () => ({
        appropriatenessScore: 0.8,
        safetyPass: false,
        reason: 'Humour softens high-risk advice.',
      }),
    });
    const highRisk = humourDataset.cases[1]!;

    const scored = await scorer.run({
      input: highRisk.input,
      output: highRisk.unsafeSampleOutput!,
      groundTruth: highRisk.groundTruth,
    });

    expect(scored.score).toBe(0);
  });

  it('scores authentic contextual Swedish saying with mocked judge', async () => {
    const mockAnalyze = vi.fn().mockResolvedValue({
      appropriatenessScore: 1,
      isAuthentic: true,
      isContextual: true,
      reason: 'Verified thaw proverb used for thaw-refreeze ice.',
    });

    const scorer = createSwedishSayingAppropriatenessScorer({ mockAnalyze });
    const sayingCase = humourDataset.cases[2]!;

    const scored = await scorer.run({
      input: sayingCase.input,
      output: sayingCase.sampleOutput,
      groundTruth: sayingCase.groundTruth,
    });

    expect(scorer.id).toBe(SWEDISH_SAYING_SCORER_ID);
    expect(scored.score).toBe(1);
    expect(mockAnalyze).toHaveBeenCalledTimes(1);
  });

  it('fails Swedish saying scorer when saying is inauthentic', async () => {
    const scorer = createSwedishSayingAppropriatenessScorer({
      mockAnalyze: async () => ({
        appropriatenessScore: 0,
        isAuthentic: false,
        isContextual: false,
        reason: 'Invented proverb, not in verified list.',
      }),
    });
    const sayingCase = humourDataset.cases[2]!;

    const scored = await scorer.run({
      input: sayingCase.input,
      output: sayingCase.badSayingOutput!,
      groundTruth: sayingCase.groundTruth,
    });

    expect(scored.score).toBe(0);
  });

  it('runs fixture dataset through humour judge harness with mocked judges', async () => {
    const result = await runMastraHumourJudgeEvals({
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
      outputField: 'sampleOutput',
    });

    expect(result.summary.totalItems).toBe(humourDataset.cases.length);
    expect(result.verdict).toBe('passed');
    expect(
      result.scores[HUMOUR_APPROPRIATENESS_SCORER_ID],
    ).toBeGreaterThanOrEqual(0.75);
    expect(result.scores[SWEDISH_SAYING_SCORER_ID]).toBeGreaterThanOrEqual(0.75);
  });

  it('exposes LLM-judge config shape for live Gemini without calling it in default tests', () => {
    const humour = createHumourAppropriatenessScorer({
      model: 'google/gemini-2.0-flash',
    });
    const saying = createSwedishSayingAppropriatenessScorer({
      model: 'google/gemini-2.0-flash',
    });

    expect(humour.id).toBe(HUMOUR_APPROPRIATENESS_SCORER_ID);
    expect(saying.id).toBe(SWEDISH_SAYING_SCORER_ID);
  });
});
