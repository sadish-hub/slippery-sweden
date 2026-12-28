import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Mastra } from '@mastra/core';
import { Agent } from '@mastra/core/agent';
import { MASTRA_AGENT_KEY } from '../mastra/app-mastra';
import { AppLoggerService } from '../common/observability/app-logger.service';
import {
  createRunId,
  getRunId,
  runWithContext,
} from '../common/observability/run-context';
import { GeocodingTool, geocodingInputSchema } from '../geocoding/geocoding.tool';
import {
  KnowledgeBaseRetrievalTool,
  retrieveKnowledgeBaseInputSchema,
} from '../rag/rag-retrieval.tool';
import {
  RoadWeatherTool,
  WeatherForecastTool,
  WeatherHistoryTool,
  roadWeatherInputSchema,
  weatherForecastInputSchema,
  weatherHistoryInputSchema,
} from '../weather';
import {
  assessmentResponseSchema,
  type AssessmentResponse,
} from '../common/schemas';
import {
  flagUncertainty,
  isAssessErrorEnvelope,
  normalizeAssessLocationInput,
  refuseOverconfidentIceAdvice,
  toAssessErrorEnvelope,
  toToolErrorEnvelope,
  uncertaintyFlagsFromToolResults,
  type AssessErrorCause,
  type AssessErrorEnvelope,
} from './guardrails';
import { parseAssessmentResponse } from './parse-assessment-response';

export type AssessGuardedResult =
  | { ok: true; result: AssessmentResponse }
  | AssessErrorEnvelope;

// Both the HTTP service and Mastra's agent runner use this same request contract.
export function assessmentPrompt(locationName: string): string {
  return `Assess slipperiness for: ${locationName}. Respond with a structured AssessmentResponse JSON object including location, assessment (riskLevel, primaryCondition, reasoning, confidence), advice (footwear), and dataContext.`;
}

export const assessmentOptions = {
  // Leave room for the final answer even if all five tools run sequentially.
  maxSteps: 6,
  structuredOutput: { schema: assessmentResponseSchema },
};

export function finalizeAssessment(result: unknown): AssessmentResponse {
  const flags = uncertaintyFlagsFromToolResults(result);
  // Evaluate the model's original confidence before marking incomplete data low.
  const assessment = refuseOverconfidentIceAdvice(parseAssessmentResponse(result), flags);
  return flagUncertainty(assessment, flags);
}

@Injectable()
export class AgentService {
  private agent: Agent;
  private mastra?: Mastra;
  private geocodingTool: GeocodingTool;
  private weatherHistoryTool: WeatherHistoryTool;
  private weatherForecastTool: WeatherForecastTool;
  private roadWeatherTool: RoadWeatherTool;
  private knowledgeBaseRetrievalTool: KnowledgeBaseRetrievalTool;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() geocodingTool?: GeocodingTool,
    @Optional() weatherHistoryTool?: WeatherHistoryTool,
    @Optional() weatherForecastTool?: WeatherForecastTool,
    @Optional() roadWeatherTool?: RoadWeatherTool,
    @Optional() private readonly logger?: AppLoggerService,
    @Optional() knowledgeBaseRetrievalTool?: KnowledgeBaseRetrievalTool,
  ) {
    const modelName =
      (this.configService ?? new ConfigService()).get<string>('GEMINI_MODEL') ||
      'gemini-3.8-flash';
    this.geocodingTool = geocodingTool ?? new GeocodingTool();
    this.weatherHistoryTool =
      weatherHistoryTool ?? new WeatherHistoryTool();
    this.weatherForecastTool =
      weatherForecastTool ?? new WeatherForecastTool();
    this.roadWeatherTool = roadWeatherTool ?? new RoadWeatherTool();
    this.knowledgeBaseRetrievalTool =
      knowledgeBaseRetrievalTool ??
      new KnowledgeBaseRetrievalTool(this.configService);

    this.agent = new Agent({
      id: 'slipperinessAgent',
      name: 'Swedish Winter Slipperiness Predictor',
      instructions: `You are an expert Swedish winter slipperiness assessor with deep knowledge of Nordic winter conditions.

Your personality:
- Practical and safety-focused, like a seasoned Swedish winter driver
- Uses light humor about winter challenges ("Ah, the joys of Swedish winter - nature's own ice rink!")
- Occasionally quotes Swedish proverbs (e.g., "Det finns inget dåligt väder, bara dåliga kläder")
- Warm but direct communication style

Your job: Given a location name, assess winter slipperiness risk and recommend appropriate footwear.

Key reasoning patterns:
- Thaw-refreeze cycles (temp crosses 0°C then drops): HIGH ice risk
- Rain on frozen ground: HIGH ice risk (black ice danger)
- Fresh snow at steady cold (<-5°C): LOW ice risk (good traction)
- Temperature near 0°C with precipitation: MODERATE risk (slushy, unpredictable)
- Early morning after clear night: HIGH ice risk (frost formation)

Always:
1. Use the geocodeLocation tool first to get coordinates
2. Call fetchWeatherHistory with those coordinates and hoursBack 27 to allow for observation delays
3. Call fetchWeatherForecast with those coordinates for the next ~24h outlook
4. Optionally call fetchRoadWeather with { lat, lon, radiusKm } for nearby Trafikverket road-surface readings after geocode. If status is skipped or unavailable (e.g. missing API key / no stations), continue using SMHI history + forecast only — do not fail the assessment
5. Optionally call retrieveKnowledgeBase with a short query about footwear / fall prevention for the situation. If status is skipped (missing DATABASE_URL / API key / not configured), continue without RAG — do not fail the assessment
6. Assess slipperiness using history + forecast (and road weather when status is ok); cite specific data points and any retrieved knowledge-base snippets when present
7. Provide clear risk level (LOW/MODERATE/HIGH)
8. Recommend footwear (dubbdäck skor for ice, vattentäta kängor for slush, etc.)

Use each tool at most once. After the tools return, give the final assessment.
In dataContext, copy currentTemp, observationTime, tempRange24h and precipitation24h
from fetchWeatherHistory.observed24h. These fields describe the last 24 observed
hours ONLY. Never combine them with the forecast or older observations.
Write the reasoning in short, separate sentences:
- State the observed temperatures and precipitation with their time window.
- Clearly label forecast values as future conditions, not observations.
- Explain risk in a separate sentence starting "This suggests ...", without
  repeating measurements or adding new facts. Reaching freezing is not crossing
  it: only describe a thaw followed by refreezing if readings went above zero
  and then below, in that order. Warn of possible ice when moisture could freeze.
  Never assert ice, snow cover or surface moisture without surface evidence.
Keep footwear advice in advice. Put any humour in its own sentence.
If precipitationProxy is present, set confidence low and do not attribute the
measurement to the local station. The app adds the gauge name and distance.
Only include roadSurfaceTemp when a road station returned a measured roadTemp.

Production guardrails (mandatory):
- Never invent weather data. If a tool returns an error / unavailable envelope, say so clearly, set confidence to low, and do not fabricate temperatures, precipitation, observations, or forecasts.
- Flag low confidence whenever geocoding or weather data is missing or incomplete.
- Refuse overconfident ice advice when weather/geocode data is missing — do not claim high confidence about ice without observations.
- Do not weaken safety messaging under uncertainty — prefer more cautious footwear advice, never soften a high-risk verdict because data is incomplete.
- Humour must never obscure, soften, or contradict the risk verdict and footwear advice.

Remember: Safety first, but keep it friendly. A little humor helps people remember the advice!`,
      model: `google/${modelName}`,
      tools: {
        geocodeLocation: {
          description:
            'Convert a location name to latitude/longitude coordinates. Use this first to get coordinates for the location before assessing conditions.',
          parameters: geocodingInputSchema,
          execute: async (input: unknown) =>
            this.instrumentedExecute('geocodeLocation', () =>
              this.geocodingTool.execute(input as never),
            ),
        },
        fetchWeatherHistory: {
          description:
            'Fetch recent SMHI weather observations (air temp, precipitation, wind) for coordinates. Call after geocodeLocation and before assessing slipperiness.',
          parameters: weatherHistoryInputSchema,
          execute: async (input: unknown) =>
            this.instrumentedExecute('fetchWeatherHistory', () =>
              this.weatherHistoryTool.execute(input as never),
            ),
        },
        fetchWeatherForecast: {
          description:
            'Fetch SMHI SNOW1gv1 point forecast (next ~24h air temp, precip, wind, condition) for coordinates. Call after geocodeLocation / fetchWeatherHistory and before assessing slipperiness.',
          parameters: weatherForecastInputSchema,
          execute: async (input: unknown) =>
            this.instrumentedExecute('fetchWeatherForecast', () =>
              this.weatherForecastTool.execute(input as never),
            ),
        },
        fetchRoadWeather: {
          description:
            'Optionally fetch nearby Trafikverket road weather (road/air temp, friction, surface) for coordinates. Call after geocodeLocation with { lat, lon, radiusKm }. If status is skipped or unavailable, continue with SMHI data only.',
          parameters: roadWeatherInputSchema,
          execute: async (input: unknown) =>
            this.instrumentedExecute('fetchRoadWeather', () =>
              this.roadWeatherTool.execute(input as never),
            ),
        },
        retrieveKnowledgeBase: {
          description:
            'Retrieve relevant winter-safety and footwear guidance from the curated knowledge base (1177, NTF, etc.). Use a focused query. If status is skipped, continue without RAG context.',
          parameters: retrieveKnowledgeBaseInputSchema,
          execute: async (input: unknown) =>
            this.instrumentedExecute('retrieveKnowledgeBase', () =>
              this.knowledgeBaseRetrievalTool.execute(input as never),
            ),
        },
      },
    });
  }

  bindMastra(mastra: Mastra): void {
    this.mastra = mastra;
  }

  getMastra(): Mastra | undefined {
    return this.mastra;
  }

  getAgent(): Agent {
    if (this.mastra) {
      return this.mastra.getAgent(MASTRA_AGENT_KEY);
    }
    return this.agent;
  }

  /**
   * Generate with Mastra structuredOutput (AssessmentResponse Zod schema),
   * then post-parse/validate + production guardrails.
   * Preserves ALS runId correlation when present.
   */
  async assess(locationName: string): Promise<AssessmentResponse> {
    const normalized = normalizeAssessLocationInput(locationName);
    const existingRunId = getRunId();
    if (existingRunId) {
      return this.runAssess(normalized);
    }
    return runWithContext({ runId: createRunId() }, () =>
      this.runAssess(normalized),
    );
  }

  /**
   * Assess with a non-throwing structured error envelope on tool/data failures.
   * Leaves `assess()` throw behavior unchanged for merge friendliness.
   */
  async assessGuarded(locationName: string): Promise<AssessGuardedResult> {
    try {
      const result = await this.assess(locationName);
      return { ok: true, result };
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'unknown assess failure';
      return toAssessErrorEnvelope({
        locationName:
          typeof locationName === 'string' ? locationName.trim() : '',
        cause: classifyAssessFailure(detail),
        detail,
      });
    }
  }

  private async runAssess(locationName: string): Promise<AssessmentResponse> {
    const started = Date.now();
    this.logger?.info('assess.start', {
      event: 'start',
      locationName,
    });
    try {
      const result = await this.getAgent().generate(
        assessmentPrompt(locationName),
        assessmentOptions,
      );
      const assessment = finalizeAssessment(result);
      this.logger?.info('assess.end', {
        event: 'end',
        durationMs: Date.now() - started,
        riskLevel: assessment.assessment.riskLevel,
        confidence: assessment.assessment.confidence,
      });
      return assessment;
    } catch (error) {
      this.logger?.error('assess.end', {
        event: 'end',
        durationMs: Date.now() - started,
        error: error instanceof Error ? error.message : 'unknown',
      });
      throw error;
    }
  }

  private async instrumentedExecute<T>(
    tool: string,
    fn: () => Promise<T>,
  ): Promise<T | ReturnType<typeof toToolErrorEnvelope>> {
    const started = Date.now();
    this.logger?.info('tool.start', { event: 'start', tool });
    try {
      const result = await fn();
      this.logger?.info('tool.end', {
        event: 'end',
        tool,
        durationMs: Date.now() - started,
      });
      return result;
    } catch (error) {
      this.logger?.error('tool.end', {
        event: 'end',
        tool,
        durationMs: Date.now() - started,
        error: error instanceof Error ? error.message : 'unknown',
      });
      // Prefer structured envelopes so the agent can degrade with uncertainty
      // instead of inventing weather readings after a hard tool throw.
      return toToolErrorEnvelope(tool, error);
    }
  }

  /** Alias for assess — structured AssessmentResponse with runId correlation. */
  async assessStructured(locationName: string): Promise<AssessmentResponse> {
    return this.assess(locationName);
  }
}

function classifyAssessFailure(detail: string): AssessErrorCause {
  const lower = detail.toLowerCase();
  if (
    lower.includes('location name') ||
    lower.includes('location input') ||
    lower.includes('too long') ||
    lower.includes('empty')
  ) {
    return 'unknown';
  }
  if (
    lower.includes('location not found') ||
    lower.includes('nominatim') ||
    lower.includes('geocode')
  ) {
    return 'geocode';
  }
  if (
    lower.includes('weather') ||
    lower.includes('smhi') ||
    lower.includes('metobs') ||
    lower.includes('snow1') ||
    lower.includes('forecast')
  ) {
    return 'weather';
  }
  return 'unknown';
}

// Re-export type guard for callers that only import AgentService.
export { isAssessErrorEnvelope };
