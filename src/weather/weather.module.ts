import { Module } from '@nestjs/common';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers (history + forecast).
 * Mastra AgentService registers fetchWeatherHistory + fetchWeatherForecast.
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool],
  exports: [WeatherHistoryTool, WeatherForecastTool],
})
export class WeatherModule {}
