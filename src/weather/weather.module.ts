import { Module } from '@nestjs/common';
import { WeatherHistoryTool } from './weather-history.tool';

/**
 * Nest weather tool providers.
 * TODO(WP-forecast): after forecast merges, also provide/export WeatherForecastTool.
 */
@Module({
  providers: [WeatherHistoryTool],
  exports: [WeatherHistoryTool],
})
export class WeatherModule {}
