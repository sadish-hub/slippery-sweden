import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weatherForecastOutputSchema } from '../common/schemas/weather.schemas';
import { WeatherForecastTool } from './weather-forecast.tool';

const fixturesDir = resolve(__dirname, '../../test/fixtures/smhi');

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(fixturesDir, name), 'utf8')) as T;
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    statusText: ok ? 'OK' : 'Error',
    json: async () => body,
  };
}

/** First hour in forecast-point-stockholm.json */
const FIXTURE_FIRST_HOUR_MS = Date.parse('2026-12-02T11:00:00Z');

describe('WeatherForecastTool', () => {
  let tool: WeatherForecastTool;
  const forecastPoint = loadFixture('forecast-point-stockholm.json');

  beforeEach(() => {
    tool = new WeatherForecastTool();
    vi.restoreAllMocks();
    vi.useFakeTimers();
    // Anchor "now" at the first fixture hour so the 24h window is deterministic.
    vi.setSystemTime(new Date(FIXTURE_FIRST_HOUR_MS));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function mockHappyPathFetch() {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/category/snow1g/') && url.includes('/data.json')) {
        return jsonResponse(forecastPoint);
      }
      return jsonResponse({}, false, 404);
    }) as unknown as typeof fetch;
  }

  describe('input validation', () => {
    it('throws on invalid coordinates', async () => {
      await expect(tool.execute({ lat: 200, lon: 18 })).rejects.toThrow();
      await expect(tool.execute({ lat: 59.3, lon: 999 })).rejects.toThrow();
    });
  });

  describe('execute', () => {
    it('limits Nominatim coordinates to the six decimals SMHI accepts', async () => {
      mockHappyPathFetch();
      await tool.execute({ lat: 59.3251172, lon: 18.0710938 });
      expect(String(vi.mocked(global.fetch).mock.calls[0]?.[0])).toContain(
        '/lon/18.071094/lat/59.325117/data.json',
      );
    });

    it('requests the SMHI SNOW1gv1 point forecast endpoint', async () => {
      mockHappyPathFetch();

      await tool.execute({ lat: 59.3293, lon: 18.0686 });

      const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
        'https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/18.0686/lat/59.3293/data.json',
      );
    });

    it('returns output matching weatherForecastOutputSchema', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({ lat: 59.3293, lon: 18.0686 });
      const parsed = weatherForecastOutputSchema.parse(result);

      expect(parsed.hours.length).toBeGreaterThan(0);
      expect(parsed.attribution).toMatch(/SMHI/i);
      expect(parsed.hours[0]).toMatchObject({
        time: '2026-12-02T11:00:00Z',
        airTemp: -1.2,
        precipitation: 0,
        windSpeed: 2.4,
        condition: 'clear',
      });
    });

    it('maps precipitation, wind, and weather symbol conditions', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({ lat: 59.3293, lon: 18.0686 });

      expect(result.hours.map((h) => h.condition)).toEqual([
        'clear',
        'nearly_clear',
        'light_rain',
        'light_snow',
        'overcast',
        'clear',
      ]);
      expect(result.hours[2]?.precipitation).toBeCloseTo(1.1);
      // Missing-value sentinel 9999 for wind is omitted.
      expect(result.hours[5]?.windSpeed).toBeUndefined();
      expect(result.hours[5]?.airTemp).toBeCloseTo(-2.0);
    });

    it('keeps forecast hours within the next 24 hours from now', async () => {
      const extended = {
        ...forecastPoint,
        timeSeries: [
          ...forecastPoint.timeSeries,
          {
            time: '2026-12-04T11:00:00Z',
            intervalParametersStartTime: '2026-12-04T10:00:00Z',
            data: {
              air_temperature: 3,
              wind_speed: 1,
              precipitation_amount_mean: 0,
              symbol_code: 1,
            },
          },
        ],
      };

      global.fetch = vi.fn(async () =>
        jsonResponse(extended),
      ) as unknown as typeof fetch;

      const result = await tool.execute({ lat: 59.3293, lon: 18.0686 });

      expect(result.hours).toHaveLength(6);
      expect(
        result.hours.every(
          (h) => Date.parse(h.time) <= FIXTURE_FIRST_HOUR_MS + 24 * 60 * 60 * 1000,
        ),
      ).toBe(true);
    });
  });

  describe('error handling', () => {
    it('recovers from one temporary 503 without repeating the agent tool call', async () => {
      global.fetch = vi.fn()
        .mockResolvedValueOnce(jsonResponse({}, false, 503))
        .mockResolvedValueOnce(jsonResponse(forecastPoint));
      const result = tool.execute({ lat: 67.85, lon: 20.31 });
      await vi.runAllTimersAsync();
      expect((await result).hours).toHaveLength(6);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('surfaces a persistent 503 after one retry and never retries a 404', async () => {
      for (const status of [503, 404]) {
        global.fetch = vi.fn().mockResolvedValue(jsonResponse({}, false, status));
        const failure = expect(tool.execute({ lat: 67.85, lon: 20.31 })).rejects.toThrow(String(status));
        await vi.runAllTimersAsync();
        await failure;
        expect(global.fetch).toHaveBeenCalledTimes(status === 503 ? 2 : 1);
      }
    });

    it('throws when SMHI forecast request fails', async () => {
      global.fetch = vi.fn().mockResolvedValue(
        jsonResponse({}, false, 500),
      ) as unknown as typeof fetch;

      await expect(
        tool.execute({ lat: 59.3293, lon: 18.0686 }),
      ).rejects.toThrow(/SMHI/i);
    });

    it('throws on network failure', async () => {
      global.fetch = vi.fn().mockRejectedValue(
        new Error('connection reset'),
      ) as unknown as typeof fetch;

      await expect(
        tool.execute({ lat: 59.3293, lon: 18.0686 }),
      ).rejects.toThrow(/SMHI.*network/i);
    });

    it('throws when forecast series is empty after filtering', async () => {
      global.fetch = vi.fn().mockResolvedValue(
        jsonResponse({
          ...forecastPoint,
          timeSeries: [],
        }),
      ) as unknown as typeof fetch;

      await expect(
        tool.execute({ lat: 59.3293, lon: 18.0686 }),
      ).rejects.toThrow(/no forecast/i);
    });
  });
});
