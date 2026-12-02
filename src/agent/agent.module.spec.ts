import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { loadConfig } from '../common/config/app.config';
import { ObservabilityModule } from '../common/observability';
import { AgentModule } from './agent.module';
import { AgentService } from './agent.service';

vi.mock('@mastra/core/agent', () => ({
  Agent: class MockAgent {
    id: string;
    name: string;
    model: string;
    instructions: string;
    tools: unknown;

    constructor(config: {
      id: string;
      name: string;
      model: string;
      instructions: string;
      tools: unknown;
    }) {
      this.id = config.id;
      this.name = config.name;
      this.model = config.model;
      this.instructions = config.instructions;
      this.tools = config.tools;
    }
  },
}));

/** Nest TestingModule cold-start is slow under parallel load / @mastra/evals; keep assertions strict. */
const NEST_DI_TIMEOUT_MS = 20_000;

describe('AgentModule DI', () => {
  const originalEnv = { ...process.env };
  let moduleRef: TestingModule;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      GEMINI_MODEL: 'gemini-from-env',
      GOOGLE_API_KEY: 'test-key',
    };

    // loadConfig is sync; ConfigModule must not hang waiting on I/O.
    const config = loadConfig();
    expect(config.GEMINI_MODEL).toBe('gemini-from-env');
    expect(config.GOOGLE_API_KEY).toBe('test-key');

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        ObservabilityModule,
        AgentModule,
      ],
    }).compile();
  }, NEST_DI_TIMEOUT_MS);

  afterAll(async () => {
    await moduleRef?.close();
    process.env = { ...originalEnv };
  });

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      GEMINI_MODEL: 'gemini-from-env',
      GOOGLE_API_KEY: 'test-key',
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it(
    'resolves AgentService with ConfigService GEMINI_MODEL and GOOGLE_API_KEY',
    () => {
      const config = moduleRef.get(ConfigService);
      const agentService = moduleRef.get(AgentService);

      expect(config.get<string>('GOOGLE_API_KEY')).toBe('test-key');
      expect(config.get<string>('GEMINI_MODEL')).toBe('gemini-from-env');
      expect(agentService.getAgent().model).toContain('gemini-from-env');
    },
    NEST_DI_TIMEOUT_MS,
  );

  it(
    'registers fetchWeatherHistory on the agent via WeatherHistoryTool DI',
    () => {
      const agentService = moduleRef.get(AgentService);
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchWeatherHistory');
      expect(
        typeof (
          agent.tools as { fetchWeatherHistory: { execute: unknown } }
        ).fetchWeatherHistory.execute,
      ).toBe('function');
    },
    NEST_DI_TIMEOUT_MS,
  );

  it(
    'registers fetchWeatherForecast on the agent via WeatherForecastTool DI',
    () => {
      const agentService = moduleRef.get(AgentService);
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchWeatherForecast');
      expect(
        typeof (
          agent.tools as { fetchWeatherForecast: { execute: unknown } }
        ).fetchWeatherForecast.execute,
      ).toBe('function');
    },
    NEST_DI_TIMEOUT_MS,
  );

  it(
    'registers retrieveKnowledgeBase on the agent via KnowledgeBaseRetrievalTool DI',
    () => {
      const agentService = moduleRef.get(AgentService);
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('retrieveKnowledgeBase');
      expect(
        typeof (
          agent.tools as { retrieveKnowledgeBase: { execute: unknown } }
        ).retrieveKnowledgeBase.execute,
      ).toBe('function');
    },
    NEST_DI_TIMEOUT_MS,
  );

  it(
    'registers fetchRoadWeather on the agent via RoadWeatherTool DI',
    () => {
      const agentService = moduleRef.get(AgentService);
      const agent = agentService.getAgent();

      expect(agent.tools).toHaveProperty('fetchRoadWeather');
      expect(
        typeof (
          agent.tools as { fetchRoadWeather: { execute: unknown } }
        ).fetchRoadWeather.execute,
      ).toBe('function');
    },
    NEST_DI_TIMEOUT_MS,
  );

  it('AgentService prefers ConfigService over process.env for GEMINI_MODEL', () => {
    const configService = {
      get: (key: string) => (key === 'GEMINI_MODEL' ? 'gemini-from-config' : undefined),
    } as ConfigService;

    const service = new AgentService(configService);
    expect(service.getAgent().model).toContain('gemini-from-config');
  });
});
