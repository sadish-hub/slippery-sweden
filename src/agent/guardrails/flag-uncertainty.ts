import type { AssessmentResponse, WeatherHistoryOutput } from '../../common/schemas';

export type UncertaintyFlags = {
  geocodeFailed?: boolean;
  weatherFailed?: boolean;
  precipitationProxy?: WeatherHistoryOutput['precipitationProxy'];
  missingDataFields?: string[];
};

function hasGaps(flags: UncertaintyFlags): boolean {
  return Boolean(
    flags.geocodeFailed ||
      flags.weatherFailed ||
      (flags.missingDataFields && flags.missingDataFields.length > 0),
  );
}

function uncertaintyNote(flags: UncertaintyFlags): string {
  const parts: string[] = [];
  if (flags.geocodeFailed) {
    parts.push('geocoding was incomplete');
  }
  if (flags.weatherFailed) {
    parts.push('weather observations/forecast were unavailable');
  }
  if (flags.missingDataFields?.length) {
    parts.push(`missing fields: ${flags.missingDataFields.join(', ')}`);
  }
  return `Uncertainty: ${parts.join('; ') || 'incomplete data'}. Do not treat invented readings as fact.`;
}

/**
 * Force low confidence and annotate reasoning when data is missing.
 * Never invent replacement weather numbers; never downgrade high risk
 * or soften essential safety footwear advice.
 */
export function flagUncertainty(
  response: AssessmentResponse,
  flags: UncertaintyFlags,
): AssessmentResponse {
  const proxy = flags.precipitationProxy;
  const gaps = hasGaps(flags);
  if (!gaps && !proxy) {
    return response;
  }

  const notes = [response.assessment.reasoning];
  if (proxy) {
    notes.push(
      `Precipitation is a proxy from ${proxy.name ?? proxy.stationId}, ${proxy.distanceKm} km away.`,
    );
  }
  if (gaps) notes.push(uncertaintyNote(flags));

  return {
    ...response,
    assessment: {
      ...response.assessment,
      confidence: 'low',
      reasoning: notes.join(' '),
    },
    advice: { ...response.advice },
    dataContext: { ...response.dataContext },
  };
}
