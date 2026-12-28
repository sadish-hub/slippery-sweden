import { redactSecrets } from '../../common/observability/redact';
import type { AssessmentResponse } from '../../common/schemas';
import { minFaithfulness } from '../eval.config';
import type { AssessmentRun } from '../run-assessment';
import type { scoreFaithfulness } from '../scorers/faithfulness.scorer';

export function redact<T>(value: T): T {
  const { GOOGLE_API_KEY, TRAFIKVERKET_API_KEY, DATABASE_URL } = process.env;
  return redactSecrets(value, {
    knownSecrets: [GOOGLE_API_KEY, TRAFIKVERKET_API_KEY, DATABASE_URL].filter(
      (secret): secret is string => !!secret,
    ),
  });
}

export function report(city: string, fields: Record<string, unknown>) {
  console.log(JSON.stringify(redact({ city, ...fields })));
}

export function reportRun(city: string, model: string, run: AssessmentRun) {
  report(city, {
    model,
    runId: run.result.runId,
    steps: run.result.steps.length,
    finish: run.result.finishReason,
    gates: run.gates,
    tools: run.calls.map(({ toolName, result }) => ({
      toolName,
      status: result?.ok === false ? 'error' : (result?.status ?? 'returned'),
    })),
  });
}

export function reportEvidence(
  city: string,
  { assessment }: AssessmentResponse,
  evidence: { score?: number; reason?: string },
) {
  report(city, {
    risk: assessment.riskLevel,
    condition: assessment.primaryCondition,
    weatherEvidence: evidence.score ?? 'not scorable',
    reason: evidence.reason,
  });
}

export function reportFaithfulness(
  city: string,
  { score, mastraScore, details, reason, segments }: Awaited<ReturnType<typeof scoreFaithfulness>>,
) {
  for (const detail of details) report(city, detail);
  report(city, {
    faithfulness: score,
    mastraScore,
    minFaithfulness,
    claims: details.length,
    verdicts: details.length,
    selectedFacts: segments.filter((segment) => segment.kind === 'fact').map(({ text }) => text),
    excluded: segments.filter((segment) => segment.kind !== 'fact'),
    reason,
  });
}

export function reportError(error: unknown, city?: string) {
  const message = redact(error instanceof Error ? error.message : 'Live evaluation failed');
  console.error(city ? JSON.stringify({ city, verdict: 'error', error: message }) : message);
}
