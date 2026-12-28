import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AgentService } from '../src/agent/agent.service';
import { MASTRA } from '../src/agent/agent.module';
import type { AssessmentResponse } from '../src/common/schemas';

const fixtureAssessment: AssessmentResponse = {
  location: {
    name: 'Nacka, Stockholm',
    lat: 59.3094,
    lon: 18.1631,
  },
  assessment: {
    riskLevel: 'high',
    primaryCondition: 'icy',
    reasoning:
      'Temperature was +2°C yesterday with thaw, now -3°C. Classic thaw-refreeze pattern creates black ice risk.',
    confidence: 'high',
  },
  advice: {
    footwear: 'Ice cleats or grip shoes essential',
    additional: 'Walk carefully; prioritize cleared/salted paths',
  },
  dataContext: {
    currentTemp: -3.0,
    tempRange24h: { min: -3.5, max: 2.1 },
    precipitation24h: 5.2,
    observationTime: '2026-11-19T21:00:00Z',
  },
};

describe('AssessmentController (e2e)', () => {
  let app: INestApplication;
  const assessStructured = vi.fn();
  const assess = vi.fn();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.GOOGLE_API_KEY;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AgentService)
      .useValue({
        assessStructured,
        assess,
      })
      .overrideProvider(MASTRA)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  }, 20_000);

  beforeEach(() => {
    assessStructured.mockReset();
    assess.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /assess returns AssessmentResponse with runId (mocked AgentService)', async () => {
    assessStructured.mockResolvedValue(fixtureAssessment);

    const response = await request(app.getHttpServer())
      .post('/assess')
      .send({ locationName: 'Nacka' })
      .expect(201);

    expect(assessStructured).toHaveBeenCalledWith('Nacka');
    expect(assess).not.toHaveBeenCalled();
    expect(response.body.assessment.riskLevel).toBe('high');
    expect(response.body.location.name).toBe('Nacka, Stockholm');
    expect(typeof response.body.runId).toBe('string');
    expect(response.body.runId.length).toBeGreaterThan(0);
    expect(response.headers['x-run-id']).toBe(response.body.runId);
  });

  it('POST /assess returns 400 for missing locationName', async () => {
    const response = await request(app.getHttpServer())
      .post('/assess')
      .send({})
      .expect(400);

    expect(assessStructured).not.toHaveBeenCalled();
    expect(response.body.message).toBeDefined();
    expect(String(response.body.message).toLowerCase()).not.toMatch(
      /api[_-]?key|gemini|stack/i,
    );
  });

  it('POST /assess returns 400 for empty locationName', async () => {
    await request(app.getHttpServer())
      .post('/assess')
      .send({ locationName: '   ' })
      .expect(400);

    expect(assessStructured).not.toHaveBeenCalled();
  });

  it('POST /assess returns 503 with safe message when agent fails', async () => {
    assessStructured.mockRejectedValue(
      new Error('GOOGLE_API_KEY=secret-leak Gemini upstream boom'),
    );

    const response = await request(app.getHttpServer())
      .post('/assess')
      .send({ locationName: 'Stockholm' })
      .expect(503);

    const message = String(
      response.body.message ?? response.body.error ?? JSON.stringify(response.body),
    );
    expect(message.toLowerCase()).not.toContain('secret-leak');
    expect(message.toLowerCase()).not.toContain('google_api_key');
    expect(message.length).toBeGreaterThan(0);
    expect(typeof response.body.runId === 'string' || response.headers['x-run-id']).toBeTruthy();
  });
});
