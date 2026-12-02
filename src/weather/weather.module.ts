import { Module } from '@nestjs/common';
import { RoadWeatherTool } from './road-weather.tool';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers (history + forecast + optional road weather).
 * Mastra AgentService currently registers fetchWeatherHistory + fetchWeatherForecast.
 * Integration: also register `fetchRoadWeather` via RoadWeatherTool (graceful skip without key).
 */
@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
  exports: [WeatherHistoryTool, WeatherForecastTool, RoadWeatherTool],
})
export class WeatherModule {}
