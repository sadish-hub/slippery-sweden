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
      if (url.endsWith('/parameter/1.json')) {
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
    it('supplies only the latest complete observed day, not older extremes', async () => {
      const samples = (values: number[]) => ({
        value: values.map((value, i) => ({
          date: FIXTURE_LAST_OBS_MS - (24 - i) * 3_600_000,
          value: String(value),
        })),
      });
      const temperatures = samples([0.6, 3.9, ...Array(22).fill(4.6), 4.3]);
      const rain = samples([12, 0.1, 0.2, 0.3, ...Array(21).fill(0)]);
      global.fetch = vi.fn(async (input) => {
        const url = String(input);
        if (url.endsWith('/parameter/1.json')) return jsonResponse(stations);
        if (url.includes('/parameter/7/')) return jsonResponse(rain);
        return jsonResponse(temperatures);
      }) as unknown as typeof fetch;

      const history = await tool.execute({ lat: 59.33, lon: 18.07, hoursBack: 27 });
      expect(history.observed24h).toEqual({
        currentTemp: 4.3,
        observationTime: new Date(FIXTURE_LAST_OBS_MS).toISOString(),
        tempRange24h: { min: 3.9, max: 4.6 },
        precipitation24h: 0.6,
      });
      rain.value.splice(5, 1);
      const incomplete = await tool.execute({ lat: 59.33, lon: 18.07, hoursBack: 27 });
      expect(incomplete.observed24h).toBeUndefined();
    });

    it('retains local temperatures and identifies the nearby gauge when precipitation is absent', async () => {
      const gauge = { id: 123, name: 'Nearby', latitude: 59.6, longitude: 18.07, active: true };
      const stale = { value: [{ date: FIXTURE_LAST_OBS_MS - 48 * 3_600_000, value: '2' }] };
      let gaugeReadings = precip;
      global.fetch = vi.fn(async (input) => {
        const url = String(input);
        if (url.endsWith('/parameter/1.json')) return jsonResponse(stations);
        if (url.endsWith('/parameter/7.json')) return jsonResponse({ station: [gauge] });
        if (url.includes('/parameter/1/station/98230/')) return jsonResponse(airTemp);
        if (url.includes('/parameter/7/station/98230/')) return jsonResponse(stale);
        if (url.includes('/parameter/7/station/123/')) return jsonResponse(gaugeReadings);
        return jsonResponse({}, false, 404);
      }) as unknown as typeof fetch;
      const request = { lat: 59.33, lon: 18.07, hoursBack: 24 };
      const history = await tool.execute(request);
      expect(history.stationId).toBe('98230');
      expect(history.precipitationProxy).toMatchObject({ stationId: '123', name: 'Nearby' });
      expect(history.precipitationProxy?.distanceKm).toBeCloseTo(30, 0);
      expect(history.observations.some((row) => row.airTemp != null && row.precipitation === 0)).toBe(true);

      gauge.latitude = 62;
      const distant = await tool.execute(request);
      expect(distant.precipitationProxy).toBeUndefined();
      expect(distant.observations.every((row) => row.precipitation === undefined)).toBe(true);

      gauge.latitude = 59.6;
      gaugeReadings = stale;
      expect((await tool.execute(request)).precipitationProxy).toBeUndefined();
    });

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

      // Inclusive Date.now()-relative window: samples at T-2h, T-1h, and T.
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
        if (url.endsWith('/parameter/1.json')) {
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
        if (url.endsWith('/parameter/1.json')) {
          return jsonResponse(stations);
        }
        if (url.includes('/parameter/1/station/')) {
          return jsonResponse(airTemp);
        }
        if (url.includes('/parameter/7/station/')) {
          return jsonResponse(precip);
        }
        // Wind (parameter 4) unavailable at this station.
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
