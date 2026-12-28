import { describe, expect, it } from 'vitest';
import { toToolErrorEnvelope } from './tool-error-envelope';
import { uncertaintyFlagsFromToolResults } from './uncertainty-from-tools';

describe('uncertaintyFlagsFromToolResults', () => {
  it('reads the error envelope inside a native Mastra tool-result chunk', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [{
        type: 'tool-result',
        payload: {
          toolName: 'fetchWeatherForecast',
          result: toToolErrorEnvelope('fetchWeatherForecast', new Error('SMHI 404')),
        },
      }],
    });
    expect(flags.weatherFailed).toBe(true);
  });

  it('flags geocode failure from tool error envelopes', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [
        {
          toolName: 'geocodeLocation',
          result: toToolErrorEnvelope(
            'geocodeLocation',
            new Error('Location not found'),
          ),
        },
      ],
    });

    expect(flags.geocodeFailed).toBe(true);
    expect(flags.weatherFailed).toBeFalsy();
  });

  it('flags weather failure from history or forecast envelopes', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [
        {
          toolName: 'fetchWeatherHistory',
          result: toToolErrorEnvelope(
            'fetchWeatherHistory',
            new Error('SMHI down'),
          ),
        },
      ],
    });

    expect(flags.weatherFailed).toBe(true);
  });

  it('returns empty flags when tools succeeded', () => {
    const flags = uncertaintyFlagsFromToolResults({
      toolResults: [
        {
          toolName: 'geocodeLocation',
          result: { lat: 59.3, lon: 18.0, canonicalName: 'Stockholm' },
        },
      ],
    });

    expect(flags).toEqual({});
  });
});
