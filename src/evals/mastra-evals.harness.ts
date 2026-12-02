import { Agent } from '@mastra/core/agent';
import { runEvals } from '@mastra/core/evals';
import type { ScorerRunInputForAgent, ScorerRunOutputForAgent } from '@mastra/core/evals';
import { createKeywordCoverageScorer } from '@mastra/evals/scorers/prebuilt';

/**
 * Thin Mastra evals adapter (org-ready path).
 *
 * Phase 0/1: deterministic keyword-coverage scorer from `@mastra/evals`.
 * Offline path calls `scorer.run` with explicit agent message shapes so tests
 * need no API key. (`runEvals` + stubbed `Agent.generate` does not populate
 * scorer input/output messages today — scores collapse to 1 on empty keywords.)
 *
 * Custom geocoding `EvalsService` remains the primary Phase 0 harness.
 *
 * Phase 2 expansion (planned):
 * - LLM-as-judge scorers (toxicity, faithfulness, answer-relevancy) with mocked judges
 * - Vitest `expectEvals` / `@mastra/evals/checks` gates once agent output mapping is solid
 * - Prefer `runEvals` for live agents; keep `scorer.run` adapter for CI stubs
 * - Nest wiring beside (not replacing) `EvalsService`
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

function asAgentOutput(text: string): ScorerRunOutputForAgent {
  return [textMessage('mastra-eval-output', 'assistant', text)];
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
