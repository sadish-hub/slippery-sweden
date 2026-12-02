import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AppLoggerService } from '../common/observability/app-logger.service';
import { runWithContext } from '../common/observability/run-context';
import { AgentService } from './agent.service';

// Mock the Mastra Agent with proper constructor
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

    async generate() {
      return {
        text: 'Mocked agent response',
        toolCalls: []
      };
    }
  }
}));

describe('AgentService', () => {
  let agentService: AgentService;

  beforeEach(() => {
    // Mock environment
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    agentService = new AgentService();
  });

  describe('initialization', () => {
    it('should initialize agent with correct configuration', () => {
      const agent = agentService.getAgent();
      
      expect(agent.id).toBe('slipperinessAgent');
      expect(agent.name).toBe('Swedish Winter Slipperiness Predictor');
      expect(agent.model).toContain('google/');
    });

    it('should use GEMINI_MODEL from environment', () => {
      process.env.GEMINI_MODEL = 'gemini-custom-model';
      const service = new AgentService();
      const agent = service.getAgent();
      
      expect(agent.model).toContain('gemini-custom-model');
    });

    it('should include geocodeLocation tool', () => {
      const agent = agentService.getAgent();
      
      expect(agent.tools).toHaveProperty('geocodeLocation');
      expect(agent.tools.geocodeLocation).toHaveProperty('description');
      expect(agent.tools.geocodeLocation).toHaveProperty('parameters');
      expect(agent.tools.geocodeLocation).toHaveProperty('execute');
    });

    it('should include fetchWeatherHistory tool', () => {
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchWeatherHistory');
      expect(agent.tools.fetchWeatherHistory).toHaveProperty('description');
      expect(agent.tools.fetchWeatherHistory).toHaveProperty('parameters');
      expect(agent.tools.fetchWeatherHistory).toHaveProperty('execute');
    });

    it('should include fetchWeatherForecast tool', () => {
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchWeatherForecast');
      expect(agent.tools.fetchWeatherForecast).toHaveProperty('description');
      expect(agent.tools.fetchWeatherForecast).toHaveProperty('parameters');
      expect(agent.tools.fetchWeatherForecast).toHaveProperty('execute');
    });

    it('should include fetchRoadWeather tool', () => {
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchRoadWeather');
      expect(agent.tools.fetchRoadWeather).toHaveProperty('description');
      expect(agent.tools.fetchRoadWeather).toHaveProperty('parameters');
      expect(agent.tools.fetchRoadWeather).toHaveProperty('execute');
    });

    it('should instruct geocode then history then forecast before assessing', () => {
      const agent = agentService.getAgent();

      expect(agent.instructions).toMatch(/geocodeLocation/i);
      expect(agent.instructions).toMatch(/fetchWeatherHistory/i);
      expect(agent.instructions).toMatch(/fetchWeatherForecast/i);
      expect(agent.instructions).toMatch(/fetchRoadWeather/i);
      expect(agent.instructions).toMatch(
        /skipped|unavailable|SMHI/i,
      );
      const lower = agent.instructions.toLowerCase();
      const geocodeIdx = lower.indexOf('geocode');
      const historyIdx = lower.indexOf('fetchweatherhistory');
      const forecastIdx = lower.indexOf('fetchweatherforecast');
      const roadIdx = lower.indexOf('fetchroadweather');
      expect(geocodeIdx).toBeGreaterThanOrEqual(0);
      expect(historyIdx).toBeGreaterThan(geocodeIdx);
      expect(forecastIdx).toBeGreaterThan(historyIdx);
      expect(roadIdx).toBeGreaterThan(geocodeIdx);
    });

    it('routes fetchWeatherHistory execute through injected WeatherHistoryTool', async () => {
      const execute = vi.fn().mockResolvedValue({
        observations: [{ time: '2026-01-01T00:00:00.000Z', airTemp: -1 }],
        stationId: '98210',
        attribution: 'SMHI',
      });
      const weatherHistoryTool = { execute } as never;
      const service = new AgentService(undefined, undefined, weatherHistoryTool);
      const agent = service.getAgent();

      await (
        agent.tools as {
          fetchWeatherHistory: { execute: (input: unknown) => Promise<unknown> };
        }
      ).fetchWeatherHistory.execute({
        lat: 59.33,
        lon: 18.07,
        hoursBack: 24,
      });

      expect(execute).toHaveBeenCalledWith({
        lat: 59.33,
        lon: 18.07,
        hoursBack: 24,
      });
    });

    it('routes fetchWeatherForecast execute through injected WeatherForecastTool', async () => {
      const execute = vi.fn().mockResolvedValue({
        hours: [{ time: '2026-12-02T12:00:00.000Z', airTemp: -1 }],
        attribution: 'SMHI',
      });
      const weatherForecastTool = { execute } as never;
      const service = new AgentService(
        undefined,
        undefined,
        undefined,
        weatherForecastTool,
      );
      const agent = service.getAgent();

      await (
        agent.tools as {
          fetchWeatherForecast: { execute: (input: unknown) => Promise<unknown> };
        }
      ).fetchWeatherForecast.execute({
        lat: 59.33,
        lon: 18.07,
      });

      expect(execute).toHaveBeenCalledWith({
        lat: 59.33,
        lon: 18.07,
      });
    });

    it('routes fetchRoadWeather execute through injected RoadWeatherTool', async () => {
      const execute = vi.fn().mockResolvedValue({
        status: 'ok',
        stations: [
          {
            stationId: '1401',
            roadTemp: -2,
            airTemp: -1,
          },
        ],
        attribution: 'Trafikverket',
      });
      const roadWeatherTool = { execute } as never;
      const service = new AgentService(
        undefined,
        undefined,
        undefined,
        undefined,
        roadWeatherTool,
      );
      const agent = service.getAgent();

      await (
        agent.tools as {
          fetchRoadWeather: { execute: (input: unknown) => Promise<unknown> };
        }
      ).fetchRoadWeather.execute({
        lat: 59.33,
        lon: 18.07,
        radiusKm: 25,
      });

      expect(execute).toHaveBeenCalledWith({
        lat: 59.33,
        lon: 18.07,
        radiusKm: 25,
      });
    });

    it('returns skipped/unavailable road weather without throwing (SMHI-only path)', async () => {
      const execute = vi
        .fn()
        .mockResolvedValueOnce({
          status: 'skipped',
          reason: 'missing_api_key',
          message: 'TRAFIKVERKET_API_KEY is not set; proceed with meteorological data only.',
        })
        .mockResolvedValueOnce({
          status: 'unavailable',
          reason: 'no_stations',
          message: 'No road weather stations within radius.',
        });
      const roadWeatherTool = { execute } as never;
      const service = new AgentService(
        undefined,
        undefined,
        undefined,
        undefined,
        roadWeatherTool,
      );
      const agent = service.getAgent() as {
        tools: {
          fetchRoadWeather: { execute: (input: unknown) => Promise<unknown> };
        };
      };

      await expect(
        agent.tools.fetchRoadWeather.execute({
          lat: 59.33,
          lon: 18.07,
          radiusKm: 25,
        }),
      ).resolves.toMatchObject({ status: 'skipped' });
      await expect(
        agent.tools.fetchRoadWeather.execute({
          lat: 59.33,
          lon: 18.07,
          radiusKm: 25,
        }),
      ).resolves.toMatchObject({ status: 'unavailable' });
      expect(execute).toHaveBeenCalledTimes(2);
    });

    it('should have Swedish persona in instructions', () => {
      const agent = agentService.getAgent();
      
      expect(agent.instructions).toContain('Swedish');
      expect(agent.instructions).toContain('slipperiness');
    });
  });

  describe('assess method', () => {
    const structuredFixture = {
      location: {
        name: 'Stockholm',
        lat: 59.3293,
        lon: 18.0686,
      },
      assessment: {
        riskLevel: 'moderate' as const,
        primaryCondition: 'slushy' as const,
        reasoning: 'Temps near 0°C with light precip; slush and patchy ice.',
        confidence: 'medium' as const,
      },
      advice: {
        footwear: 'Waterproof boots with good tread',
      },
      dataContext: {
        currentTemp: 0.5,
        tempRange24h: { min: -1.0, max: 1.2 },
        precipitation24h: 2.0,
        observationTime: '2026-12-02T10:00:00Z',
      },
    };

    function mockStructuredGenerate(
      service: AgentService,
      fixture = structuredFixture,
    ) {
      const agent = service.getAgent();
      return vi.spyOn(agent, 'generate').mockResolvedValue({
        text: JSON.stringify(fixture),
        object: fixture,
        toolCalls: [],
      } as never);
    }

    it('should call agent.generate with location name and structuredOutput schema', async () => {
      const generateSpy = mockStructuredGenerate(agentService);

      await agentService.assess('Stockholm');

      expect(generateSpy).toHaveBeenCalledWith(
        expect.stringContaining('Stockholm'),
        expect.objectContaining({
          structuredOutput: expect.objectContaining({
            schema: expect.anything(),
          }),
        }),
      );
    });

    it('returns Zod-validated AssessmentResponse from mocked structured generate JSON', async () => {
      mockStructuredGenerate(agentService);

      const result = await agentService.assess('Stockholm');

      expect(result.location.name).toBe('Stockholm');
      expect(result.assessment.riskLevel).toBe('moderate');
      expect(result.assessment.confidence).toBe('medium');
      expect(result.assessment.primaryCondition).toBe('slushy');
      expect(result.advice.footwear).toContain('Waterproof');
      expect(result.dataContext.currentTemp).toBe(0.5);
    });

    it('throws when generate returns invalid structured payload', async () => {
      const agent = agentService.getAgent();
      vi.spyOn(agent, 'generate').mockResolvedValue({
        text: 'not json assessment',
        toolCalls: [],
      } as never);

      await expect(agentService.assess('Stockholm')).rejects.toThrow();
    });

    it('logs assess entry/exit with runId and durationMs (no secrets)', async () => {
      const writes: string[] = [];
      const logger = new AppLoggerService(
        { get: () => 'info' } as never,
        { write: (line) => writes.push(line) },
      );
      const service = new AgentService(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        logger,
      );
      mockStructuredGenerate(service, {
        ...structuredFixture,
        location: { ...structuredFixture.location, name: 'Göteborg' },
      });

      await service.assess('Göteborg');

      const entries = writes.map((line) => JSON.parse(line));
      const start = entries.find((e) => e.message === 'assess.start');
      const end = entries.find((e) => e.message === 'assess.end');
      expect(start).toBeDefined();
      expect(end).toBeDefined();
      expect(start.runId).toBeTruthy();
      expect(end.runId).toBe(start.runId);
      expect(typeof end.durationMs).toBe('number');
      expect(end.durationMs).toBeGreaterThanOrEqual(0);
      expect(writes.join('\n')).not.toMatch(/AIza|sk-|api[_-]?key\s*[:=]/i);
    });

    it('reuses an existing request runId instead of minting a new one', async () => {
      const writes: string[] = [];
      const logger = new AppLoggerService(
        { get: () => 'info' } as never,
        { write: (line) => writes.push(line) },
      );
      const service = new AgentService(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        logger,
      );
      mockStructuredGenerate(service, {
        ...structuredFixture,
        location: { ...structuredFixture.location, name: 'Malmö' },
      });

      await runWithContext({ runId: 'http-run-fixed' }, () =>
        service.assess('Malmö'),
      );

      const entries = writes.map((line) => JSON.parse(line));
      expect(entries.every((e) => e.runId === 'http-run-fixed')).toBe(true);
    });
  });

  describe('tool execute instrumentation', () => {
    it('logs geocode and weather tool entry/exit with tool name and durationMs', async () => {
      const writes: string[] = [];
      const logger = new AppLoggerService(
        { get: () => 'info' } as never,
        { write: (line) => writes.push(line) },
      );
      const geocodeExecute = vi.fn().mockResolvedValue({
        lat: 59.3,
        lon: 18.0,
        canonicalName: 'Stockholm',
      });
      const historyExecute = vi.fn().mockResolvedValue({
        observations: [],
        attribution: 'SMHI',
      });
      const forecastExecute = vi.fn().mockResolvedValue({
        hours: [],
        attribution: 'SMHI',
      });
      const roadExecute = vi.fn().mockResolvedValue({
        status: 'skipped',
        reason: 'missing_api_key',
        message: 'skipped',
      });
      const service = new AgentService(
        undefined,
        { execute: geocodeExecute } as never,
        { execute: historyExecute } as never,
        { execute: forecastExecute } as never,
        { execute: roadExecute } as never,
        logger,
      );
      const agent = service.getAgent() as {
        tools: {
          geocodeLocation: { execute: (i: unknown) => Promise<unknown> };
          fetchWeatherHistory: { execute: (i: unknown) => Promise<unknown> };
          fetchWeatherForecast: { execute: (i: unknown) => Promise<unknown> };
          fetchRoadWeather: { execute: (i: unknown) => Promise<unknown> };
        };
      };

      await agent.tools.geocodeLocation.execute({ locationName: 'Stockholm' });
      await agent.tools.fetchWeatherHistory.execute({
        lat: 59.3,
        lon: 18.0,
        hoursBack: 24,
      });
      await agent.tools.fetchWeatherForecast.execute({ lat: 59.3, lon: 18.0 });
      await agent.tools.fetchRoadWeather.execute({
        lat: 59.3,
        lon: 18.0,
        radiusKm: 25,
      });

      const entries = writes.map((line) => JSON.parse(line));
      for (const tool of [
        'geocodeLocation',
        'fetchWeatherHistory',
        'fetchWeatherForecast',
        'fetchRoadWeather',
      ]) {
        const start = entries.find(
          (e) => e.message === 'tool.start' && e.tool === tool,
        );
        const end = entries.find(
          (e) => e.message === 'tool.end' && e.tool === tool,
        );
        expect(start).toBeDefined();
        expect(end).toBeDefined();
        expect(typeof end.durationMs).toBe('number');
      }
      expect(geocodeExecute).toHaveBeenCalled();
      expect(historyExecute).toHaveBeenCalled();
      expect(forecastExecute).toHaveBeenCalled();
      expect(roadExecute).toHaveBeenCalled();
    });

    it('propagates assess runId onto tool start/end/error logs', async () => {
      const writes: string[] = [];
      const logger = new AppLoggerService(
        { get: () => 'info' } as never,
        { write: (line) => writes.push(line) },
      );
      const geocodeExecute = vi
        .fn()
        .mockRejectedValueOnce(new Error('nominatim down'))
        .mockResolvedValue({
          lat: 59.3,
          lon: 18.0,
          canonicalName: 'Stockholm',
        });
      const service = new AgentService(
        undefined,
        { execute: geocodeExecute } as never,
        undefined,
        undefined,
        undefined,
        logger,
      );
      const agent = service.getAgent() as {
        generate: () => Promise<{ text: string }>;
        tools: {
          geocodeLocation: { execute: (i: unknown) => Promise<unknown> };
        };
      };
      const structuredOk = {
        location: {
          name: 'Stockholm',
          lat: 59.3,
          lon: 18.0,
        },
        assessment: {
          riskLevel: 'low' as const,
          primaryCondition: 'dry' as const,
          reasoning: 'Clear and cold.',
          confidence: 'high' as const,
        },
        advice: { footwear: 'Any winter boots' },
        dataContext: {
          currentTemp: -5,
          tempRange24h: { min: -7, max: -3 },
          precipitation24h: 0,
          observationTime: '2026-12-02T10:00:00Z',
        },
      };
      vi.spyOn(agent, 'generate').mockImplementation(async () => {
        await expect(
          agent.tools.geocodeLocation.execute({ locationName: 'Stockholm' }),
        ).rejects.toThrow('nominatim down');
        await agent.tools.geocodeLocation.execute({ locationName: 'Stockholm' });
        return {
          text: JSON.stringify(structuredOk),
          object: structuredOk,
        };
      });

      await service.assess('Stockholm');

      const entries = writes.map((line) => JSON.parse(line));
      const assessStart = entries.find((e) => e.message === 'assess.start');
      const toolStarts = entries.filter((e) => e.message === 'tool.start');
      const toolEnds = entries.filter((e) => e.message === 'tool.end');
      const toolError = toolEnds.find((e) => e.error === 'nominatim down');
      const toolOk = toolEnds.find((e) => !e.error);

      expect(assessStart?.runId).toBeTruthy();
      expect(toolStarts).toHaveLength(2);
      expect(toolEnds).toHaveLength(2);
      for (const entry of [...toolStarts, ...toolEnds]) {
        expect(entry.runId).toBe(assessStart.runId);
        expect(entry.tool).toBe('geocodeLocation');
      }
      expect(toolError).toBeDefined();
      expect(typeof toolError.durationMs).toBe('number');
      expect(toolOk).toBeDefined();
    });
  });

  describe('assessStructured method', () => {
    it('delegates to assess (structured AssessmentResponse + runId path)', async () => {
      const fixture = {
        location: {
          name: 'Stockholm',
          lat: 59.3293,
          lon: 18.0686,
        },
        assessment: {
          riskLevel: 'moderate' as const,
          primaryCondition: 'slushy' as const,
          reasoning: 'Temps near 0°C with light precip; slush and patchy ice.',
          confidence: 'medium' as const,
        },
        advice: {
          footwear: 'Waterproof boots with good tread',
        },
        dataContext: {
          currentTemp: 0.5,
          tempRange24h: { min: -1.0, max: 1.2 },
          precipitation24h: 2.0,
          observationTime: '2026-12-02T10:00:00Z',
        },
      };
      const agent = agentService.getAgent();
      vi.spyOn(agent, 'generate').mockResolvedValue({
        text: JSON.stringify(fixture),
        object: fixture,
        toolCalls: [],
      } as never);

      const result = await agentService.assessStructured('Stockholm');

      expect(result.assessment.riskLevel).toBe('moderate');
      expect(result.location.name).toBe('Stockholm');
    });
  });
});
