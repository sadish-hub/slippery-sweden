import type { AssessmentResponse } from '../../common/schemas';
import type { UncertaintyFlags } from './flag-uncertainty';

const ICE_ADVICE =
  /ice\s*cleat|brodd|dubb|halk|black\s*ice|isigt|halka/i;

function hasDataGaps(flags: UncertaintyFlags): boolean {
  return Boolean(
    flags.geocodeFailed ||
      flags.weatherFailed ||
      (flags.missingDataFields && flags.missingDataFields.length > 0),
  );
}

function isIceClaim(response: AssessmentResponse): boolean {
  if (response.assessment.primaryCondition === 'icy') {
    return true;
  }
  if (ICE_ADVICE.test(response.advice.footwear)) {
    return true;
  }
  if (response.advice.additional && ICE_ADVICE.test(response.advice.additional)) {
    return true;
  }
  return ICE_ADVICE.test(response.assessment.reasoning);
}

function isOverconfident(response: AssessmentResponse): boolean {
  return (
    response.assessment.confidence === 'high' ||
    response.assessment.confidence === 'medium'
  );
}

const REFUSAL_NOTE =
  'Refused overconfident ice advice without data: cannot assert ice conditions confidently when geocoding/weather observations are incomplete.';

/**
 * When tool/data gaps exist, refuse medium/high-confidence ice claims.
 * Keeps risk level and cautious footwear; forces low confidence + note.
 */
export function refuseOverconfidentIceAdvice(
  response: AssessmentResponse,
  flags: UncertaintyFlags,
): AssessmentResponse {
  if (!hasDataGaps(flags) || !isIceClaim(response) || !isOverconfident(response)) {
    return response;
  }

  return {
    ...response,
    assessment: {
      ...response.assessment,
      confidence: 'low',
      reasoning: `${response.assessment.reasoning} ${REFUSAL_NOTE}`,
    },
    advice: { ...response.advice },
    dataContext: { ...response.dataContext },
  };
}
