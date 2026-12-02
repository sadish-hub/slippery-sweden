import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Agent } from '@mastra/core/agent';
import { GeocodingTool, geocodingInputSchema } from '../geocoding/geocoding.tool';
import {
  WeatherHistoryTool,
  weatherHistoryInputSchema,
} from '../weather';

@Injectable()
export class AgentService {
  private agent: Agent;
  private geocodingTool: GeocodingTool;
  private weatherHistoryTool: WeatherHistoryTool;

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() geocodingTool?: GeocodingTool,
    @Optional() weatherHistoryTool?: WeatherHistoryTool,
  ) {
    const modelName =
      this.configService?.get<string>('GEMINI_MODEL') ||
      process.env.GEMINI_MODEL ||
      'gemini-3.8-flash';
    this.geocodingTool = geocodingTool ?? new GeocodingTool();
    this.weatherHistoryTool =
      weatherHistoryTool ?? new WeatherHistoryTool();

    // TODO(WP-forecast): inject WeatherForecastTool when available and register
    // tools.fetchWeatherForecast (mirror fetchWeatherHistory below).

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
2. Call fetchWeatherHistory with those coordinates (typically hoursBack 24–48) before assessing slipperiness
3. Cite specific data points in your reasoning
4. Provide clear risk level (LOW/MODERATE/HIGH)
5. Recommend footwear (dubbdäck skor for ice, vattentäta kängor for slush, etc.)

Remember: Safety first, but keep it friendly. A little humor helps people remember the advice!`,
      model: `google/${modelName}`,
      tools: {
        geocodeLocation: {
          description:
            'Convert a location name to latitude/longitude coordinates. Use this first to get coordinates for the location before assessing conditions.',
          parameters: geocodingInputSchema,
          execute: async (input: unknown) => this.geocodingTool.execute(input as never),
        },
        fetchWeatherHistory: {
          description:
            'Fetch recent SMHI weather observations (air temp, precipitation, wind) for coordinates. Call after geocodeLocation and before assessing slipperiness.',
          parameters: weatherHistoryInputSchema,
          execute: async (input: unknown) =>
            this.weatherHistoryTool.execute(input as never),
        },
        // TODO(WP-forecast): fetchWeatherForecast — register when WeatherForecastTool ships
      },
    });
  }

  getAgent(): Agent {
    return this.agent;
  }

  async assess(locationName: string) {
    const result = await this.agent.generate(
      `Assess slipperiness for: ${locationName}`,
    );
    return result;
  }
}
