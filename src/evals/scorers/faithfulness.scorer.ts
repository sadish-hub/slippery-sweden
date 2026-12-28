import type { Mastra } from '@mastra/core';
import { createScorer } from '@mastra/core/evals';
import { createFaithfulnessScorer } from '@mastra/evals/scorers/prebuilt';
import { createTestMessage, type ScorerRunInputForLLMJudge } from '@mastra/evals/scorers/utils';
import { weatherHistoryOutputSchema, type AssessmentResponse } from '../../common/schemas';
import { dailySummary } from '../checks/weather-measurements';
import type { GeminiModel } from '../eval.config';
import { assertSourceCoverage, claimSelection, factualClaims } from './claim-selection';

type FaithfulnessCase = {
  city: string;
  model: GeminiModel;
  input: ScorerRunInputForLLMJudge;
  answer: AssessmentResponse;
  sources: { toolName: string; result: unknown }[];
};

export function verificationContext(sources: FaithfulnessCase['sources']) {
  const history = sources.find((source) => source.toolName === 'fetchWeatherHistory');
  const { observations, precipitationProxy } = weatherHistoryOutputSchema.parse(history?.result);
  const summary = dailySummary(observations);
  if (typeof summary === 'string') throw new Error(summary);
  return [
    ...sources.map((source) => JSON.stringify(source)),
    JSON.stringify({ source: 'SMHI observed last 24 hours (not forecast)', ...summary, precipitationProxy }),
  ];
}

export async function scoreFaithfulness(
  mastra: Mastra,
  { city, model, input, answer, sources }: FaithfulnessCase,
) {
  const reasoning = answer.assessment.reasoning;
  const context = verificationContext(sources);
  const verifier = createFaithfulnessScorer({ model, options: { context } });
  mastra.addScorer(verifier, `faithfulness-${city}`);

  // Select claims without showing the classifier the evidence. Even an
  // invented observation must reach the verifier, not be filtered out.
  const scorer = createScorer({
    id: 'factual-faithfulness',
    description: 'Verify factual statements and structured measurements against tool results.',
    judge: { model, instructions: 'Classify clauses. Do not assess their truth or safety.' },
  })
    .preprocess(claimSelection)
    .analyze(async ({ results }) => {
      const { segments } = results.preprocessStepResult;
      const facts = factualClaims(reasoning, segments);
      const message = createTestMessage({
        role: 'assistant',
        content: JSON.stringify({ facts, dataContext: answer.dataContext }),
      });
      const verified = await verifier.run({ input, output: [message] });
      const review = reviewClaims(
        verified.score,
        verified.preprocessStepResult?.claims,
        verified.analyzeStepResult?.verdicts,
      );
      assertSourceCoverage(
        facts,
        review.details.map(({ claim }) => claim),
      );
      return { ...review, reason: verified.reason, segments };
    })
    .generateScore(({ results }) => results.analyzeStepResult.score);

  mastra.addScorer(scorer, `factual-faithfulness-${city}`);
  const result = await scorer.run({ input: city, output: reasoning });
  if (!result.analyzeStepResult || result.notScorable) {
    throw new Error('Missing faithfulness judgment');
  }
  return result.analyzeStepResult;
}

// A judge can return a numeric score even when it omitted some claim verdicts.
export function reviewClaims(
  score: number | undefined,
  claims: string[] = [],
  verdicts: { verdict: string; reason: string }[] = [],
) {
  if (!claims.length || claims.length !== verdicts.length) {
    throw new Error(
      `Incomplete faithfulness judgment: ${claims.length} claims, ${verdicts.length} verdicts`,
    );
  }
  if (
    score === undefined ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 1 ||
    claims.some((claim) => !claim.trim()) ||
    verdicts.some(
      (v) => !v.reason.trim() || !['yes', 'no', 'unsure'].includes(v.verdict.trim().toLowerCase()),
    )
  ) {
    throw new Error('Invalid faithfulness judgment');
  }
  const details = claims.map((claim, index) => ({
    claim,
    verdict: verdicts[index].verdict.trim().toLowerCase(),
    reason: verdicts[index].reason,
  }));
  // The built-in rounds to two decimals. Apply the cutoff before rounding.
  const supported = details.filter(({ verdict }) => verdict === 'yes').length;
  return { score: supported / details.length, mastraScore: score, details };
}
