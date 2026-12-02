import { z } from 'zod';

export const riskLevelSchema = z.enum(['high', 'moderate', 'low']);
export const primaryConditionSchema = z.enum([
  'icy',
  'slushy',
  'snowy',
  'dry',
  'wet',
]);
export const confidenceSchema = z.enum(['high', 'medium', 'low']);

export const assessmentLocationSchema = z.object({
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export const assessmentDetailsSchema = z.object({
  riskLevel: riskLevelSchema,
  primaryCondition: primaryConditionSchema,
  reasoning: z.string().min(1),
  confidence: confidenceSchema,
});

export const assessmentAdviceSchema = z.object({
  footwear: z.string().min(1),
  additional: z.string().min(1).optional(),
  alternatives: z.string().min(1).optional(),
});

export const assessmentDataContextSchema = z.object({
  currentTemp: z.number(),
  tempRange24h: z.object({
    min: z.number(),
    max: z.number(),
  }),
  precipitation24h: z.number(),
  roadSurfaceTemp: z.number().optional(),
  observationTime: z.string().min(1),
});

/** Structured AssessmentResponse from docs/spec.md */
export const assessmentResponseSchema = z.object({
  location: assessmentLocationSchema,
  assessment: assessmentDetailsSchema,
  advice: assessmentAdviceSchema,
  dataContext: assessmentDataContextSchema,
});

export type RiskLevel = z.infer<typeof riskLevelSchema>;
export type PrimaryCondition = z.infer<typeof primaryConditionSchema>;
export type Confidence = z.infer<typeof confidenceSchema>;
export type AssessmentLocation = z.infer<typeof assessmentLocationSchema>;
export type AssessmentDetails = z.infer<typeof assessmentDetailsSchema>;
export type AssessmentAdvice = z.infer<typeof assessmentAdviceSchema>;
export type AssessmentDataContext = z.infer<typeof assessmentDataContextSchema>;
export type AssessmentResponse = z.infer<typeof assessmentResponseSchema>;
