import { describe, expect, it } from 'vitest';
import {
  roadWeatherInputSchema,
  roadWeatherOutputSchema,
  weatherForecastInputSchema,
  weatherForecastOutputSchema,
  weatherHistoryInputSchema,
  weatherHistoryOutputSchema,
} from './weather.schemas';

describe('weatherHistoryInputSchema', () => {
  it('accepts lat, lon, and hoursBack', () => {
    const parsed = weatherHistoryInputSchema.parse({
      lat: 59.3293,
      lon: 18.0686,
      hoursBack: 24,
    });

    expect(parsed.hoursBack).toBe(24);
  });

  it('rejects missing hoursBack or out-of-range coordinates', () => {
    expect(() =>
      weatherHistoryInputSchema.parse({ lat: 59.3, lon: 18.0 }),
    ).toThrow();

    expect(() =>
      weatherHistoryInputSchema.parse({
        lat: 200,
        lon: 18.0,
        hoursBack: 24,
      }),
    ).toThrow();
  });
});

describe('weatherHistoryOutputSchema', () => {
  it('accepts observations with optional fields plus attribution', () => {
    const parsed = weatherHistoryOutputSchema.parse({
      observations: [
        {
          time: '2026-11-19T20:00:00Z',
          airTemp: -2.5,
          precipitation: 0.2,
          windSpeed: 3.1,
        },
        {
          time: '2026-11-19T21:00:00Z',
          airTemp: -3.0,
        },
      ],
      stationId: '97400',
      attribution: 'SMHI open data (CC BY 4.0 SE)',
    });

    expect(parsed.observations).toHaveLength(2);
    expect(parsed.stationId).toBe('97400');
  });

  it('rejects observations missing time', () => {
    expect(() =>
      weatherHistoryOutputSchema.parse({
        observations: [{ airTemp: -1 }],
        attribution: 'SMHI',
      }),
    ).toThrow();
  });
});

describe('weatherForecastInputSchema', () => {
  it('accepts lat and lon', () => {
    const parsed = weatherForecastInputSchema.parse({
      lat: 59.3293,
      lon: 18.0686,
    });

    expect(parsed.lat).toBeCloseTo(59.3293);
  });
});

describe('weatherForecastOutputSchema', () => {
  it('accepts hourly forecast points', () => {
    const parsed = weatherForecastOutputSchema.parse({
      hours: [
        {
          time: '2026-11-20T08:00:00Z',
          airTemp: -1.2,
          precipitation: 0,
          windSpeed: 2.4,
          condition: 'clear',
        },
      ],
      attribution: 'SMHI open data (CC BY 4.0 SE)',
    });

    expect(parsed.hours[0]?.condition).toBe('clear');
  });

  it('rejects empty hours array', () => {
    expect(() =>
      weatherForecastOutputSchema.parse({
        hours: [],
        attribution: 'SMHI',
      }),
    ).toThrow();
  });
});

describe('roadWeatherInputSchema', () => {
  it('accepts lat, lon, and radiusKm', () => {
    const parsed = roadWeatherInputSchema.parse({
      lat: 59.3293,
      lon: 18.0686,
      radiusKm: 25,
    });

    expect(parsed.radiusKm).toBe(25);
  });

  it('rejects non-positive radiusKm or out-of-range coordinates', () => {
    expect(() =>
      roadWeatherInputSchema.parse({
        lat: 59.3,
        lon: 18.0,
        radiusKm: 0,
      }),
    ).toThrow();

    expect(() =>
      roadWeatherInputSchema.parse({
        lat: 200,
        lon: 18.0,
        radiusKm: 10,
      }),
    ).toThrow();
  });
});

describe('roadWeatherOutputSchema', () => {
  it('accepts ok result with stations and attribution', () => {
    const parsed = roadWeatherOutputSchema.parse({
      status: 'ok',
      stations: [
        {
          stationId: '1401',
          name: 'Stockholm',
          lat: 59.33,
          lon: 18.07,
          distanceKm: 2.1,
          observedAt: '2026-12-02T10:00:00Z',
          roadTemp: -3.2,
          airTemp: -1.5,
          friction: 0.28,
          surfaceCondition: 'ice',
        },
      ],
      attribution: 'Data from Trafikverket Open API (WeatherMeasurePoint).',
    });

    expect(parsed.status).toBe('ok');
    if (parsed.status === 'ok') {
      expect(parsed.stations[0]?.friction).toBeCloseTo(0.28);
    }
  });

  it('accepts skipped result when API key is missing', () => {
    const parsed = roadWeatherOutputSchema.parse({
      status: 'skipped',
      reason: 'missing_api_key',
      message: 'TRAFIKVERKET_API_KEY is not set; road weather skipped.',
    });

    expect(parsed.status).toBe('skipped');
  });

  it('accepts unavailable result when no stations are nearby', () => {
    const parsed = roadWeatherOutputSchema.parse({
      status: 'unavailable',
      reason: 'no_stations',
      message: 'No road weather stations within radius.',
    });

    expect(parsed.status).toBe('unavailable');
  });

  it('rejects ok result with empty stations', () => {
    expect(() =>
      roadWeatherOutputSchema.parse({
        status: 'ok',
        stations: [],
        attribution: 'Trafikverket',
      }),
    ).toThrow();
  });
});
