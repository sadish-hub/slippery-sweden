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

    lastToolResults: Array<{ toolName: string; result: unknown }> = [];
    lastError: string | undefined;

    async generate(prompt: string) {
      // Simulate tool calling: geocode then weather history + structured object
      if (this.tools?.geocodeLocation) {
        const locationMatch = prompt.match(/(?:for|coordinates for):\s*(.+?)(?:\.|$)/i);
        if (locationMatch) {
          const locationName = locationMatch[1].trim();
          const toolResults: Array<{ toolName: string; result: unknown }> = [];
          this.lastError = undefined;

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

            if (this.tools?.fetchRoadWeather) {
              const road = await this.tools.fetchRoadWeather.execute({
                lat: geo.lat,
                lon: geo.lon,
                radiusKm: 25,
              });
              toolResults.push({
                toolName: 'fetchRoadWeather',
                result: road,
              });
            }

            const object = {
              location: {
                name: geo.canonicalName ?? locationName,
                lat: geo.lat,
                lon: geo.lon,
              },
              assessment: {
                riskLevel: 'moderate',
                primaryCondition: 'slushy',
                reasoning: `Assessed ${locationName} using geocode + weather history + forecast + road weather`,
                confidence: 'medium',
              },
              advice: {
                footwear: 'Waterproof boots with good tread',
              },
              dataContext: {
                currentTemp: 0,
                tempRange24h: { min: -1, max: 1 },
                precipitation24h: 1,
                observationTime: new Date().toISOString(),
              },
            };

            this.lastToolResults = toolResults;
            return {
              text: JSON.stringify(object),
              object,
              toolResults,
            };
          } catch (error) {
            this.lastToolResults = toolResults;
            this.lastError =
              error instanceof Error ? error.message : String(error);
            throw error;
          }
        }
      }

      this.lastToolResults = [];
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
    const agent = agentService.getAgent() as {
      lastToolResults: Array<{ toolName: string }>;
    };

    expect(result.assessment.riskLevel).toBeDefined();
    expect(agent.lastToolResults.length).toBeGreaterThan(0);
    expect(agent.lastToolResults[0].toolName).toBe('geocodeLocation');
  });

  it('should call fetchWeatherHistory after geocoding', async () => {
    delete process.env.TRAFIKVERKET_API_KEY;
    mockGeocodeThenSmhi();

    const result = await agentService.assess('Stockholm');
    const agent = agentService.getAgent() as {
      lastToolResults: Array<{ toolName: string; result: unknown }>;
    };

    expect(agent.lastToolResults.map((t) => t.toolName)).toEqual([
      'geocodeLocation',
      'fetchWeatherHistory',
      'fetchWeatherForecast',
      'fetchRoadWeather',
    ]);
    const history = agent.lastToolResults[1]?.result as {
      observations: unknown[];
      attribution: string;
    };
    expect(history.observations.length).toBeGreaterThan(0);
    expect(history.attribution).toMatch(/SMHI/i);
    const forecast = agent.lastToolResults[2]?.result as {
      hours: unknown[];
      attribution: string;
    };
    expect(forecast.hours.length).toBeGreaterThan(0);
    expect(forecast.attribution).toMatch(/SMHI/i);
    expect(result.location.lat).toBeCloseTo(59.3293, 1);
    const road = agent.lastToolResults[3]?.result as {
      status: string;
      reason?: string;
    };
    expect(road.status).toBe('skipped');
    expect(road.reason).toMatch(/missing_api_key|not_configured/);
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

    expect(result1.location.lat).toBeCloseTo(59.3293, 1);
    expect(result2.location.lat).toBeCloseTo(57.7089, 1);
  });

  it('should surface geocoding errors from assess', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    });

    await expect(agentService.assess('InvalidLocation')).rejects.toThrow();
  });

  it('should respect rate limiting in geocoding tool', async () => {
    mockGeocodeThenSmhi();

    const start = Date.now();

    await agentService.assess('Stockholm');
    await agentService.assess('Göteborg');

    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThanOrEqual(1000);
  });

  it('should put geocoded coordinates on AssessmentResponse.location', async () => {
    mockGeocodeThenSmhi();

    const result = await agentService.assess('Stockholm');

    expect(result.location.lat).toBeCloseTo(59.3293, 1);
    expect(result.location.lon).toBeCloseTo(18.0686, 1);
    expect(result.location.name).toContain('Stockholm');
  });
});
