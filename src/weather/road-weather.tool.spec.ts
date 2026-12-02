import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { roadWeatherOutputSchema } from '../common/schemas/weather.schemas';
import { RoadWeatherTool } from './road-weather.tool';

const fixturesDir = resolve(__dirname, '../../test/fixtures/trafikverket');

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

describe('RoadWeatherTool', () => {
  const measurePoints = loadFixture('weather-measurepoints-stockholm.json');
  const stockholm = { lat: 59.3293, lon: 18.0686, radiusKm: 25 };

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.TRAFIKVERKET_API_KEY;
  });

  describe('when TRAFIKVERKET_API_KEY is missing', () => {
    it('returns a clear not_configured skipped result instead of throwing', async () => {
      delete process.env.TRAFIKVERKET_API_KEY;
      const tool = new RoadWeatherTool();
      global.fetch = vi.fn() as unknown as typeof fetch;

      const result = await tool.execute(stockholm);
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('skipped');
      expect(parsed.reason).toBe('not_configured');
      expect(parsed.stations).toEqual([]);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('reads the key from ConfigService when env is unset', async () => {
      delete process.env.TRAFIKVERKET_API_KEY;
      const configService = {
        get: vi.fn((key: string) =>
          key === 'TRAFIKVERKET_API_KEY' ? 'config-tv-key' : undefined,
        ),
      };
      const tool = new RoadWeatherTool(configService as never);
      global.fetch = vi.fn(async () =>
        jsonResponse(measurePoints),
      ) as unknown as typeof fetch;

      const result = await tool.execute(stockholm);
      expect(result.status).toBe('ok');
      expect(configService.get).toHaveBeenCalledWith('TRAFIKVERKET_API_KEY');
      const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
      const body = String(fetchMock.mock.calls[0]?.[1]?.body ?? '');
      expect(body).toContain('authenticationkey="config-tv-key"');
    });
  });

  describe('when API key is present', () => {
    let tool: RoadWeatherTool;

    beforeEach(() => {
      process.env.TRAFIKVERKET_API_KEY = 'test-tv-key';
      tool = new RoadWeatherTool();
      vi.restoreAllMocks();
    });

    function mockHappyPathFetch() {
      global.fetch = vi.fn(async () =>
        jsonResponse(measurePoints),
      ) as unknown as typeof fetch;
    }

    it('throws on invalid input coordinates or radius', async () => {
      await expect(
        tool.execute({ lat: 200, lon: 18, radiusKm: 10 }),
      ).rejects.toThrow();

      await expect(
        tool.execute({ lat: 59.3, lon: 18, radiusKm: 0 }),
      ).rejects.toThrow();
    });

    it('POSTs an XML WeatherMeasurePoint query to Trafikverket data.json', async () => {
      mockHappyPathFetch();

      await tool.execute(stockholm);

      const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(String(url)).toBe(
        'https://api.trafikinfo.trafikverket.se/v2/data.json',
      );
      expect(init).toMatchObject({
        method: 'POST',
        headers: { 'Content-Type': 'text/xml' },
      });
      const body = String(init?.body ?? '');
      expect(body).toContain('authenticationkey="test-tv-key"');
      expect(body).toContain('objecttype="WeatherMeasurePoint"');
      expect(body).toContain('namespace="Road.WeatherInfo"');
      expect(body).toContain('schemaversion="2.1"');
      expect(body).toContain('Geometry.WGS84');
      expect(body).toContain('shape="box"');
    });

    it('returns stations within radius matching roadWeatherOutputSchema', async () => {
      mockHappyPathFetch();

      const result = await tool.execute(stockholm);
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('ok');
      expect(parsed.attribution).toMatch(/Trafikverket/i);
      expect(parsed.stations.length).toBeGreaterThan(0);
      expect(
        parsed.stations.every((s) => (s.distanceKm ?? 0) <= stockholm.radiusKm),
      ).toBe(true);
      expect(parsed.stations.map((s) => s.stationId)).not.toContain(
        'SE_FarAway',
      );

      const solna = parsed.stations.find((s) => s.stationId === 'SE_E4_Solna');
      expect(solna).toMatchObject({
        name: 'E4 Solna',
        surfaceTemp: -2.8,
        airTemp: -1.4,
        surfaceCondition: 'ice',
      });
    });

    it('returns unavailable when the API responds with an error', async () => {
      global.fetch = vi.fn(async () =>
        jsonResponse(
          {
            RESPONSE: {
              RESULT: [
                {
                  ERROR: {
                    SOURCE: 'securitymanager',
                    MESSAGE: 'Unauthorized',
                  },
                },
              ],
            },
          },
          false,
          401,
        ),
      ) as unknown as typeof fetch;

      const result = await tool.execute(stockholm);
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('unavailable');
      expect(parsed.reason).toMatch(/401|api_error/i);
      expect(parsed.stations).toEqual([]);
    });

    it('returns unavailable when the network fails', async () => {
      global.fetch = vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }) as unknown as typeof fetch;

      const result = await tool.execute(stockholm);
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('unavailable');
      expect(parsed.reason).toMatch(/network|ECONNREFUSED/i);
      expect(parsed.stations).toEqual([]);
    });

    it('returns ok with empty stations when none are within radius', async () => {
      mockHappyPathFetch();

      const result = await tool.execute({
        lat: 55.6,
        lon: 13.0,
        radiusKm: 5,
      });
      const parsed = roadWeatherOutputSchema.parse(result);

      expect(parsed.status).toBe('ok');
      expect(parsed.stations).toEqual([]);
      expect(parsed.attribution).toMatch(/Trafikverket/i);
    });
  });
});
