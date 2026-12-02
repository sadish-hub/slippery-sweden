import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roadWeatherOutputSchema } from '../common/schemas/weather.schemas';
import { RoadWeatherTool } from './road-weather.tool';

const API_URL = 'https://api.trafikinfo.trafikverket.se/v2/data.json';

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? 'OK' : 'Error',
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

/** Minimal Trafikverket WeatherMeasurePoint JSON payload (schema 2.1). */
const STOCKHOLM_MEASURE_POINT = {
  Id: '1401',
  Name: 'Stockholm E4',
  Geometry: { WGS84: 'POINT (18.0686 59.3293)' },
  Observation: {
    Sample: '2026-12-02T10:00:00.000Z',
    Air: { Temperature: { Value: -1.5 } },
    Surface: {
      Temperature: { Value: -3.2 },
      Ice: true,
      Snow: false,
      Water: false,
      Friction: { Value: 0.28 },
    },
  },
};

describe('RoadWeatherTool', () => {
  let tool: RoadWeatherTool;
  const originalKey = process.env.TRAFIKVERKET_API_KEY;

  beforeEach(() => {
    tool = new RoadWeatherTool();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.TRAFIKVERKET_API_KEY;
    } else {
      process.env.TRAFIKVERKET_API_KEY = originalKey;
    }
  });

  describe('when TRAFIKVERKET_API_KEY is absent', () => {
    it('returns structured skipped result without calling the API', async () => {
      delete process.env.TRAFIKVERKET_API_KEY;
      const fetchMock = vi.fn();
      global.fetch = fetchMock as unknown as typeof fetch;

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        radiusKm: 25,
      });

      const parsed = roadWeatherOutputSchema.parse(result);
      expect(parsed).toMatchObject({
        status: 'skipped',
        reason: 'missing_api_key',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('when TRAFIKVERKET_API_KEY is present', () => {
    beforeEach(() => {
      process.env.TRAFIKVERKET_API_KEY = 'test-trafikverket-key';
    });

    it('POSTs WeatherMeasurePoint XML query to Trafikverket data.json', async () => {
      global.fetch = vi.fn(async () =>
        jsonResponse({
          RESPONSE: {
            RESULT: [{ WeatherMeasurePoint: [STOCKHOLM_MEASURE_POINT] }],
          },
        }),
      ) as unknown as typeof fetch;

      await tool.execute({ lat: 59.3293, lon: 18.0686, radiusKm: 25 });

      const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(String(url)).toBe(API_URL);
      expect(init).toMatchObject({
        method: 'POST',
        headers: { 'Content-Type': 'text/xml' },
      });
      const body = String(init?.body ?? '');
      expect(body).toContain('authenticationkey="test-trafikverket-key"');
      expect(body).toContain('objecttype="WeatherMeasurePoint"');
      expect(body).toContain('namespace="Road.WeatherInfo"');
      expect(body).toContain('schemaversion="2.1"');
      expect(body).toContain('name="Geometry.WGS84"');
      expect(body).toContain('shape="box"');
    });

    it('returns ok output matching roadWeatherOutputSchema', async () => {
      global.fetch = vi.fn(async () =>
        jsonResponse({
          RESPONSE: {
            RESULT: [{ WeatherMeasurePoint: [STOCKHOLM_MEASURE_POINT] }],
          },
        }),
      ) as unknown as typeof fetch;

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        radiusKm: 25,
      });
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('ok');
      if (parsed.status === 'ok') {
        expect(parsed.attribution).toMatch(/Trafikverket/i);
        expect(parsed.stations[0]).toMatchObject({
          stationId: '1401',
          name: 'Stockholm E4',
          roadTemp: -3.2,
          airTemp: -1.5,
          friction: 0.28,
          surfaceCondition: 'ice',
        });
        expect(parsed.stations[0]?.observedAt).toBe(
          '2026-12-02T10:00:00.000Z',
        );
      }
    });

    it('returns unavailable when no stations are within radius', async () => {
      global.fetch = vi.fn(async () =>
        jsonResponse({
          RESPONSE: {
            RESULT: [{ WeatherMeasurePoint: [] }],
          },
        }),
      ) as unknown as typeof fetch;

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        radiusKm: 5,
      });
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed).toMatchObject({
        status: 'unavailable',
        reason: 'no_stations',
      });
    });

    it('returns unavailable on API error without throwing', async () => {
      global.fetch = vi.fn(async () =>
        jsonResponse({ ERROR: 'Unauthorized' }, false, 401),
      ) as unknown as typeof fetch;

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        radiusKm: 25,
      });
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed).toMatchObject({
        status: 'unavailable',
        reason: 'api_error',
      });
    });
  });

  describe('input validation', () => {
    it('throws on invalid coordinates', async () => {
      process.env.TRAFIKVERKET_API_KEY = 'test-key';
      await expect(
        tool.execute({ lat: 200, lon: 18, radiusKm: 10 }),
      ).rejects.toThrow();
    });
  });
});
