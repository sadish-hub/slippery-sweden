import { Injectable } from '@nestjs/common';
import { AgentService } from '../agent/agent.service';
import phase0Dataset from '../../test/phase0-geocoding.json';

interface EvalCase {
  id: string;
  source: string;
  input: { locationName: string };
  expectedOutput: { latRange: [number, number]; lonRange: [number, number] };
}

interface EvalResult {
  caseId: string;
  passed: boolean;
  score: number;
  actualOutput?: {
    lat: number;
    lon: number;
    canonicalName?: string;
  };
  error?: string;
  distance?: number;
}

interface EvalSummary {
  total: number;
  passed: number;
  failed: number;
  avgScore: number;
  coverage: number;
}

@Injectable()
export class EvalsService {
  constructor(private agentService: AgentService) {}

  async runPhase0Evals(): Promise<{ results: EvalResult[]; summary: EvalSummary }> {
    const results: EvalResult[] = [];
    const testCases = phase0Dataset.cases as EvalCase[];

    for (const testCase of testCases) {
      try {
        const agent = this.agentService.getAgent();
        
        // Generate response with tool calling
        const result = await agent.generate(
          `Find coordinates for: ${testCase.input.locationName}`
        );

        // Extract coordinates from tool results
        const coords = this.extractCoordinates(result);

        if (!coords) {
          results.push({
            caseId: testCase.id,
            passed: false,
            score: 0.0,
            error: 'No coordinates found in agent response',
          });
          continue;
        }

        // Validate coordinates against expected range
        const isInRange = this.validateCoordinatesInRange(coords, testCase.expectedOutput);
        
        // Calculate distance-based score (more precise scoring)
        const distance = this.calculateDistance(coords, testCase.expectedOutput);
        const score = this.calculateScore(distance);

        results.push({
          caseId: testCase.id,
          passed: isInRange && score >= 0.9,
          score,
          actualOutput: coords,
          distance,
        });
      } catch (error) {
        results.push({
          caseId: testCase.id,
          passed: false,
          score: 0.0,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const summary: EvalSummary = {
      total: results.length,
      passed: results.filter(r => r.passed).length,
      failed: results.filter(r => !r.passed).length,
      avgScore: results.reduce((sum, r) => sum + r.score, 0) / results.length,
      coverage: (results.filter(r => r.passed).length / results.length) * 100,
    };

    return { results, summary };
  }

  private extractCoordinates(agentResult: any): { lat: number; lon: number; canonicalName?: string } | null {
    // Try to extract from tool results first
    if (agentResult.toolResults && Array.isArray(agentResult.toolResults)) {
      for (const toolResult of agentResult.toolResults) {
        if (toolResult.toolName === 'geocodeLocation' && toolResult.result) {
          return {
            lat: toolResult.result.lat,
            lon: toolResult.result.lon,
            canonicalName: toolResult.result.canonicalName,
          };
        }
      }
    }

    // Try to extract from structured output
    if (agentResult.output && agentResult.output.lat && agentResult.output.lon) {
      return {
        lat: agentResult.output.lat,
        lon: agentResult.output.lon,
        canonicalName: agentResult.output.canonicalName,
      };
    }

    return null;
  }

  private validateCoordinatesInRange(
    coords: { lat: number; lon: number },
    expected: { latRange: [number, number]; lonRange: [number, number] }
  ): boolean {
    return (
      coords.lat >= expected.latRange[0] &&
      coords.lat <= expected.latRange[1] &&
      coords.lon >= expected.lonRange[0] &&
      coords.lon <= expected.lonRange[1]
    );
  }

  private calculateDistance(
    coords: { lat: number; lon: number },
    expected: { latRange: [number, number]; lonRange: [number, number] }
  ): number {
    // Calculate distance from center of expected range
    const centerLat = (expected.latRange[0] + expected.latRange[1]) / 2;
    const centerLon = (expected.lonRange[0] + expected.lonRange[1]) / 2;

    // Simple Euclidean distance (good enough for small areas)
    // For better accuracy, use Haversine formula
    const latDiff = coords.lat - centerLat;
    const lonDiff = coords.lon - centerLon;
    
    // Convert to approximate kilometers (1 degree ≈ 111km for latitude)
    const distanceKm = Math.sqrt(
      Math.pow(latDiff * 111, 2) + 
      Math.pow(lonDiff * 111 * Math.cos(centerLat * Math.PI / 180), 2)
    );

    return distanceKm;
  }

  private calculateScore(distanceKm: number): number {
    // Score based on distance accuracy
    // Perfect score (1.0) if within 1km
    // Linear decay to 0.5 at 10km
    // 0 score if more than 10km off
    if (distanceKm <= 1) {
      return 1.0;
    } else if (distanceKm <= 10) {
      return 1.0 - ((distanceKm - 1) / 9) * 0.5;
    } else {
      return Math.max(0, 0.5 - ((distanceKm - 10) / 20));
    }
  }
}
