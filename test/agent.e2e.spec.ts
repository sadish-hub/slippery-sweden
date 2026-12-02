import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentService } from '../src/agent/agent.service';

// Mock the fetch for geocoding / SMHI tools
global.fetch = vi.fn();

// Mock the Mastra Agent with proper constructor and tool calling
vi.mock('@mastra/core/agent', () => ({
  Agent: class MockAgent {
    id: string;
    name: string;
    model: string;
    instructions: string;
    tools: any;

    constructor(config: any) {
      this.id = config.id;
      this.name = config.name;
      this.model = config.model;
      this.instructions = config.instructions;
      this.tools = config.tools;
    }

    async generate(prompt: string) {
      // Simulate tool calling: geocode then weather history
      if (this.tools?.geocodeLocation) {
        const locationMatch = prompt.match(/(?:for|coordinates for):\s*(.+)/i);
        if (locationMatch) {
          const locationName = locationMatch[1].trim();
          const toolResults: Array<{ toolName: string; result: unknown }> = [];

          try {
            const geo = await this.tools.geocodeLocation.execute({ locationName });
            toolResults.push({ toolName: 'geocodeLocation', result: geo });

            if (this.tools?.fetchWeatherHistory) {
              const history = await this.tools.fetchWeatherHistory.execute({
                lat: geo.lat,
                lon: geo.lon,
                hoursBack: 24,
              });
              toolResults.push({
                toolName: 'fetchWeatherHistory',
                result: history,
              });
            }

            if (this.tools?.fetchWeatherForecast) {
              const forecast = await this.tools.fetchWeatherForecast.execute({
                lat: geo.lat,
                lon: geo.lon,
              });
              toolResults.push({
                toolName: 'fetchWeatherForecast',
                result: forecast,
              });
            }

            return {
              text: `Assessed ${locationName} using geocode + weather history + forecast`,
              toolResults,
            };
          } catch (error) {
            return {
              text: `Could not assess ${locationName}`,
              error: error instanceof Error ? error.message : String(error),
              toolResults,
            };
          }
        }
      }

      return {
        text: 'Mocked response',
        toolResults: [],
      };
    }
  },
}));

describe('AgentService E2E', () => {
  let agentService: AgentService;

  beforeEach(() => {
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    agentService = new AgentService();

    (global.fetch as any).mockReset();
  });

  const nominatimStockholm = {
    ok: true,
    json: async () => [
      {
        lat: '59.3293',
        lon: '18.0686',
        display_name: 'Stockholm, Stockholms län, Sweden',
        address: { country: 'Sweden' },
      },
    ],
  };

  const smhiStationCatalogue = {
    ok: true,
    json: async () => ({
      station: [
        {
          id: 98210,
          key: '98210',
          name: 'Stockholm',
          latitude: 59.34,
          longitude: 18.06,
          active: true,
        },
      ],
    }),
  };

  const now = Date.now();
  const smhiObsSeries = {
    ok: true,
    json: async () => ({
      station: { key: '98210', name: 'Stockholm' },
      value: [
        { date: now - 2 * 60 * 60 * 1000, value: '1.2', quality: 'G' },
        { date: now - 1 * 60 * 60 * 1000, value: '-0.5', quality: 'G' },
      ],
    }),
  };

  const smhiForecastPoint = {
    ok: true,
    json: async () => ({
      timeSeries: [
        {
          time: new Date(now + 1 * 60 * 60 * 1000).toISOString(),
          data: {
            air_temperature: -1.2,
            wind_speed: 2.4,
            precipitation_amount_mean: 0,
            symbol_code: 1,
          },
        },
        {
          time: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
          data: {
            air_temperature: -0.8,
            wind_speed: 3.1,
            precipitation_amount_mean: 0.2,
            symbol_code: 2,
          },
        },
      ],
    }),
  };

  function mockGeocodeThenSmhi() {
    (global.fetch as any).mockImplementation(async (url: string) => {
      const href = String(url);
      if (href.includes('nominatim.openstreetmap.org')) {
        return nominatimStockholm;
      }
      if (href.includes('opendata-download-metfcst.smhi.se')) {
        return smhiForecastPoint;
      }
      if (href.includes('/parameter/1.json')) {
        return smhiStationCatalogue;
      }
      if (href.includes('/data.json')) {
        return smhiObsSeries;
      }
      return { ok: false, status: 404, statusText: 'Not Found' };
    });
  }

  it('should use geocoding tool when assessing location', async () => {
    mockGeocodeThenSmhi();

    const result = await agentService.assess('Stockholm');

    expect(result).toBeDefined();
    expect(result.toolResults).toBeDefined();
    expect(result.toolResults?.length).toBeGreaterThan(0);
    expect(result.toolResults?.[0].toolName).toBe('geocodeLocation');
  });

  it('should call fetchWeatherHistory after geocoding', async () => {
    mockGeocodeThenSmhi();

    const result = await agentService.assess('Stockholm');

    expect(result.toolResults?.map((t: { toolName: string }) => t.toolName)).toEqual([
      'geocodeLocation',
      'fetchWeatherHistory',
      'fetchWeatherForecast',
    ]);
    const history = result.toolResults?.[1]?.result as {
      observations: unknown[];
      attribution: string;
    };
    expect(history.observations.length).toBeGreaterThan(0);
    expect(history.attribution).toMatch(/SMHI/i);
    const forecast = result.toolResults?.[2]?.result as {
      hours: unknown[];
      attribution: string;
    };
    expect(forecast.hours.length).toBeGreaterThan(0);
    expect(forecast.attribution).toMatch(/SMHI/i);
  });

  it('should handle multiple locations in sequence', async () => {
    let nominatimCalls = 0;
    (global.fetch as any).mockImplementation(async (url: string) => {
      const href = String(url);
      if (href.includes('nominatim.openstreetmap.org')) {
        nominatimCalls += 1;
        if (nominatimCalls === 1) {
          return {
            ok: true,
            json: async () => [
              {
                lat: '59.3293',
                lon: '18.0686',
                display_name: 'Stockholm, Sweden',
              },
            ],
          };
        }
        return {
          ok: true,
          json: async () => [
            {
              lat: '57.7089',
              lon: '11.9746',
              display_name: 'Göteborg, Sweden',
            },
          ],
        };
      }
      if (href.includes('opendata-download-metfcst.smhi.se')) {
        return smhiForecastPoint;
      }
      if (href.includes('/parameter/1.json')) {
        return smhiStationCatalogue;
      }
      if (href.includes('/data.json')) {
        return smhiObsSeries;
      }
      return { ok: false, status: 404, statusText: 'Not Found' };
    });

    const result1 = await agentService.assess('Stockholm');
    const result2 = await agentService.assess('Göteborg');

    expect(result1.toolResults?.[0].result.lat).toBeCloseTo(59.3293, 1);
    expect(result2.toolResults?.[0].result.lat).toBeCloseTo(57.7089, 1);
  });

  it('should handle geocoding errors gracefully', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    });

    const result = await agentService.assess('InvalidLocation');

    expect(result).toBeDefined();
    expect(result.error || result.text).toBeDefined();
  });

  it('should respect rate limiting in geocoding tool', async () => {
    mockGeocodeThenSmhi();

    const start = Date.now();

    await agentService.assess('Stockholm');
    await agentService.assess('Göteborg');

    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThanOrEqual(1000);
  });

  it('should extract coordinates from tool results', async () => {
    mockGeocodeThenSmhi();

    const result = await agentService.assess('Stockholm');

    const coords = result.toolResults?.[0]?.result;
    expect(coords).toBeDefined();
    expect(coords.lat).toBeCloseTo(59.3293, 1);
    expect(coords.lon).toBeCloseTo(18.0686, 1);
    expect(coords.canonicalName).toContain('Stockholm');
  });
});
