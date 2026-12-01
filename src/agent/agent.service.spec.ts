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
});
