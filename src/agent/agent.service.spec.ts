import { describe, it, expect, beforeEach, vi } from 'vitest';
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

    it('should instruct geocode then history then forecast before assessing', () => {
      const agent = agentService.getAgent();

      expect(agent.instructions).toMatch(/geocodeLocation/i);
      expect(agent.instructions).toMatch(/fetchWeatherHistory/i);
      expect(agent.instructions).toMatch(/fetchWeatherForecast/i);
      const lower = agent.instructions.toLowerCase();
      const geocodeIdx = lower.indexOf('geocode');
      const historyIdx = lower.indexOf('fetchweatherhistory');
      const forecastIdx = lower.indexOf('fetchweatherforecast');
      expect(geocodeIdx).toBeGreaterThanOrEqual(0);
      expect(historyIdx).toBeGreaterThan(geocodeIdx);
      expect(forecastIdx).toBeGreaterThan(historyIdx);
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

    it('should have Swedish persona in instructions', () => {
      const agent = agentService.getAgent();
      
      expect(agent.instructions).toContain('Swedish');
      expect(agent.instructions).toContain('slipperiness');
    });
  });

  describe('assess method', () => {
    it('should call agent.generate with location name', async () => {
      const agent = agentService.getAgent();
      const generateSpy = vi.spyOn(agent, 'generate');

      await agentService.assess('Stockholm');

      expect(generateSpy).toHaveBeenCalledWith(
        expect.stringContaining('Stockholm')
      );
    });

    it('should return agent response', async () => {
      const result = await agentService.assess('Stockholm');
      
      expect(result).toBeDefined();
      expect(result).toHaveProperty('text');
    });
  });

  describe('assessStructured method', () => {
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

    it('calls generate then returns validated AssessmentResponse', async () => {
      const agent = agentService.getAgent();
      const generateSpy = vi.spyOn(agent, 'generate').mockResolvedValue({
        text: JSON.stringify(structuredFixture),
        object: structuredFixture,
        toolCalls: [],
      } as never);

      const result = await agentService.assessStructured('Stockholm');

      expect(generateSpy).toHaveBeenCalledWith(
        expect.stringContaining('Stockholm'),
      );
      expect(result.assessment.riskLevel).toBe('moderate');
      expect(result.assessment.confidence).toBe('medium');
      expect(result.advice.footwear).toContain('Waterproof');
      expect(result.location.name).toBe('Stockholm');
    });

    it('throws when generate returns invalid structured payload', async () => {
      const agent = agentService.getAgent();
      vi.spyOn(agent, 'generate').mockResolvedValue({
        text: 'not json assessment',
        toolCalls: [],
      } as never);

      await expect(
        agentService.assessStructured('Stockholm'),
      ).rejects.toThrow();
    });
  });
});
