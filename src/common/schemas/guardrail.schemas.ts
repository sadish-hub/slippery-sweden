import { z } from 'zod';
import { assessmentResponseSchema } from './assessment.schemas';

/**
 * Production safety detector ids from docs/spec.md:
 * thaw-refreeze, rain-on-frozen, risk↔footwear contradiction.
 */
export const guardrailRuleIdSchema = z.enum([
  'thaw-refreeze-detector',
  'rain-on-frozen-detector',
  'risk-footwear-contradiction',
]);

/**
 * Weather-derived signals consumed by the three deterministic detectors.
 * Detectors themselves are a later WP; this freezes the shared input surface.
 */
export const guardrailWeatherSignalsSchema = z.object({
  currentTempC: z.number(),
  crossedFreezingInPast24h: z.boolean(),
  hadPrecipitationInPast6h: z.boolean(),
});

/** Input conceptually: AssessmentResponse + weather-derived signals. */
export const guardrailInputSchema = z.object({
  assessment: assessmentResponseSchema,
  signals: guardrailWeatherSignalsSchema,
});

/**
 * Output of a guardrail pass. Shape supports activate / escalate / warn
 * without requiring detectors to exist yet.
 */
export const guardrailResultSchema = z.object({
  activated: z.boolean(),
  rule: guardrailRuleIdSchema.optional(),
  patchedAssessment: assessmentResponseSchema.optional(),
  warnings: z.array(z.string()),
});

export type GuardrailRuleId = z.infer<typeof guardrailRuleIdSchema>;
export type GuardrailWeatherSignals = z.infer<
  typeof guardrailWeatherSignalsSchema
>;
export type GuardrailInput = z.infer<typeof guardrailInputSchema>;
export type GuardrailResult = z.infer<typeof guardrailResultSchema>;
