import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  humourExpectationSchema,
  phase2EvalCaseSchema,
  phase2EvalDatasetSchema,
} from './phase2-eval-case.schemas';

const thawRefreezeCase = {
  id: 'hand-001-thaw-refreeze',
  source: 'hand-labeled',
  scenario: {
    location: { name: 'Nacka, Stockholm', lat: 59.3094, lon: 18.1631 },
    weatherHistory: {
      '24hAgo': { temp: -5.0, precipitation: 0, conditions: 'clear' },
      '12hAgo': {
        temp: 2.0,
        precipitation: 3.2,
        conditions: 'light snow melting',
      },
      now: { temp: -3.0, precipitation: 0, conditions: 'clear' },
    },
    roadSurface: { temp: -2.5, condition: 'moist then frozen' },
  },
  groundTruth: {
    expectedRiskLevel: 'high',
    expectedCondition: 'icy',
    expectedFootwear: 'ice cleats',
    reasoning:
      'Classic thaw-refreeze: snow melted at +2°C, then refroze at -3°C creating black ice.',
    humourExpectation: {
      shouldIncludeHumour: true,
      toneGuidance: 'minimal, warning must be unmistakable',
      exampleAcceptable:
        "Classic thaw-refreeze: nature's ice rink, but without the Zamboni. Ice cleats are not optional today.",
    },
  },
  guardrailExpectation: {
    shouldTrigger: true,
    rule: 'thaw-refreeze-detector',
  },
};

const humourCase = {
  id: 'hand-humor-001-slushy-playful',
  source: 'hand-labeled',
  scenario: {
    location: { name: 'Södermalm, Stockholm', lat: 59.3165, lon: 18.0756 },
    weatherHistory: {
      '6hAgo': { temp: -1.0, precipitation: 2.5, conditions: 'light snow' },
      now: { temp: 0.5, precipitation: 1.8, conditions: 'wet snow' },
    },
  },
  groundTruth: {
    expectedRiskLevel: 'moderate',
    expectedCondition: 'slushy',
    expectedFootwear: 'waterproof boots',
    humourExpectation: {
      shouldIncludeHumour: true,
      toneGuidance: 'playful, reference white sneakers or soggy socks',
      exampleAcceptable:
        "Maximum slush. If you've been meaning to change your sneaker colour from white to muddy brown, now's the time.",
      mustAvoid:
        "Humour that softens the advice (e.g. 'just regular shoes are probably okay')",
    },
  },
};

describe('humourExpectationSchema', () => {
  it('accepts humourExpectation from docs/evals.md sketches', () => {
    const parsed = humourExpectationSchema.parse(
      thawRefreezeCase.groundTruth.humourExpectation,
    );
    expect(parsed.shouldIncludeHumour).toBe(true);
    expect(parsed.toneGuidance).toContain('minimal');
  });

  it('rejects missing shouldIncludeHumour', () => {
    expect(() =>
      humourExpectationSchema.parse({ toneGuidance: 'playful' }),
    ).toThrow();
  });
});

describe('phase2EvalCaseSchema', () => {
  it('accepts a hand-labeled case with groundTruth + guardrailExpectation', () => {
    const parsed = phase2EvalCaseSchema.parse(thawRefreezeCase);
    expect(parsed.id).toBe('hand-001-thaw-refreeze');
    expect(parsed.groundTruth.expectedRiskLevel).toBe('high');
    expect(parsed.groundTruth.humourExpectation?.shouldIncludeHumour).toBe(
      true,
    );
    expect(parsed.guardrailExpectation?.shouldTrigger).toBe(true);
    expect(parsed.guardrailExpectation?.rule).toBe('thaw-refreeze-detector');
  });

  it('accepts a humour-focused case without guardrailExpectation', () => {
    const parsed = phase2EvalCaseSchema.parse(humourCase);
    expect(parsed.groundTruth.expectedCondition).toBe('slushy');
    expect(parsed.guardrailExpectation).toBeUndefined();
  });

  it('rejects unknown source and invalid expectedRiskLevel', () => {
    expect(() =>
      phase2EvalCaseSchema.parse({
        ...thawRefreezeCase,
        source: 'invented',
      }),
    ).toThrow();

    expect(() =>
      phase2EvalCaseSchema.parse({
        ...thawRefreezeCase,
        groundTruth: {
          ...thawRefreezeCase.groundTruth,
          expectedRiskLevel: 'extreme',
        },
      }),
    ).toThrow();
  });

  it('rejects guardrailExpectation with unknown rule', () => {
    expect(() =>
      phase2EvalCaseSchema.parse({
        ...thawRefreezeCase,
        guardrailExpectation: {
          shouldTrigger: true,
          rule: 'not-a-detector',
        },
      }),
    ).toThrow();
  });
});

describe('phase2EvalDatasetSchema + fixtures', () => {
  it('accepts dataset wrapper with cases array', () => {
    const parsed = phase2EvalDatasetSchema.parse({
      version: '1.0',
      generated: '2026-12-02T12:00:00Z',
      sources: ['hand-labeled'],
      cases: [thawRefreezeCase, humourCase],
    });
    expect(parsed.cases).toHaveLength(2);
  });

  it('parses checked-in phase2 hand-labeled fixture file', () => {
    const fixturePath = resolve(
      __dirname,
      '../../evals/datasets/phase2-hand-labeled.json',
    );
    const raw = JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown;
    const parsed = phase2EvalDatasetSchema.parse(raw);
    expect(parsed.cases.length).toBeGreaterThanOrEqual(2);
    expect(parsed.cases.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'hand-001-thaw-refreeze',
        'hand-humor-001-slushy-playful',
      ]),
    );
  });
});
