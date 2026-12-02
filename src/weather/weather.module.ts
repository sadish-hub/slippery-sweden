import { Module } from '@nestjs/common';
import { WeatherHistoryTool } from './weather-history.tool';

@Module({
  providers: [WeatherHistoryTool],
  exports: [WeatherHistoryTool],
})
export class WeatherModule {}
