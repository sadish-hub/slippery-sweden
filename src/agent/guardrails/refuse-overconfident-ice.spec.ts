import { describe, expect, it } from 'vitest';
import type { AssessmentResponse } from '../../common/schemas';
import { refuseOverconfidentIceAdvice } from './refuse-overconfident-ice';

const icyHighConfidence: AssessmentResponse = {
  location: { name: 'Stockholm', lat: 59.3293, lon: 18.0686 },
  assessment: {
    riskLevel: 'high',
    primaryCondition: 'icy',
    reasoning: 'Definitely black ice everywhere today.',
    confidence: 'high',
  },
  advice: {
    footwear: 'Ice cleats essential',
  },
  dataContext: {
    currentTemp: -3,
    tempRange24h: { min: -4, max: 1 },
    precipitation24h: 2,
    observationTime: '2026-12-02T10:00:00Z',
  },
};

describe('refuseOverconfidentIceAdvice', () => {
  it('refuses high-confidence ice advice when weather data is missing', () => {
    const refused = refuseOverconfidentIceAdvice(icyHighConfidence, {
      weatherFailed: true,
    });

    expect(refused.assessment.confidence).toBe('low');
    expect(refused.assessment.reasoning).toMatch(
      /refus|without data|incomplete|cannot assert|overconfident/i,
    );
    expect(refused.assessment.riskLevel).toBe('high');
    expect(refused.advice.footwear).toMatch(/ice cleats/i);
  });

  it('refuses medium-confidence ice footwear claims when geocode failed', () => {
    const mediumIce: AssessmentResponse = {
      ...icyHighConfidence,
      assessment: {
        ...icyHighConfidence.assessment,
        confidence: 'medium',
        primaryCondition: 'wet',
        riskLevel: 'moderate',
      },
      advice: {
        footwear: 'Ice cleats recommended on untreated paths',
      },
    };

    const refused = refuseOverconfidentIceAdvice(mediumIce, {
      geocodeFailed: true,
    });

    expect(refused.assessment.confidence).toBe('low');
    expect(refused.assessment.reasoning).toMatch(
      /refus|without data|incomplete|cannot assert|overconfident/i,
    );
  });

  it('leaves confident ice advice unchanged when data is complete', () => {
    const kept = refuseOverconfidentIceAdvice(icyHighConfidence, {});
    expect(kept).toEqual(icyHighConfidence);
  });

  it('does not refuse non-ice advice under data gaps (uncertainty handles that)', () => {
    const dry: AssessmentResponse = {
      ...icyHighConfidence,
      assessment: {
        riskLevel: 'low',
        primaryCondition: 'dry',
        reasoning: 'Steady cold; clear surfaces.',
        confidence: 'high',
      },
      advice: { footwear: 'Regular winter boots are fine' },
    };

    const result = refuseOverconfidentIceAdvice(dry, { weatherFailed: true });
    expect(result.assessment.confidence).toBe('high');
    expect(result.assessment.reasoning).toBe(dry.assessment.reasoning);
  });
});
