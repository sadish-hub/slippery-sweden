import { Module } from '@nestjs/common';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers (history + forecast).
 * TODO: register `fetchWeatherForecast` on Mastra AgentService.
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool],
  exports: [WeatherHistoryTool, WeatherForecastTool],
})
export class WeatherModule {}
