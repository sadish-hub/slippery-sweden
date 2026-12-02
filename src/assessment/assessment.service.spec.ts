import { describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { runWithContext } from '../common/observability/run-context';
import type { AssessmentResponse } from '../common/schemas';
import { AssessmentService } from './assessment.service';

const fixture: AssessmentResponse = {
  location: {
    name: 'Nacka, Stockholm',
    lat: 59.3094,
    lon: 18.1631,
  },
  assessment: {
    riskLevel: 'moderate',
    primaryCondition: 'slushy',
    reasoning: 'Near-zero temps with precip.',
    confidence: 'medium',
  },
  advice: {
    footwear: 'Waterproof boots',
  },
  dataContext: {
    currentTemp: 0.5,
    tempRange24h: { min: -1, max: 2 },
    precipitation24h: 3,
    observationTime: '2026-12-02T12:00:00Z',
  },
};

describe('AssessmentService', () => {
  it('prefers assessStructured when present', async () => {
    const assessStructured = vi.fn().mockResolvedValue(fixture);
    const assess = vi.fn();
    const service = new AssessmentService({
      assessStructured,
      assess,
    } as never);

    const result = await runWithContext({ runId: 'run-structured' }, () =>
      service.assessLocation('Nacka'),
    );

    expect(assessStructured).toHaveBeenCalledWith('Nacka');
    expect(assess).not.toHaveBeenCalled();
    expect(result.runId).toBe('run-structured');
    expect(result.assessment.riskLevel).toBe('moderate');
  });

  it('falls back to assess + parseAssessmentResponse', async () => {
    const assess = vi.fn().mockResolvedValue({ object: fixture });
    const service = new AssessmentService({
      assess,
    } as never);

    const result = await runWithContext({ runId: 'run-fallback' }, () =>
      service.assessLocation('Göteborg'),
    );

    expect(assess).toHaveBeenCalledWith('Göteborg');
    expect(result.runId).toBe('run-fallback');
    expect(result.location.name).toBe('Nacka, Stockholm');
  });

  it('maps agent failures to 503 with safe message', async () => {
    const service = new AssessmentService({
      assessStructured: vi
        .fn()
        .mockRejectedValue(new Error('GOOGLE_API_KEY=leaked')),
    } as never);

    await expect(service.assessLocation('Malmö')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    try {
      await service.assessLocation('Malmö');
    } catch (error) {
      const exception = error as ServiceUnavailableException;
      const body = exception.getResponse() as Record<string, unknown>;
      expect(body.message).toBe('Assessment service temporarily unavailable');
      expect(JSON.stringify(body)).not.toContain('leaked');
      expect(typeof body.runId).toBe('string');
    }
  });
});
