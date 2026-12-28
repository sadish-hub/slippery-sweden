import { describe, expect, it } from 'vitest';
import { AgentService } from './agent.service';
import { MASTRA_AGENT_KEY, createAppMastra } from '../mastra/app-mastra';

describe('AgentService Mastra binding', () => {
  it('routes generate through the Mastra-registered agent after bindMastra', () => {
    const service = new AgentService();
    const registered = service.getAgent();
    const mastra = createAppMastra({
      agent: registered,
      nodeEnv: 'test',
    });
    service.bindMastra(mastra);

    expect(service.getAgent()).toBe(mastra.getAgent(MASTRA_AGENT_KEY));
    expect(service.getMastra()).toBe(mastra);
  });
});
