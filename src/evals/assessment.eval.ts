import 'reflect-metadata';
import { setTimeout as delay } from 'node:timers/promises';
import { NestFactory } from '@nestjs/core';
import { AgentService, finalizeAssessment } from '../agent/agent.service';
import { AppModule } from '../app.module';
import { loadConfig } from '../common/config/app.config';
import { MASTRA_AGENT_KEY, createAppMastra } from '../agent/app-mastra';
import { cities, cityStartIntervalMs, passedJudges, type GeminiModel } from './eval.config';
import {
  redact,
  report,
  reportError,
  reportEvidence,
  reportFaithfulness,
  reportRun,
} from './reporters/console.reporter';
import { runAssessment } from './run-assessment';
import { scoreFaithfulness } from './scorers/faithfulness.scorer';
import { safetyScorer } from './scorers/safety.scorer';
import { weatherEvidence } from './scorers/weather-evidence.scorer';

function createEvalMastra(service: AgentService, model: GeminiModel) {
  return createAppMastra({
    agent: service.getAgent(),
    inMemory: true,
    scorers: { safety: safetyScorer(model) },
    logger: false,
  });
}

type EvalMastra = ReturnType<typeof createEvalMastra>;

async function evaluateCity(mastra: EvalMastra, city: string, model: GeminiModel) {
  const run = await runAssessment(mastra.getAgent(MASTRA_AGENT_KEY), city);
  reportRun(city, model, run);
  if (!run.toolChecksPassed) return false;

  const answer = finalizeAssessment(run.result);
  const evidence = await weatherEvidence(run.calls).run({ input: city, output: answer });
  reportEvidence(city, answer, evidence);
  if (evidence.score !== 1) return false;

  // Both judges see the same evidence, only after the deterministic checks pass.
  const sources = run.calls.map(({ toolName, result }) => redact({ toolName, result }));
  const safety = await mastra.getScorer('safety').run({ input: sources, output: answer });
  report(city, { safety: safety.score, criteria: safety.analyzeStepResult });

  const faithfulness = await scoreFaithfulness(mastra, {
    city,
    model,
    input: run.input,
    answer,
    sources,
  });
  reportFaithfulness(city, faithfulness);
  return passedJudges(safety.score, faithfulness.score);
}

async function evaluateCities(mastra: EvalMastra, model: GeminiModel) {
  let nextStart = 0;
  for (const city of cities) {
    const waitingMs = nextStart - Date.now();
    if (waitingMs > 0) {
      report(city, { waitingMs, reason: 'Pacing Gemini requests' });
      await delay(waitingMs);
    }
    nextStart = Date.now() + cityStartIntervalMs;

    try {
      const passed = await evaluateCity(mastra, city, model);
      report(city, { verdict: passed ? 'passed' : 'failed' });
      if (!passed) process.exitCode = 1;
    } catch (error) {
      reportError(error, city);
      process.exitCode = 1;
    }
  }
}

async function main() {
  if (!process.env.GOOGLE_API_KEY?.trim()) {
    throw new Error('GOOGLE_API_KEY is required for live evaluations.');
  }
  const model: GeminiModel = `google/${loadConfig().GEMINI_MODEL}`;
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    const mastra = createEvalMastra(app.get(AgentService), model);
    await evaluateCities(mastra, model);
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  reportError(error);
  process.exitCode = 1;
});
