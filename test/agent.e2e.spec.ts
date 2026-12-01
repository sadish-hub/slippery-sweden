import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentService } from '../src/agent/agent.service';

// Mock the fetch for geocoding tool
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
      // Simulate tool calling for geocoding
      if (this.tools?.geocodeLocation) {
        // Extract location from prompt
        const locationMatch = prompt.match(/(?:for|coordinates for):\s*(.+)/i);
        if (locationMatch) {
          const locationName = locationMatch[1].trim();
          
          // Call the actual geocodeLocation tool
          try {
            const result = await this.tools.geocodeLocation.execute({ locationName });
            return {
              text: `Found coordinates for ${locationName}: ${result.lat}, ${result.lon}`,
              toolResults: [{
                toolName: 'geocodeLocation',
                result
              }]
            };
          } catch (error) {
            return {
              text: `Could not find coordinates for ${locationName}`,
              error: error instanceof Error ? error.message : String(error)
            };
          }
        }
      }
      
      return {
        text: 'Mocked response',
        toolResults: []
      };
    }
  }
}));

describe('AgentService E2E', () => {
  let agentService: AgentService;

  beforeEach(() => {
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    agentService = new AgentService();
    
    // Reset fetch mock
    (global.fetch as any).mockReset();
  });

  it('should use geocoding tool when assessing location', async () => {
    // Mock Nominatim response
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3293',
        lon: '18.0686',
        display_name: 'Stockholm, Stockholms län, Sweden',
        address: { country: 'Sweden' }
      }]
    });

    const result = await agentService.assess('Stockholm');

    expect(result).toBeDefined();
    expect(result.toolResults).toBeDefined();
    expect(result.toolResults?.length).toBeGreaterThan(0);
    expect(result.toolResults?.[0].toolName).toBe('geocodeLocation');
  });

  it('should handle multiple locations in sequence', async () => {
    // Mock responses for different cities
    (global.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm, Sweden'
        }]
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{
          lat: '57.7089',
          lon: '11.9746',
          display_name: 'Göteborg, Sweden'
        }]
      });

    const result1 = await agentService.assess('Stockholm');
    const result2 = await agentService.assess('Göteborg');

    expect(result1.toolResults?.[0].result.lat).toBeCloseTo(59.3293, 1);
    expect(result2.toolResults?.[0].result.lat).toBeCloseTo(57.7089, 1);
  });

  it('should handle geocoding errors gracefully', async () => {
    // Mock API error
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error'
    });

    const result = await agentService.assess('InvalidLocation');

    expect(result).toBeDefined();
    // Should have error information
    expect(result.error || result.text).toBeDefined();
  });

  it('should respect rate limiting in geocoding tool', async () => {
    // Mock successful responses
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3293',
        lon: '18.0686',
        display_name: 'Stockholm, Sweden'
      }]
    });

    const start = Date.now();
    
    // Make two sequential calls
    await agentService.assess('Stockholm');
    await agentService.assess('Göteborg');
    
    const elapsed = Date.now() - start;

    // Should take at least 1 second due to rate limiting
    expect(elapsed).toBeGreaterThanOrEqual(1000);
  });

  it('should extract coordinates from tool results', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3293',
        lon: '18.0686',
        display_name: 'Stockholm, Stockholms län, Sweden',
        address: { country: 'Sweden' }
      }]
    });

    const result = await agentService.assess('Stockholm');

    const coords = result.toolResults?.[0]?.result;
    expect(coords).toBeDefined();
    expect(coords.lat).toBeCloseTo(59.3293, 1);
    expect(coords.lon).toBeCloseTo(18.0686, 1);
    expect(coords.canonicalName).toContain('Stockholm');
  });
});
