import { Module } from '@nestjs/common';
import { GeocodingTool } from './geocoding.tool';

@Module({
  providers: [GeocodingTool],
  exports: [GeocodingTool],
})
export class GeocodingModule {}
