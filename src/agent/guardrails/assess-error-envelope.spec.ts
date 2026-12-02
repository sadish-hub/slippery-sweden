import { describe, expect, it } from 'vitest';
import {
  isAssessErrorEnvelope,
  toAssessErrorEnvelope,
} from './assess-error-envelope';

describe('toAssessErrorEnvelope', () => {
  it('builds a non-throwing geocode failure envelope with clear uncertainty', () => {
    const envelope = toAssessErrorEnvelope({
      locationName: 'Nowhereville',
      cause: 'geocode',
      detail: 'Location not found: Nowhereville',
    });

    expect(envelope.ok).toBe(false);
    expect(envelope.uncertainty).toBe(true);
    expect(envelope.dataUnavailable).toBe(true);
    expect(envelope.error.code).toBe('GEOCODE_FAILED');
    expect(envelope.error.message).toContain('Nowhereville');
    expect(envelope.assessment.confidence).toBe('low');
    expect(envelope.assessment.reasoning).toMatch(/uncertain|unavailable|could not/i);
    expect(envelope.assessment.reasoning).not.toMatch(/\b-?\d+(\.\d+)?\s*°C\b/);
    expect(envelope.advice.footwear).toMatch(/caution|cleat|grip|careful/i);
  });

  it('builds a weather failure envelope that does not invent temperatures', () => {
    const envelope = toAssessErrorEnvelope({
      locationName: 'Stockholm',
      cause: 'weather',
      detail: 'SMHI weather history failed',
    });

    expect(envelope.ok).toBe(false);
    expect(envelope.error.code).toBe('WEATHER_DATA_UNAVAILABLE');
    expect(envelope.dataContext).toBeUndefined();
    expect(envelope.assessment.confidence).toBe('low');
    expect(envelope.assessment.reasoning).toMatch(/weather|data/i);
    expect(envelope.assessment.reasoning).toMatch(/do not invent/i);
    expect(envelope.assessment.reasoning).not.toMatch(/currentTemp\s*[:=]/i);
    // Safety messaging must stay strong under uncertainty
    expect(envelope.advice.footwear.length).toBeGreaterThan(10);
    expect(envelope.advice.footwear.toLowerCase()).not.toMatch(
      /sneakers are fine|no special footwear/,
    );
  });
});

describe('isAssessErrorEnvelope', () => {
  it('distinguishes error envelopes from successful assessments', () => {
    const envelope = toAssessErrorEnvelope({
      locationName: 'Malmö',
      cause: 'weather',
      detail: 'timeout',
    });
    expect(isAssessErrorEnvelope(envelope)).toBe(true);
    expect(
      isAssessErrorEnvelope({
        ok: true,
        text: 'High ice risk today',
      }),
    ).toBe(false);
  });
});
