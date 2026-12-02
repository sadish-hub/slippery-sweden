import { Module } from '@nestjs/common';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';

@Module({
  providers: [WeatherHistoryTool, WeatherForecastTool],
  exports: [WeatherHistoryTool, WeatherForecastTool],
})
export class WeatherModule {}
