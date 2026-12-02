import { Module } from '@nestjs/common';
import { RoadWeatherTool } from './road-weather.tool';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers (history + forecast + road weather).
 * Mastra AgentService registers fetchWeatherHistory + fetchWeatherForecast.
 * RoadWeatherTool is exported for DI but not registered on the Mastra agent yet.
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
  exports: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
})
export class WeatherModule {}
