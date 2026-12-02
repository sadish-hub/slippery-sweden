import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Agent } from '@mastra/core/agent';
import { AppLoggerService } from '../common/observability/app-logger.service';
import {
  createRunId,
  getRunId,
  runWithContext,
} from '../common/observability/run-context';
import { GeocodingTool, geocodingInputSchema } from '../geocoding/geocoding.tool';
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
import { parseAssessmentResponse } from './parse-assessment-response';

@Injectable()
export class AgentService {
  private agent: Agent;
  private geocodingTool: GeocodingTool;
  private weatherHistoryTool: WeatherHistoryTool;
  private weatherForecastTool: WeatherForecastTool;
  private roadWeatherTool: RoadWeatherTool;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() geocodingTool?: GeocodingTool,
    @Optional() weatherHistoryTool?: WeatherHistoryTool,
    @Optional() weatherForecastTool?: WeatherForecastTool,
    @Optional() roadWeatherTool?: RoadWeatherTool,
    @Optional() private readonly logger?: AppLoggerService,
  ) {
    const modelName =
      this.configService?.get<string>('GEMINI_MODEL') ||
      process.env.GEMINI_MODEL ||
      'gemini-3.8-flash';
    this.geocodingTool = geocodingTool ?? new GeocodingTool();
    this.weatherHistoryTool =
      weatherHistoryTool ?? new WeatherHistoryTool();
    this.weatherForecastTool =
      weatherForecastTool ?? new WeatherForecastTool();
    this.roadWeatherTool = roadWeatherTool ?? new RoadWeatherTool();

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
2. Call fetchWeatherHistory with those coordinates (typically hoursBack 24–48)
3. Call fetchWeatherForecast with those coordinates for the next ~24h outlook
4. Optionally call fetchRoadWeather with { lat, lon, radiusKm } for nearby Trafikverket road-surface readings after geocode. If status is skipped or unavailable (e.g. missing API key / no stations), continue using SMHI history + forecast only — do not fail the assessment
5. Assess slipperiness using history + forecast (and road weather when status is ok); cite specific data points
6. Provide clear risk level (LOW/MODERATE/HIGH)
7. Recommend footwear (dubbdäck skor for ice, vattentäta kängor for slush, etc.)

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
      },
    });
  }

  getAgent(): Agent {
    return this.agent;
  }

  /**
   * Generate with Mastra structuredOutput (AssessmentResponse Zod schema),
   * then post-parse/validate. Preserves ALS runId correlation when present.
   */
  async assess(locationName: string): Promise<AssessmentResponse> {
    const existingRunId = getRunId();
    if (existingRunId) {
      return this.runAssess(locationName);
    }
    return runWithContext({ runId: createRunId() }, () =>
      this.runAssess(locationName),
    );
  }

  private async runAssess(locationName: string): Promise<AssessmentResponse> {
    const started = Date.now();
    this.logger?.info('assess.start', {
      event: 'start',
      locationName,
    });
    try {
      const result = await this.agent.generate(
        `Assess slipperiness for: ${locationName}. Respond with a structured AssessmentResponse JSON object including location, assessment (riskLevel, primaryCondition, reasoning, confidence), advice (footwear), and dataContext.`,
        {
          structuredOutput: {
            schema: assessmentResponseSchema,
          },
        },
      );
      const assessment = parseAssessmentResponse(result);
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
  ): Promise<T> {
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
      throw error;
    }
  }

  /** Alias for assess — structured AssessmentResponse with runId correlation. */
  async assessStructured(locationName: string): Promise<AssessmentResponse> {
    return this.assess(locationName);
  }
}
