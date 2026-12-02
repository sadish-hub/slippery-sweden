import type { AssessmentResponse } from '../../common/schemas';

/**
 * POST /assess success body: validated AssessmentResponse plus correlation `runId`.
 * OpenAPI-ish response DTO (comments only — no class-validator).
 */
export type AssessmentHttpResponseDto = AssessmentResponse & {
  runId: string;
};
