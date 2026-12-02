export type AssessErrorCause = 'geocode' | 'weather' | 'unknown';

export type AssessErrorCode =
  | 'GEOCODE_FAILED'
  | 'WEATHER_DATA_UNAVAILABLE'
  | 'ASSESS_FAILED';

export type AssessErrorEnvelope = {
  ok: false;
  uncertainty: true;
  dataUnavailable: true;
  error: {
    code: AssessErrorCode;
    message: string;
  };
  assessment: {
    confidence: 'low';
    reasoning: string;
  };
  advice: {
    footwear: string;
    additional?: string;
  };
  /** Intentionally absent — never invent weather readings on failure. */
  dataContext?: undefined;
};

const CAUTIOUS_FOOTWEAR =
  'Weather data is incomplete — use extra caution. Prefer shoes with good grip or ice cleats until conditions are verified.';

function codeForCause(cause: AssessErrorCause): AssessErrorCode {
  switch (cause) {
    case 'geocode':
      return 'GEOCODE_FAILED';
    case 'weather':
      return 'WEATHER_DATA_UNAVAILABLE';
    default:
      return 'ASSESS_FAILED';
  }
}

function reasoningFor(
  locationName: string,
  cause: AssessErrorCause,
  detail: string,
): string {
  if (cause === 'geocode') {
    return `Could not resolve location "${locationName}" (${detail}). Assessment is uncertain — do not invent coordinates or weather.`;
  }
  if (cause === 'weather') {
    return `Weather data unavailable for "${locationName}" (${detail}). Assessment is uncertain — do not invent temperatures, precipitation, or observations.`;
  }
  return `Assessment failed for "${locationName}" (${detail}). Conditions are uncertain; treat advice as precautionary.`;
}

export function toAssessErrorEnvelope(input: {
  locationName: string;
  cause: AssessErrorCause;
  detail: string;
}): AssessErrorEnvelope {
  return {
    ok: false,
    uncertainty: true,
    dataUnavailable: true,
    error: {
      code: codeForCause(input.cause),
      message: input.detail,
    },
    assessment: {
      confidence: 'low',
      reasoning: reasoningFor(input.locationName, input.cause, input.detail),
    },
    advice: {
      footwear: CAUTIOUS_FOOTWEAR,
      additional:
        'Safety first: when data is missing, assume surfaces may be slippery and choose protective footwear.',
    },
    dataContext: undefined,
  };
}

export function isAssessErrorEnvelope(
  value: unknown,
): value is AssessErrorEnvelope {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<AssessErrorEnvelope>;
  return (
    candidate.ok === false &&
    candidate.uncertainty === true &&
    candidate.dataUnavailable === true &&
    typeof candidate.error?.code === 'string' &&
    typeof candidate.error?.message === 'string' &&
    candidate.assessment?.confidence === 'low'
  );
}
