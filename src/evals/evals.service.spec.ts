import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EvalsService } from './evals.service';
import { AgentService } from '../agent/agent.service';

// Mock AgentService
vi.mock('../agent/agent.service');
vi.mock('@mastra/core/agent', () => ({
  Agent: vi.fn()
}));

describe('EvalsService', () => {
  let evalsService: EvalsService;
  let mockAgentService: any;

  beforeEach(() => {
    // Setup mock agent service
    mockAgentService = {
      getAgent: vi.fn().mockReturnValue({
        generate: vi.fn()
      })
    };
    
    evalsService = new EvalsService(mockAgentService);
  });

  describe('runPhase0Evals', () => {
    it('should load and run all test cases', async () => {
      // Mock geocoding tool responses - need to handle multiple calls
      let callCount = 0;
      const locations = [
        { lat: 59.3293, lon: 18.0686, name: 'Stockholm' },
        { lat: 59.3104, lon: 18.1636, name: 'Nacka' },
        { lat: 57.7089, lon: 11.9746, name: 'Göteborg' },
        { lat: 55.605, lon: 13.0038, name: 'Malmö' },
        { lat: 67.8558, lon: 20.2253, name: 'Kiruna' }
      ];

      mockAgentService.getAgent().generate.mockImplementation(() => {
        const location = locations[callCount % locations.length];
        callCount++;
        return Promise.resolve({
          text: 'Mocked response',
          toolResults: [{
            toolName: 'geocodeLocation',
            result: {
              lat: location.lat,
              lon: location.lon,
              canonicalName: `${location.name}, Sweden`
            }
          }]
        });
      });

      const { results, summary } = await evalsService.runPhase0Evals();

      expect(results.length).toBeGreaterThan(0);
      expect(summary).toHaveProperty('total');
      expect(summary).toHaveProperty('passed');
      expect(summary).toHaveProperty('failed');
      expect(summary).toHaveProperty('avgScore');
    });

    it('should validate coordinates within expected ranges', async () => {
      // Mock with coordinates that match expected ranges
      let callCount = 0;
      const locations = [
        { lat: 59.3293, lon: 18.0686 },  // Stockholm - within range
        { lat: 59.3104, lon: 18.1636 },  // Nacka - within range
        { lat: 57.7089, lon: 11.9746 },  // Göteborg - within range
        { lat: 55.605, lon: 13.0038 },   // Malmö - within range
        { lat: 67.8558, lon: 20.2253 }   // Kiruna - within range
      ];

      mockAgentService.getAgent().generate.mockImplementation(() => {
        const location = locations[callCount % locations.length];
        callCount++;
        return Promise.resolve({
          toolResults: [{
            toolName: 'geocodeLocation',
            result: {
              lat: location.lat,
              lon: location.lon
            }
          }]
        });
      });

      const result = await evalsService.runPhase0Evals();
      
      // At least one test should pass with coordinates in range
      const passedResults = result.results.filter(r => r.passed);
      expect(passedResults.length).toBeGreaterThan(0);
    });

    it('should handle errors gracefully', async () => {
      mockAgentService.getAgent().generate.mockRejectedValue(
        new Error('Test error')
      );

      const { results, summary } = await evalsService.runPhase0Evals();

      expect(results.every(r => r.error)).toBe(true);
      expect(summary.failed).toBe(summary.total);
    });

    it('should calculate accuracy score', async () => {
      // Mock responses with varying accuracy
      let callCount = 0;
      mockAgentService.getAgent().generate.mockImplementation(() => {
        callCount++;
        return Promise.resolve({
          toolResults: [{
            toolName: 'geocodeLocation',
            result: {
              lat: callCount === 1 ? 59.3293 : 999, // First one correct, second wrong
              lon: callCount === 1 ? 18.0686 : 999
            }
          }]
        });
      });

      const { summary } = await evalsService.runPhase0Evals();

      expect(summary.avgScore).toBeGreaterThan(0);
      expect(summary.avgScore).toBeLessThanOrEqual(1.0);
    });
  });

  describe('coordinate validation', () => {
    it('should accept coordinates within range', () => {
      const coords: [number, number] = [59.3293, 18.0686];
      const range = {
        latRange: [59.2, 59.4] as [number, number],
        lonRange: [17.9, 18.2] as [number, number]
      };

      const isValid = coords[0] >= range.latRange[0] &&
                      coords[0] <= range.latRange[1] &&
                      coords[1] >= range.lonRange[0] &&
                      coords[1] <= range.lonRange[1];

      expect(isValid).toBe(true);
    });

    it('should reject coordinates outside range', () => {
      const coords: [number, number] = [60.0, 20.0];
      const range = {
        latRange: [59.2, 59.4] as [number, number],
        lonRange: [17.9, 18.2] as [number, number]
      };

      const isValid = coords[0] >= range.latRange[0] &&
                      coords[0] <= range.latRange[1] &&
                      coords[1] >= range.lonRange[0] &&
                      coords[1] <= range.lonRange[1];

      expect(isValid).toBe(false);
    });
  });
});
