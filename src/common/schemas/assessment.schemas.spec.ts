import { describe, expect, it } from 'vitest';
import { assessmentResponseSchema } from './assessment.schemas';

const validResponse = {
  location: {
    name: 'Nacka, Stockholm',
    lat: 59.3094,
    lon: 18.1631,
  },
  assessment: {
    riskLevel: 'high',
    primaryCondition: 'icy',
    reasoning:
      'Temperature was +2°C yesterday with thaw, now -3°C. Classic thaw-refreeze pattern creates black ice risk.',
    confidence: 'high',
  },
  advice: {
    footwear: 'Ice cleats or grip shoes essential',
    additional: 'Walk carefully; prioritize cleared/salted paths',
    alternatives: 'Consider public transport if walking distance is long',
  },
  dataContext: {
    currentTemp: -3.0,
    tempRange24h: { min: -3.5, max: 2.1 },
    precipitation24h: 5.2,
    roadSurfaceTemp: -2.8,
    observationTime: '2026-11-19T21:00:00Z',
  },
};

describe('assessmentResponseSchema', () => {
  it('accepts a full AssessmentResponse matching docs/spec.md', () => {
    const parsed = assessmentResponseSchema.parse(validResponse);

    expect(parsed.location.name).toBe('Nacka, Stockholm');
    expect(parsed.assessment.riskLevel).toBe('high');
    expect(parsed.assessment.primaryCondition).toBe('icy');
    expect(parsed.advice.footwear).toContain('Ice cleats');
    expect(parsed.dataContext.tempRange24h).toEqual({ min: -3.5, max: 2.1 });
  });

  it('round-trips AssessmentResponse through JSON serialize/parse', () => {
    const wire = JSON.parse(JSON.stringify(validResponse));
    const parsed = assessmentResponseSchema.parse(wire);

    expect(parsed).toEqual(validResponse);
    expect(parsed.assessment.riskLevel).toBeDefined();
    expect(parsed.assessment.confidence).toBeDefined();
  });

  it('accepts optional advice fields omitted', () => {
    const { additional: _a, alternatives: _b, ...advice } = validResponse.advice;
    const parsed = assessmentResponseSchema.parse({
      ...validResponse,
      advice,
    });

    expect(parsed.advice.additional).toBeUndefined();
    expect(parsed.advice.alternatives).toBeUndefined();
  });

  it('accepts optional roadSurfaceTemp omitted', () => {
    const { roadSurfaceTemp: _r, ...dataContext } = validResponse.dataContext;
    const parsed = assessmentResponseSchema.parse({
      ...validResponse,
      dataContext,
    });

    expect(parsed.dataContext.roadSurfaceTemp).toBeUndefined();
  });

  it('rejects invalid riskLevel, primaryCondition, and confidence enums', () => {
    expect(() =>
      assessmentResponseSchema.parse({
        ...validResponse,
        assessment: {
          ...validResponse.assessment,
          riskLevel: 'extreme',
          primaryCondition: 'muddy',
          confidence: 'uncertain',
        },
      }),
    ).toThrow();
  });

  it('rejects missing required top-level sections', () => {
    const { advice: _advice, ...withoutAdvice } = validResponse;
    expect(() => assessmentResponseSchema.parse(withoutAdvice)).toThrow();
  });
});
