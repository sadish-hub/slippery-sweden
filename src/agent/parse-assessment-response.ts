import {
  assessmentResponseSchema,
  type AssessmentResponse,
} from '../common/schemas';

/** Shape of a typical Mastra `agent.generate` result used for structured assessment. */
export type AgentAssessmentPayload = {
  text?: string;
  object?: unknown;
  toolResults?: unknown;
  toolCalls?: unknown;
};

function tryParseJson(text: string): unknown | undefined {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return undefined;
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Map agent text / structured-object payload → validated AssessmentResponse.
 * Prefers `object` (structured output); falls back to JSON in `text`; otherwise
 * treats the payload itself as the assessment body. Always Zod-validates —
 * riskLevel and confidence are required by the schema.
 */
export function parseAssessmentResponse(
  payload: unknown,
): AssessmentResponse {
  if (payload == null) {
    throw new Error('Assessment payload is empty');
  }

  if (typeof payload === 'object' && !Array.isArray(payload)) {
    const candidate = payload as AgentAssessmentPayload & Record<string, unknown>;

    if (candidate.object !== undefined) {
      return assessmentResponseSchema.parse(candidate.object);
    }

    if (typeof candidate.text === 'string') {
      const fromText = tryParseJson(candidate.text);
      if (fromText !== undefined) {
        return assessmentResponseSchema.parse(fromText);
      }
      // Bare text that is not JSON — fail closed
      if (
        !('location' in candidate) &&
        !('assessment' in candidate)
      ) {
        throw new Error(
          'Assessment payload text is not valid AssessmentResponse JSON',
        );
      }
    }

    // Direct AssessmentResponse-shaped object (or agent result that embeds fields)
    if ('location' in candidate && 'assessment' in candidate) {
      return assessmentResponseSchema.parse(candidate);
    }
  }

  return assessmentResponseSchema.parse(payload);
}
