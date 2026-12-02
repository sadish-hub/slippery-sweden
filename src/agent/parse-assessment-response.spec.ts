import { describe, expect, it } from 'vitest';
import {
  parseAssessmentResponse,
  type AgentAssessmentPayload,
} from './parse-assessment-response';
import type { AssessmentResponse } from '../common/schemas';

const fixtureAssessment: AssessmentResponse = {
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
  },
  dataContext: {
    currentTemp: -3.0,
    tempRange24h: { min: -3.5, max: 2.1 },
    precipitation24h: 5.2,
    observationTime: '2026-11-19T21:00:00Z',
  },
};

describe('parseAssessmentResponse', () => {
  it('round-trips a valid AssessmentResponse through JSON', () => {
    const serialized = JSON.parse(JSON.stringify(fixtureAssessment));
    const parsed = parseAssessmentResponse(serialized);

    expect(parsed).toEqual(fixtureAssessment);
    expect(parsed.assessment.riskLevel).toBe('high');
    expect(parsed.assessment.confidence).toBe('high');
    expect(parsed.advice.footwear).toContain('Ice cleats');
  });

  it('accepts a Mastra-style generate payload with object field', () => {
    const payload: AgentAssessmentPayload = {
      text: 'Ah, the joys of Swedish winter...',
      object: fixtureAssessment,
    };

    const parsed = parseAssessmentResponse(payload);

    expect(parsed.location.name).toBe('Nacka, Stockholm');
    expect(parsed.assessment.riskLevel).toBe('high');
    expect(parsed.assessment.confidence).toBe('high');
  });

  it('parses JSON embedded in text when object is absent', () => {
    const payload: AgentAssessmentPayload = {
      text: JSON.stringify(fixtureAssessment),
    };

    const parsed = parseAssessmentResponse(payload);

    expect(parsed.assessment.primaryCondition).toBe('icy');
    expect(parsed.dataContext.currentTemp).toBe(-3.0);
  });

  it('rejects payloads missing riskLevel', () => {
    const { riskLevel: _r, ...assessmentWithoutRisk } =
      fixtureAssessment.assessment;

    expect(() =>
      parseAssessmentResponse({
        ...fixtureAssessment,
        assessment: assessmentWithoutRisk,
      }),
    ).toThrow();
  });

  it('rejects payloads missing confidence', () => {
    const { confidence: _c, ...assessmentWithoutConfidence } =
      fixtureAssessment.assessment;

    expect(() =>
      parseAssessmentResponse({
        ...fixtureAssessment,
        assessment: assessmentWithoutConfidence,
      }),
    ).toThrow();
  });

  it('rejects empty or non-assessment agent text', () => {
    expect(() =>
      parseAssessmentResponse({ text: 'Just a friendly winter tip.' }),
    ).toThrow();
  });
});
