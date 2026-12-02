import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { loadConfig } from '../common/config/app.config';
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

describe('AgentModule DI', () => {
  const originalEnv = { ...process.env };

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

  it('resolves AgentService with ConfigService GEMINI_MODEL and GOOGLE_API_KEY', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        AgentModule,
      ],
    }).compile();

    const config = moduleRef.get(ConfigService);
    const agentService = moduleRef.get(AgentService);

    expect(config.get<string>('GOOGLE_API_KEY')).toBe('test-key');
    expect(config.get<string>('GEMINI_MODEL')).toBe('gemini-from-env');
    expect(agentService.getAgent().model).toContain('gemini-from-env');
  });

  it('registers fetchWeatherHistory on the agent via WeatherHistoryTool DI', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        AgentModule,
      ],
    }).compile();

    const agentService = moduleRef.get(AgentService);
    const agent = agentService.getAgent();

    expect(agent.tools).toHaveProperty('fetchWeatherHistory');
    expect(
      typeof (
        agent.tools as { fetchWeatherHistory: { execute: unknown } }
      ).fetchWeatherHistory.execute,
    ).toBe('function');
  });

  it('registers fetchWeatherForecast on the agent via WeatherForecastTool DI', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        AgentModule,
      ],
    }).compile();

    const agentService = moduleRef.get(AgentService);
    const agent = agentService.getAgent();

    expect(agent.tools).toHaveProperty('fetchWeatherForecast');
    expect(
      typeof (
        agent.tools as { fetchWeatherForecast: { execute: unknown } }
      ).fetchWeatherForecast.execute,
    ).toBe('function');
  });

  it('AgentService prefers ConfigService over process.env for GEMINI_MODEL', () => {
    const configService = {
      get: (key: string) => (key === 'GEMINI_MODEL' ? 'gemini-from-config' : undefined),
    } as ConfigService;

    const service = new AgentService(configService);
    expect(service.getAgent().model).toContain('gemini-from-config');
  });
});
