import { Module } from '@nestjs/common';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers.
 * AppModule / Mastra agent wiring remains deferred to the agent-wire WP.
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool],
  exports: [WeatherHistoryTool, WeatherForecastTool],
})
export class WeatherModule {}
