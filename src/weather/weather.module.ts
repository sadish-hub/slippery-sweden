import { Module } from '@nestjs/common';
import { RoadWeatherTool } from './road-weather.tool';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers (history + forecast + road weather).
 * Mastra AgentService registers fetchWeatherHistory, fetchWeatherForecast,
 * and fetchRoadWeather via these exports.
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
  exports: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
})
export class WeatherModule {}
