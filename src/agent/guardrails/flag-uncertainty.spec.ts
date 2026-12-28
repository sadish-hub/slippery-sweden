import { describe, expect, it } from 'vitest';
import type { AssessmentResponse } from '../../common/schemas';
import { flagUncertainty } from './flag-uncertainty';
import { uncertaintyFlagsFromToolResults } from './uncertainty-from-tools';

const baseAssessment: AssessmentResponse = {
  location: { name: 'Stockholm', lat: 59.3293, lon: 18.0686 },
  assessment: {
    riskLevel: 'low',
    primaryCondition: 'dry',
    reasoning: 'Steady cold with no precipitation; surfaces look clear.',
    confidence: 'high',
  },
  advice: {
    footwear: 'Regular winter boots are fine',
  },
  dataContext: {
    currentTemp: -5,
    tempRange24h: { min: -6, max: -3 },
    precipitation24h: 0,
    observationTime: '2026-12-02T10:00:00Z',
  },
};

describe('flagUncertainty', () => {
  it('labels proxy precipitation and lowers confidence without changing the measured values', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [{
        payload: {
          toolName: 'fetchWeatherHistory',
          result: {
            observations: [{ time: '2026-12-02T10:00:00Z', airTemp: -5, precipitation: 0 }],
            observed24h: baseAssessment.dataContext,
            precipitationProxy: { stationId: '189720', name: 'Rensjön A', distanceKm: 31.7 },
            attribution: 'SMHI',
          },
        },
      }],
    });
    const result = flagUncertainty(baseAssessment, flags);
    expect(result.assessment.confidence).toBe('low');
    expect(result.assessment.reasoning).toMatch(/Rensjön A.*31.7 km/);
    expect(result.dataContext).toEqual(baseAssessment.dataContext);
  });

  it('does not trust a confident daily summary when the history tool has only partial data', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [{
        toolName: 'fetchWeatherHistory',
        result: { observations: [{ time: '2026-12-02T10:00:00Z', airTemp: -5 }], attribution: 'SMHI' },
      }],
    });
    const { assessment } = flagUncertainty(baseAssessment, flags);
    expect(assessment.confidence).toBe('low');
    expect(assessment.reasoning).toMatch(/24.hour/i);
  });

  it('forces low confidence when weather data is missing and notes uncertainty', () => {
    const flagged = flagUncertainty(baseAssessment, {
      weatherFailed: true,
    });

    expect(flagged.assessment.confidence).toBe('low');
    expect(flagged.assessment.reasoning).toMatch(/uncertain|unavailable|incomplete/i);
    expect(flagged.assessment.reasoning).toContain(
      baseAssessment.assessment.reasoning,
    );
  });

  it('does not invent replacement weather numbers when data is missing', () => {
    const withoutContext = {
      ...baseAssessment,
      dataContext: {
        ...baseAssessment.dataContext,
        currentTemp: Number.NaN,
      },
    };
    // Pass a response that already lacks usable dataContext fields via flags
    const flagged = flagUncertainty(baseAssessment, {
      missingDataFields: ['currentTemp', 'precipitation24h'],
    });

    expect(flagged.dataContext.currentTemp).toBe(
      baseAssessment.dataContext.currentTemp,
    );
    expect(flagged.assessment.confidence).toBe('low');
    expect(JSON.stringify(flagged)).not.toMatch(/fabricated|estimated temp/i);
    void withoutContext;
  });

  it('does not weaken safety messaging when flagging uncertainty on high risk', () => {
    const highRisk: AssessmentResponse = {
      ...baseAssessment,
      assessment: {
        riskLevel: 'high',
        primaryCondition: 'icy',
        reasoning: 'Thaw-refreeze overnight; black ice likely.',
        confidence: 'medium',
      },
      advice: {
        footwear: 'Ice cleats essential',
        additional: 'Avoid untreated paths',
      },
    };

    const flagged = flagUncertainty(highRisk, { weatherFailed: true });

    expect(flagged.assessment.riskLevel).toBe('high');
    expect(flagged.advice.footwear).toMatch(/ice cleats/i);
    expect(flagged.advice.footwear.toLowerCase()).not.toMatch(
      /optional|if you feel like it/,
    );
  });

  it('leaves a complete high-confidence assessment unchanged when no gaps', () => {
    const flagged = flagUncertainty(baseAssessment, {});
    expect(flagged).toEqual(baseAssessment);
  });
});
