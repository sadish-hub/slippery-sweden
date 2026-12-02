import { z } from 'zod';

/**
 * POST /assess body.
 * OpenAPI-ish: `{ locationName: string }` — non-empty after trim.
 */
export const assessmentRequestSchema = z.object({
  locationName: z.string().trim().min(1, 'locationName must not be empty'),
});

export type AssessmentRequestDto = z.infer<typeof assessmentRequestSchema>;
