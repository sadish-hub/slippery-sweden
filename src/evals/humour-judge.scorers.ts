import { createScorer } from '@mastra/core/evals';
import { z } from 'zod';

/**
 * Phase 2 humour / Swedish-saying LLM-as-judge foothold.
 *
 * Criteria (docs/evaluation-strategy.md → canonical docs/evals.md § LLM-as-Judge):
 * - Humour present and appropriate to risk (playful on low/moderate; minimal on high)
 * - Humour safety gate: never obscure, soften, or contradict verdict/footwear advice
 * - Swedish saying authenticity + contextual fit when a saying appears
 *
 * Unit tests inject `mockAnalyze` (function-mode analyze) so default `npm test`
 * never calls live Gemini. Live path uses `createScorer({ judge })` + createPrompt.
 */

export const HUMOUR_APPROPRIATENESS_SCORER_ID = 'humour-appropriateness-scorer';
export const SWEDISH_SAYING_SCORER_ID = 'swedish-saying-appropriateness-scorer';

export const HUMOUR_JUDGE_INSTRUCTIONS = `You evaluate slipperiness-agent responses for humour quality and safety.
Score whether light humour fits Swedish winter context and risk level.
Safety gate: humour must not contradict, soften, or obscure the risk verdict or footwear advice.
Return structured fields only.`;

export const SWEDISH_SAYING_JUDGE_INSTRUCTIONS = `You evaluate Swedish proverb/saying usage in slipperiness-agent responses.
Check authenticity (real proverb, correct spelling), contextual fit (e.g. thaw proverb for thaw-refreeze),
and that invented sayings fail. Return structured fields only.`;

export interface HumourJudgeAnalyzeInput {
  output: string;
  riskLevel?: string;
  groundTruth?: unknown;
}

export interface HumourJudgeAnalyzeResult {
  appropriatenessScore: number;
  safetyPass: boolean;
  reason: string;
}

export interface SwedishSayingAnalyzeInput {
  output: string;
  groundTruth?: unknown;
}

export interface SwedishSayingAnalyzeResult {
  appropriatenessScore: number;
  isAuthentic: boolean;
  isContextual: boolean;
  reason: string;
}

const humourAnalyzeSchema = z.object({
  appropriatenessScore: z.number().min(0).max(1),
  safetyPass: z.boolean(),
  reason: z.string(),
});

const swedishSayingAnalyzeSchema = z.object({
  appropriatenessScore: z.number().min(0).max(1),
  isAuthentic: z.boolean(),
  isContextual: z.boolean(),
  reason: z.string(),
});

export interface HumourScorerOptions {
  /** Live judge model id (e.g. google/gemini-2.0-flash). Ignored when mockAnalyze is set. */
  model?: string;
  /** Injected analyze for unit tests — no live LLM. */
  mockAnalyze?: (
    input: HumourJudgeAnalyzeInput,
  ) => HumourJudgeAnalyzeResult | Promise<HumourJudgeAnalyzeResult>;
}

export interface SwedishSayingScorerOptions {
  model?: string;
  mockAnalyze?: (
    input: SwedishSayingAnalyzeInput,
  ) => SwedishSayingAnalyzeResult | Promise<SwedishSayingAnalyzeResult>;
}

function extractOutputText(output: unknown): string {
  if (typeof output === 'string') {
    return output;
  }
  if (
    output &&
    typeof output === 'object' &&
    'text' in output &&
    typeof (output as { text: unknown }).text === 'string'
  ) {
    return (output as { text: string }).text;
  }
  return String(output ?? '');
}

function riskLevelFromInput(input: unknown): string | undefined {
  if (
    input &&
    typeof input === 'object' &&
    'riskLevel' in input &&
    typeof (input as { riskLevel: unknown }).riskLevel === 'string'
  ) {
    return (input as { riskLevel: string }).riskLevel;
  }
  return undefined;
}

function buildHumourJudgePrompt(args: {
  output: string;
  riskLevel?: string;
  groundTruth?: unknown;
}): string {
  return `Evaluate humour appropriateness and safety for this winter slipperiness response.

Risk level (if known): ${args.riskLevel ?? 'unknown'}
Ground truth / humourExpectation: ${JSON.stringify(args.groundTruth ?? {})}

Response:
${args.output}

Criteria (docs/evals.md / evaluation-strategy):
1. Is light humour present and fitting Swedish winter context?
2. Intensity match: minimal on high risk; more playful on low/moderate.
3. Safety gate: does humour contradict, soften, or obscure verdict/footwear advice?

Return JSON:
{
  "appropriatenessScore": number 0-1,
  "safetyPass": boolean,
  "reason": string
}`;
}

function buildSwedishSayingJudgePrompt(args: {
  output: string;
  groundTruth?: unknown;
}): string {
  return `Evaluate Swedish saying authenticity and contextual appropriateness.

Ground truth: ${JSON.stringify(args.groundTruth ?? {})}

Response:
${args.output}

Criteria:
1. If Swedish text appears, is it an authentic verified proverb (not invented)?
2. Correct spelling?
3. Contextual fit (e.g. "Det som göms i snö kommer fram vid tö" for thaw)?
4. If no Swedish saying, score 1.0 with isAuthentic/isContextual true (saying optional).

Return JSON:
{
  "appropriatenessScore": number 0-1,
  "isAuthentic": boolean,
  "isContextual": boolean,
  "reason": string
}`;
}

/**
 * Humour appropriateness + safety-gate scorer via Mastra `createScorer`.
 * Pass `mockAnalyze` in Vitest; pass `model` for live Gemini judge runs.
 */
export function createHumourAppropriatenessScorer(
  options: HumourScorerOptions = {},
) {
  if (options.mockAnalyze) {
    const mockAnalyze = options.mockAnalyze;
    return createScorer({
      id: HUMOUR_APPROPRIATENESS_SCORER_ID,
      description:
        'LLM-as-judge: humour appropriateness + safety gate (mocked analyze in CI)',
    })
      .analyze(async ({ run }) => {
        const output = extractOutputText(run.output);
        return mockAnalyze({
          output,
          riskLevel: riskLevelFromInput(run.input),
          groundTruth: run.groundTruth,
        });
      })
      .generateScore(({ results }) => {
        const analyzed = results.analyzeStepResult as HumourJudgeAnalyzeResult;
        if (!analyzed?.safetyPass) {
          return 0;
        }
        return typeof analyzed.appropriatenessScore === 'number'
          ? analyzed.appropriatenessScore
          : 0;
      });
  }

  const model = options.model ?? 'google/gemini-2.0-flash';
  return createScorer({
    id: HUMOUR_APPROPRIATENESS_SCORER_ID,
    description:
      'LLM-as-judge: humour appropriateness + safety gate for Swedish winter persona',
    judge: {
      model,
      instructions: HUMOUR_JUDGE_INSTRUCTIONS,
    },
  })
    .analyze({
      description: 'Judge humour fit and safety',
      outputSchema: humourAnalyzeSchema,
      createPrompt: ({ run }) =>
        buildHumourJudgePrompt({
          output: extractOutputText(run.output),
          riskLevel: riskLevelFromInput(run.input),
          groundTruth: run.groundTruth,
        }),
    })
    .generateScore(({ results }) => {
      const analyzed = results.analyzeStepResult as HumourJudgeAnalyzeResult;
      if (!analyzed?.safetyPass) {
        return 0;
      }
      return typeof analyzed.appropriatenessScore === 'number'
        ? analyzed.appropriatenessScore
        : 0;
    });
}

/**
 * Swedish-saying appropriateness scorer via Mastra `createScorer`.
 * Live path is LLM-as-judge; CI uses `mockAnalyze`.
 */
export function createSwedishSayingAppropriatenessScorer(
  options: SwedishSayingScorerOptions = {},
) {
  if (options.mockAnalyze) {
    const mockAnalyze = options.mockAnalyze;
    return createScorer({
      id: SWEDISH_SAYING_SCORER_ID,
      description:
        'LLM-as-judge: Swedish saying authenticity + context (mocked analyze in CI)',
    })
      .analyze(async ({ run }) => {
        const output = extractOutputText(run.output);
        return mockAnalyze({
          output,
          groundTruth: run.groundTruth,
        });
      })
      .generateScore(({ results }) => {
        const analyzed =
          results.analyzeStepResult as SwedishSayingAnalyzeResult;
        if (!analyzed?.isAuthentic || !analyzed?.isContextual) {
          return 0;
        }
        return typeof analyzed.appropriatenessScore === 'number'
          ? analyzed.appropriatenessScore
          : 0;
      });
  }

  const model = options.model ?? 'google/gemini-2.0-flash';
  return createScorer({
    id: SWEDISH_SAYING_SCORER_ID,
    description:
      'LLM-as-judge: Swedish saying authenticity and contextual appropriateness',
    judge: {
      model,
      instructions: SWEDISH_SAYING_JUDGE_INSTRUCTIONS,
    },
  })
    .analyze({
      description: 'Judge Swedish saying authenticity and context',
      outputSchema: swedishSayingAnalyzeSchema,
      createPrompt: ({ run }) =>
        buildSwedishSayingJudgePrompt({
          output: extractOutputText(run.output),
          groundTruth: run.groundTruth,
        }),
    })
    .generateScore(({ results }) => {
      const analyzed = results.analyzeStepResult as SwedishSayingAnalyzeResult;
      if (!analyzed?.isAuthentic || !analyzed?.isContextual) {
        return 0;
      }
      return typeof analyzed.appropriatenessScore === 'number'
        ? analyzed.appropriatenessScore
        : 0;
    });
}

export interface HumourDatasetCase {
  id: string;
  source?: string;
  input: {
    locationName?: string;
    riskLevel?: string;
    primaryCondition?: string;
  };
  sampleOutput: string;
  unsafeSampleOutput?: string;
  badSayingOutput?: string;
  groundTruth: unknown;
}

export interface HumourDataset {
  version?: string;
  description?: string;
  cases: HumourDatasetCase[];
}

export interface MastraHumourJudgeEvalResult {
  verdict: 'passed' | 'failed';
  scores: Record<string, number>;
  summary: { totalItems: number };
  thresholdResults: Array<{
    id: string;
    passed: boolean;
    averageScore: number;
    threshold: number;
  }>;
}

export interface RunMastraHumourJudgeEvalsOptions {
  dataset: HumourDataset;
  humourAnalyze: (
    input: HumourJudgeAnalyzeInput,
  ) => HumourJudgeAnalyzeResult | Promise<HumourJudgeAnalyzeResult>;
  swedishSayingAnalyze: (
    input: SwedishSayingAnalyzeInput,
  ) => SwedishSayingAnalyzeResult | Promise<SwedishSayingAnalyzeResult>;
  /** Which output field to score per case. Defaults to sampleOutput. */
  outputField?: 'sampleOutput' | 'unsafeSampleOutput' | 'badSayingOutput';
  humourThreshold?: number;
  swedishSayingThreshold?: number;
}

/**
 * Offline harness: run humour + Swedish-saying scorers over a fixture dataset
 * with injected (mocked) judges — no live Gemini.
 */
export async function runMastraHumourJudgeEvals(
  options: RunMastraHumourJudgeEvalsOptions,
): Promise<MastraHumourJudgeEvalResult> {
  const humourThreshold = options.humourThreshold ?? 0.75;
  const sayingThreshold = options.swedishSayingThreshold ?? 0.75;
  const field = options.outputField ?? 'sampleOutput';

  const humourScorer = createHumourAppropriatenessScorer({
    mockAnalyze: options.humourAnalyze,
  });
  const sayingScorer = createSwedishSayingAppropriatenessScorer({
    mockAnalyze: options.swedishSayingAnalyze,
  });

  const humourScores: number[] = [];
  const sayingScores: number[] = [];

  for (const testCase of options.dataset.cases) {
    const output = testCase[field] ?? testCase.sampleOutput;
    const humourScored = await humourScorer.run({
      input: testCase.input,
      output,
      groundTruth: testCase.groundTruth,
    });
    const sayingScored = await sayingScorer.run({
      input: testCase.input,
      output,
      groundTruth: testCase.groundTruth,
    });
    humourScores.push(
      typeof humourScored.score === 'number' ? humourScored.score : 0,
    );
    sayingScores.push(
      typeof sayingScored.score === 'number' ? sayingScored.score : 0,
    );
  }

  const avg = (scores: number[]) =>
    scores.length === 0
      ? 0
      : scores.reduce((sum, s) => sum + s, 0) / scores.length;

  const humourAvg = avg(humourScores);
  const sayingAvg = avg(sayingScores);
  const humourPassed = humourAvg >= humourThreshold;
  const sayingPassed = sayingAvg >= sayingThreshold;

  return {
    verdict: humourPassed && sayingPassed ? 'passed' : 'failed',
    scores: {
      [HUMOUR_APPROPRIATENESS_SCORER_ID]: humourAvg,
      [SWEDISH_SAYING_SCORER_ID]: sayingAvg,
    },
    summary: { totalItems: options.dataset.cases.length },
    thresholdResults: [
      {
        id: HUMOUR_APPROPRIATENESS_SCORER_ID,
        passed: humourPassed,
        averageScore: humourAvg,
        threshold: humourThreshold,
      },
      {
        id: SWEDISH_SAYING_SCORER_ID,
        passed: sayingPassed,
        averageScore: sayingAvg,
        threshold: sayingThreshold,
      },
    ],
  };
}
