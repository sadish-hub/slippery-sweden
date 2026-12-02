import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weatherHistoryOutputSchema } from '../common/schemas/weather.schemas';
import { WeatherHistoryTool } from './weather-history.tool';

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

/** Last observation timestamp in the SMHI day fixtures (ms). */
const FIXTURE_LAST_OBS_MS = 1731992400000;

describe('WeatherHistoryTool', () => {
  let tool: WeatherHistoryTool;
  const stations = loadFixture('stations-parameter-1.json');
  const airTemp = loadFixture('air-temp-latest-day.json');
  const precip = loadFixture('precip-latest-day.json');
  const wind = loadFixture('wind-latest-day.json');

  beforeEach(() => {
    tool = new WeatherHistoryTool();
    vi.restoreAllMocks();
    vi.useFakeTimers();
    // Anchor "now" at the last fixture sample so hoursBack filtering is deterministic.
    vi.setSystemTime(new Date(FIXTURE_LAST_OBS_MS));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function mockHappyPathFetch() {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      // Station catalogues (per parameter — tool picks nearest per series).
      if (/\/parameter\/[147]\.json$/.test(url)) {
        return jsonResponse(stations);
      }
      if (url.includes('/parameter/1/station/') && url.includes('/data.json')) {
        return jsonResponse(airTemp);
      }
      if (url.includes('/parameter/7/station/') && url.includes('/data.json')) {
        return jsonResponse(precip);
      }
      if (url.includes('/parameter/4/station/') && url.includes('/data.json')) {
        return jsonResponse(wind);
      }
      return jsonResponse({}, false, 404);
    }) as unknown as typeof fetch;
  }

  describe('input validation', () => {
    it('throws on invalid coordinates or hoursBack', async () => {
      await expect(
        tool.execute({ lat: 200, lon: 18, hoursBack: 24 }),
      ).rejects.toThrow();

      await expect(
        tool.execute({ lat: 59.3, lon: 18, hoursBack: 0 }),
      ).rejects.toThrow();
    });
  });

  describe('execute', () => {
    it('returns output matching weatherHistoryOutputSchema', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        hoursBack: 24,
      });

      const parsed = weatherHistoryOutputSchema.parse(result);
      expect(parsed.observations.length).toBeGreaterThan(0);
      expect(parsed.attribution).toMatch(/SMHI/i);
      expect(parsed.stationId).toBe('98230');
      expect(parsed.observations[0]).toMatchObject({
        time: expect.any(String),
      });
    });

    it('selects the nearest active station to the given coordinates', async () => {
      mockHappyPathFetch();

      await tool.execute({ lat: 59.3293, lon: 18.0686, hoursBack: 6 });

      const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
      const dataUrls = fetchMock.mock.calls
        .map((call) => String(call[0]))
        .filter((url) => url.includes('/station/') && url.includes('/data.json'));

      expect(dataUrls.length).toBeGreaterThan(0);
      expect(dataUrls.every((url) => url.includes('/station/98230/'))).toBe(true);
    });

    it('merges air temperature, precipitation, and wind by timestamp', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        hoursBack: 24,
      });

      const withAllFields = result.observations.find(
        (obs) =>
          obs.airTemp !== undefined &&
          obs.precipitation !== undefined &&
          obs.windSpeed !== undefined,
      );

      expect(withAllFields).toBeDefined();
      expect(withAllFields?.airTemp).toBeCloseTo(1.2);
      expect(withAllFields?.precipitation).toBeCloseTo(0);
      expect(withAllFields?.windSpeed).toBeCloseTo(2.1);
    });

    it('filters observations to the requested hoursBack window', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        hoursBack: 2,
      });

      // Fixture ends at FIXTURE_LAST_OBS_MS; 2h window keeps samples at T-2h, T-1h, T.
      expect(result.observations).toHaveLength(3);
      expect(result.observations.map((o) => o.airTemp)).toEqual([-0.4, -1.1, -1.5]);
    });
  });

  describe('error handling', () => {
    it('throws when SMHI station catalog request fails', async () => {
      global.fetch = vi.fn().mockResolvedValue(
        jsonResponse({}, false, 500),
      ) as unknown as typeof fetch;

      await expect(
        tool.execute({ lat: 59.3293, lon: 18.0686, hoursBack: 24 }),
      ).rejects.toThrow(/SMHI/i);
    });

    it('throws when observation series is empty after filtering', async () => {
      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (/\/parameter\/[147]\.json$/.test(url)) {
          return jsonResponse(stations);
        }
        if (url.includes('/data.json')) {
          return jsonResponse({ value: [] });
        }
        return jsonResponse({}, false, 404);
      }) as unknown as typeof fetch;

      await expect(
        tool.execute({ lat: 59.3293, lon: 18.0686, hoursBack: 24 }),
      ).rejects.toThrow(/no observations/i);
    });

    it('tolerates missing optional parameter series (e.g. wind 404)', async () => {
      global.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/parameter/1.json') || url.endsWith('/parameter/7.json')) {
          return jsonResponse(stations);
        }
        if (url.endsWith('/parameter/4.json')) {
          return jsonResponse({}, false, 404);
        }
        if (url.includes('/parameter/1/station/')) {
          return jsonResponse(airTemp);
        }
        if (url.includes('/parameter/7/station/')) {
          return jsonResponse(precip);
        }
        return jsonResponse({}, false, 404);
      }) as unknown as typeof fetch;

      const result = await tool.execute({
        lat: 59.3293,
        lon: 18.0686,
        hoursBack: 24,
      });

      expect(result.observations.some((o) => o.airTemp !== undefined)).toBe(true);
      expect(result.observations.every((o) => o.windSpeed === undefined)).toBe(true);
      weatherHistoryOutputSchema.parse(result);
    });
  });

  describe('thaw-refreeze fixture', () => {
    it('hand-labeled fixture validates against weatherHistoryOutputSchema', () => {
      const fixture = loadFixture<{
        observations: unknown[];
        stationId: string;
        attribution: string;
        label: string;
      }>('thaw-refreeze-history.json');

      const parsed = weatherHistoryOutputSchema.parse({
        observations: fixture.observations,
        stationId: fixture.stationId,
        attribution: fixture.attribution,
      });

      expect(fixture.label).toBe('thaw_refreeze');
      expect(parsed.observations.some((o) => (o.airTemp ?? 0) > 0)).toBe(true);
      expect(parsed.observations.some((o) => (o.airTemp ?? 0) < 0)).toBe(true);
    });
  });
});
