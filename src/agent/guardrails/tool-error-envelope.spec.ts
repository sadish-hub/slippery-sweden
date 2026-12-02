import { describe, expect, it } from 'vitest';
import {
  isToolErrorEnvelope,
  toToolErrorEnvelope,
  type ToolErrorCode,
} from './tool-error-envelope';

describe('toToolErrorEnvelope', () => {
  it('maps geocode failures to a non-throwing envelope with low-confidence hint', () => {
    const envelope = toToolErrorEnvelope(
      'geocodeLocation',
      new Error('Location not found: Atlantis'),
    );

    expect(envelope.ok).toBe(false);
    expect(envelope.uncertainty).toBe(true);
    expect(envelope.confidenceHint).toBe('low');
    expect(envelope.inventWeatherForbidden).toBe(true);
    expect(envelope.error.code).toBe('GEOCODE_FAILED' satisfies ToolErrorCode);
    expect(envelope.error.tool).toBe('geocodeLocation');
    expect(envelope.error.message).toContain('Atlantis');
  });

  it('maps weather history failures without inventing observations', () => {
    const envelope = toToolErrorEnvelope(
      'fetchWeatherHistory',
      new Error('SMHI metobs unavailable'),
    );

    expect(envelope.ok).toBe(false);
    expect(envelope.uncertainty).toBe(true);
    expect(envelope.error.code).toBe('WEATHER_HISTORY_FAILED');
    expect(envelope).not.toHaveProperty('observations');
    expect(envelope.error.message).toMatch(/unavailable|SMHI/i);
  });

  it('maps weather forecast failures without inventing forecast hours', () => {
    const envelope = toToolErrorEnvelope(
      'fetchWeatherForecast',
      new Error('SNOW1gv1 timeout'),
    );

    expect(envelope.ok).toBe(false);
    expect(envelope.error.code).toBe('WEATHER_FORECAST_FAILED');
    expect(envelope).not.toHaveProperty('hours');
    expect(envelope.inventWeatherForbidden).toBe(true);
  });
});

describe('isToolErrorEnvelope', () => {
  it('recognizes envelopes and rejects successful tool payloads', () => {
    const envelope = toToolErrorEnvelope(
      'geocodeLocation',
      new Error('Nominatim API error: 500'),
    );
    expect(isToolErrorEnvelope(envelope)).toBe(true);
    expect(
      isToolErrorEnvelope({
        lat: 59.3,
        lon: 18.0,
        canonicalName: 'Stockholm',
      }),
    ).toBe(false);
  });
});
