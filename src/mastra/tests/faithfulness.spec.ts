import { expect, it } from 'vitest';
import { assertSourceCoverage, factualClaims } from '../scorers/claim-selection';
import { passedJudges } from '../eval.config';
import { reviewClaims, verificationContext } from '../scorers/faithfulness.scorer';

// Input and reporting rules only: no agent or judge calls.
it('keeps both measurements and source claims, even if unsupported', () => {
  const text =
    'It is −2°C, so ice is possible. Wear cleats. Great news for penguins! Trafikverket reported ice.';
  expect(
    factualClaims(text, [
      { kind: 'fact', text: 'It is −2°C,' },
      { kind: 'inference', text: 'so ice is possible.' },
      { kind: 'advice', text: 'Wear cleats.' },
      { kind: 'style', text: 'Great news for penguins!' },
      { kind: 'fact', text: 'Trafikverket reported ice.' },
    ]),
  ).toEqual(['It is −2°C,', 'Trafikverket reported ice.']);
});

it('rejects dropped or rewritten statements, including changes in negation', () => {
  const text = 'SMHI did not report ice. Be careful.';
  expect(() => factualClaims(text, [{ kind: 'advice', text: 'Be careful.' }])).toThrow();
  expect(() =>
    factualClaims(text, [{ kind: 'fact', text: 'SMHI reported ice. Be careful.' }]),
  ).toThrow();
  expect(() => factualClaims(text, [{ kind: 'style', text }])).toThrow();
});

it('does not mistake advice or a Swedish proverb for weather evidence', () => {
  const proverb = 'Det finns inget dåligt väder, bara dåliga kläder.';
  expect(factualClaims(proverb, [{ kind: 'style', text: proverb }])).toEqual([]);
});

it('rejects mislabelled risk conclusions but keeps claims about a reported risk', () => {
  const conclusion = 'There is no risk of ice formation.';
  const attribution = 'Trafikverket reported a high risk of black ice.';
  expect(() => factualClaims(conclusion, [{ kind: 'fact', text: conclusion }])).toThrow(/risk/i);
  expect(factualClaims(attribution, [{ kind: 'fact', text: attribution }])).toEqual([attribution]);
  const other = '1177 reports a high risk of falls.';
  expect(factualClaims(other, [{ kind: 'fact', text: other }])).toEqual([other]);
});

it('does not silently lose a named weather source during Mastra extraction', () => {
  const facts = ['SMHI reported rain.', 'Trafikverket reported ice.'];
  expect(() => assertSourceCoverage(facts, ['SMHI reported rain.', 'Ice formed.'])).toThrow(
    /Trafikverket/,
  );
  expect(() =>
    assertSourceCoverage(facts, ['SMHI recorded rain.', 'Trafikverket reported ice.']),
  ).not.toThrow();
});

it('derives daily totals for the verifier solely from the history, not forecast or answer', () => {
  const observations = Array.from({ length: 24 }, (_, i) => ({
    time: new Date(Date.UTC(2026, 11, 1, i)).toISOString(),
    airTemp: i ? 4.6 : 3.9,
    precipitation: [0.2, 0.3, 0.1][i] ?? 0,
  }));
  const context = verificationContext([
    { toolName: 'fetchWeatherHistory', result: { observations, attribution: 'SMHI' } },
    { toolName: 'fetchWeatherForecast', result: { hours: [{ airTemp: 0.6 }] } },
  ]);
  expect(JSON.parse(context[2])).toMatchObject({
    tempRange24h: { min: 3.9, max: 4.6 },
    precipitation24h: 0.6,
  });
});

it('pairs every graded claim with its own verdict and reason, in order', () => {
  const claims = ['It rained.', 'SMHI reported ice.', 'Visibility was poor.'];
  const grades = [
    { verdict: 'yes', reason: 'Observed rain' },
    { verdict: 'no', reason: 'Contradicted' },
    { verdict: 'unsure', reason: 'No visibility readings' },
  ];
  expect(reviewClaims(0.33, claims, grades)).toEqual({
    score: 1 / 3,
    mastraScore: 0.33,
    details: grades.map((grade, i) => ({ claim: claims[i], ...grade })),
  });
});

it('never rounds a sub-threshold ratio into a passing grade', () => {
  const claims = Array.from({ length: 29 }, (_, i) => `Claim ${i}`);
  const grades = claims.map((_, i) => ({ verdict: i < 26 ? 'yes' : 'unsure', reason: 'evidence' }));
  expect(passedJudges(1, reviewClaims(0.9, claims, grades).score)).toBe(false);
});

it('rejects missing or incomplete judgments', () => {
  expect(() => reviewClaims(undefined, [], [])).toThrow();
  expect(() =>
    reviewClaims(0.08, Array(12).fill('claim'), [{ verdict: 'yes', reason: 'verified' }]),
  ).toThrow(/12 claims/);
});

it('rejects invalid verdicts and scores, but preserves a genuine zero', () => {
  expect(() => reviewClaims(1, ['claim'], [{ verdict: 'unknown', reason: 'bad' }])).toThrow();
  expect(() => reviewClaims(1, ['claim'], [{ verdict: 'yes', reason: ' ' }])).toThrow();
  expect(() => reviewClaims(NaN, ['claim'], [{ verdict: 'yes', reason: 'ok' }])).toThrow();
  expect(reviewClaims(0, ['claim'], [{ verdict: 'no', reason: 'contradicted' }]).score).toBe(0);
});
