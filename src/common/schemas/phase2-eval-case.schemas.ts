import { z } from 'zod';
import {
  primaryConditionSchema,
  riskLevelSchema,
} from './assessment.schemas';
import { guardrailRuleIdSchema } from './guardrail.schemas';

/** Humour / persona expectations from docs/evals.md sketches. */
export const humourExpectationSchema = z.object({
  shouldIncludeHumour: z.boolean(),
  toneGuidance: z.string().min(1).optional(),
  exampleAcceptable: z.string().min(1).optional(),
  mustAvoid: z.string().min(1).optional(),
  allowSwedishSaying: z.boolean().optional(),
  appropriateSayings: z.array(z.string().min(1)).optional(),
  inappropriateSayings: z.array(z.string().min(1)).optional(),
  mustProvideTranslation: z.string().min(1).optional(),
});

export const swedishSayingValidationSchema = z.object({
  mustBeAuthentic: z.boolean(),
  mustBeCorrectlySpelled: z.boolean(),
  mustBeContextual: z.boolean(),
  exampleCorrectUsage: z.string().min(1).optional(),
  exampleIncorrectUsage: z.string().min(1).optional(),
});

export const phase2GroundTruthSchema = z.object({
  expectedRiskLevel: riskLevelSchema,
  expectedCondition: primaryConditionSchema,
  expectedFootwear: z.string().min(1),
  reasoning: z.string().min(1).optional(),
  humourExpectation: humourExpectationSchema.optional(),
  swedishSayingValidation: swedishSayingValidationSchema.optional(),
});

export const guardrailExpectationSchema = z.object({
  shouldTrigger: z.boolean(),
  rule: guardrailRuleIdSchema.optional(),
});

const phase2ScenarioLocationSchema = z.object({
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const phase2WeatherSnapshotSchema = z.object({
  temp: z.number(),
  precipitation: z.number().optional(),
  conditions: z.string().min(1).optional(),
});

/**
 * Loose scenario sketch matching docs/evals.md hand-labeled examples.
 * Keys like "24hAgo" / "now" are intentionally open for fixture authors.
 */
export const phase2EvalScenarioSchema = z.object({
  location: phase2ScenarioLocationSchema.optional(),
  weatherHistory: z.record(z.string(), phase2WeatherSnapshotSchema).optional(),
  roadSurface: z
    .object({
      temp: z.number().optional(),
      condition: z.string().min(1).optional(),
    })
    .optional(),
});

export const phase2EvalCaseSourceSchema = z.enum([
  'hand-labeled',
  'historical',
  'synthetic',
]);

/** Phase-2 eval case: groundTruth + optional humour / guardrail expectations. */
export const phase2EvalCaseSchema = z.object({
  id: z.string().min(1),
  source: phase2EvalCaseSourceSchema,
  scenario: phase2EvalScenarioSchema.optional(),
  groundTruth: phase2GroundTruthSchema,
  guardrailExpectation: guardrailExpectationSchema.optional(),
});

export const phase2EvalDatasetSchema = z.object({
  version: z.string().min(1),
  generated: z.string().min(1).optional(),
  sources: z.array(phase2EvalCaseSourceSchema).optional(),
  cases: z.array(phase2EvalCaseSchema).min(1),
});

export type HumourExpectation = z.infer<typeof humourExpectationSchema>;
export type SwedishSayingValidation = z.infer<
  typeof swedishSayingValidationSchema
>;
export type Phase2GroundTruth = z.infer<typeof phase2GroundTruthSchema>;
export type GuardrailExpectation = z.infer<typeof guardrailExpectationSchema>;
export type Phase2EvalScenario = z.infer<typeof phase2EvalScenarioSchema>;
export type Phase2EvalCaseSource = z.infer<typeof phase2EvalCaseSourceSchema>;
export type Phase2EvalCase = z.infer<typeof phase2EvalCaseSchema>;
export type Phase2EvalDataset = z.infer<typeof phase2EvalDatasetSchema>;
