import { Agent } from '@mastra/core/agent';
import { createScorer, runEvals } from '@mastra/core/evals';
import type { ScorerRunInputForAgent, ScorerRunOutputForAgent } from '@mastra/core/evals';
import { createKeywordCoverageScorer } from '@mastra/evals/scorers/prebuilt';

/**
 * Thin Mastra evals adapter (org-ready path).
 *
 * Phase 0/1:
 * - Deterministic keyword-coverage scorer from `@mastra/evals`
 * - Parallel geocoding path: `createScorer` range check over `test/phase0-geocoding.json`
 * Offline paths call `scorer.run` with explicit shapes so tests need no API key.
 * (`runEvals` + stubbed `Agent.generate` does not populate scorer I/O today —
 * keyword scores collapse to 1 on empty keywords.)
 *
 * Custom geocoding `EvalsService` remains the primary Phase 0 Nest harness;
 * this module is the org-ready Mastra parallel path (`npm run evals`).
 *
 * Phase 2 — LLM-as-judge foothold (humour / Swedish sayings):
 * See `humour-judge.scorers.ts` + `datasets/humour-swedish-saying.json`
 * Phase 3: `rag-retrieval.scorers.ts` + `datasets/rag-retrieval-hand-labeled.json`
 * Phase 4: `rag-groundedness.scorers.ts` + `datasets/rag-groundedness-hand-labeled.json`
 * and `docs/evaluation-strategy.md` (points at `docs/evals.md`).
 * Prebuilt judges (`createFaithfulnessScorer`, …) remain available beside
 * these custom `createScorer({ judge })` rubrics. Unit tests use `mockAnalyze`
 * (never live Gemini). Phase 4: `eval-threshold-gate.harness.ts` + `expectEvals`
 * from `@mastra/evals/vitest` (see `eval-threshold-gate.spec.ts`, `npm run evals:threshold-gate`).
 */

export interface MastraEvalCase {
  input: string;
  /** Reference text whose keywords should appear in the agent output. */
  groundTruth: string;
}

export interface MastraKeywordEvalOptions {
  target: Agent;
  data: MastraEvalCase[];
  /** Minimum average keyword-coverage score (0–1). Defaults to 0.5. */
  keywordThreshold?: number;
}

export interface MastraKeywordEvalResult {
  verdict: 'passed' | 'failed' | 'scored';
  scores: Record<string, number>;
  summary: { totalItems: number };
  thresholdResults: Array<{
    id: string;
    passed: boolean;
    averageScore: number;
    threshold: number;
  }>;
}

const SCORER_ID = 'keyword-coverage-scorer';
const GEOCODE_SCORER_ID = 'geocode-range-scorer';

export interface Phase0GeocodingCase {
  id: string;
  input: { locationName: string };
  expectedOutput: { latRange: [number, number]; lonRange: [number, number] };
}

export interface Phase0GeocodingDataset {
  cases: Phase0GeocodingCase[];
}

export interface MastraPhase0GeocodingEvalOptions {
  target: Agent;
  dataset: Phase0GeocodingDataset;
  /** Minimum average in-range score (0–1). Defaults to 1 (all cases must pass). */
  rangeThreshold?: number;
}

/** Stub agent for offline / unit tests (override `generate`; no API key). */
export function createStubEvalAgent(): Agent {
  return new Agent({
    id: 'mastra-evals-stub',
    name: 'Mastra Evals Stub',
    instructions: 'Stub target for Mastra eval harness tests.',
    // Placeholder model id — harness tests override `generate` and never call it.
    model: 'openai/gpt-4o-mini',
  });
}

function textMessage(
  id: string,
  role: 'user' | 'assistant',
  text: string,
): ScorerRunInputForAgent['inputMessages'][number] {
  return {
    id,
    role,
    createdAt: new Date(),
    content: {
      format: 2,
      parts: [{ type: 'text', text }],
    },
  } as ScorerRunInputForAgent['inputMessages'][number];
}

function asAgentInput(referenceText: string): ScorerRunInputForAgent {
  return {
    inputMessages: [textMessage('mastra-eval-input', 'user', referenceText)],
    rememberedMessages: [],
    systemMessages: [],
    taggedSystemMessages: {},
  };
}

export function asAgentOutput(text: string): ScorerRunOutputForAgent {
  return [textMessage('mastra-eval-output', 'assistant', text)];
}

export function asAgentScoringData(
  inputText: string,
  outputText: string,
): {
  input: ScorerRunInputForAgent;
  output: ScorerRunOutputForAgent;
} {
  return {
    input: asAgentInput(inputText),
    output: asAgentOutput(outputText),
  };
}

function extractText(generateResult: unknown): string {
  if (typeof generateResult === 'string') {
    return generateResult;
  }
  if (
    generateResult &&
    typeof generateResult === 'object' &&
    'text' in generateResult &&
    typeof (generateResult as { text: unknown }).text === 'string'
  ) {
    return (generateResult as { text: string }).text;
  }
  return '';
}

/**
 * Documented Mastra eval entrypoint for CI/offline: runs
 * `createKeywordCoverageScorer` from `@mastra/evals` via `scorer.run`.
 */
export async function runMastraKeywordEvals(
  options: MastraKeywordEvalOptions,
): Promise<MastraKeywordEvalResult> {
  const threshold = options.keywordThreshold ?? 0.5;
  const scorer = createKeywordCoverageScorer();
  const itemScores: number[] = [];

  for (const item of options.data) {
    const generated = await options.target.generate(item.input);
    const outputText = extractText(generated);
    const scored = await scorer.run({
      input: asAgentInput(item.groundTruth),
      output: asAgentOutput(outputText),
      groundTruth: item.groundTruth,
    });
    itemScores.push(typeof scored.score === 'number' ? scored.score : 0);
  }

  const averageScore =
    itemScores.length === 0
      ? 0
      : itemScores.reduce((sum, score) => sum + score, 0) / itemScores.length;
  const passed = averageScore >= threshold;

  return {
    verdict: passed ? 'passed' : 'failed',
    scores: { [SCORER_ID]: averageScore },
    summary: { totalItems: options.data.length },
    thresholdResults: [
      {
        id: SCORER_ID,
        passed,
        averageScore,
        threshold,
      },
    ],
  };
}

/**
 * Live-agent entrypoint using Mastra `runEvals` (requires a working model /
 * unmocked generate). Prefer `runMastraKeywordEvals` for unit tests.
 */
export async function runMastraKeywordEvalsViaRunEvals(
  options: MastraKeywordEvalOptions,
): Promise<MastraKeywordEvalResult> {
  const threshold = options.keywordThreshold ?? 0.5;
  const scorer = createKeywordCoverageScorer();

  const result = await runEvals({
    target: options.target,
    data: options.data,
    scorers: [{ scorer, threshold }],
  });

  return {
    verdict: result.verdict as MastraKeywordEvalResult['verdict'],
    scores: result.scores as Record<string, number>,
    summary: result.summary,
    thresholdResults: (result.thresholdResults ?? []).map((row) => ({
      id: row.id,
      passed: row.passed,
      averageScore: row.averageScore,
      threshold:
        typeof row.threshold === 'number'
          ? row.threshold
          : threshold,
    })),
  };
}

function parseLatLon(text: string): { lat: number; lon: number } | null {
  const latMatch = text.match(/lat\s*=\s*(-?\d+(?:\.\d+)?)/i);
  const lonMatch = text.match(/lon\s*=\s*(-?\d+(?:\.\d+)?)/i);
  if (!latMatch || !lonMatch) {
    return null;
  }
  return { lat: Number(latMatch[1]), lon: Number(lonMatch[1]) };
}

function createGeocodeRangeScorer(
  expected: Phase0GeocodingCase['expectedOutput'],
) {
  return createScorer({
    id: GEOCODE_SCORER_ID,
    description:
      'Deterministic Phase 0 check: parsed lat/lon fall inside fixture ranges',
  }).generateScore(({ run }) => {
    const output = run.output;
    const text =
      typeof output === 'string'
        ? output
        : output &&
            typeof output === 'object' &&
            'text' in output &&
            typeof (output as { text: unknown }).text === 'string'
          ? (output as { text: string }).text
          : String(output ?? '');
    const coords = parseLatLon(text);
    if (!coords) {
      return 0;
    }
    const inRange =
      coords.lat >= expected.latRange[0] &&
      coords.lat <= expected.latRange[1] &&
      coords.lon >= expected.lonRange[0] &&
      coords.lon <= expected.lonRange[1];
    return inRange ? 1 : 0;
  });
}

/**
 * Parallel Mastra path for Phase 0 geocoding fixtures.
 * Uses `createScorer` (no LLM judge). Keep `EvalsService` for Nest/agent tool path.
 */
export async function runMastraPhase0GeocodingEvals(
  options: MastraPhase0GeocodingEvalOptions,
): Promise<MastraKeywordEvalResult> {
  const threshold = options.rangeThreshold ?? 1;
  const itemScores: number[] = [];

  for (const testCase of options.dataset.cases) {
    const generated = await options.target.generate(
      `Find coordinates for: ${testCase.input.locationName}`,
    );
    const outputText = extractText(generated);
    const scorer = createGeocodeRangeScorer(testCase.expectedOutput);
    const scored = await scorer.run({
      input: testCase.input.locationName,
      output: outputText,
      groundTruth: testCase.expectedOutput,
    });
    itemScores.push(typeof scored.score === 'number' ? scored.score : 0);
  }

  const averageScore =
    itemScores.length === 0
      ? 0
      : itemScores.reduce((sum, score) => sum + score, 0) / itemScores.length;
  const passed = averageScore >= threshold;

  return {
    verdict: passed ? 'passed' : 'failed',
    scores: { [GEOCODE_SCORER_ID]: averageScore },
    summary: { totalItems: options.dataset.cases.length },
    thresholdResults: [
      {
        id: GEOCODE_SCORER_ID,
        passed,
        averageScore,
        threshold,
      },
    ],
  };
}
