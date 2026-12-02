import { Module } from '@nestjs/common';
import { GeocodingModule } from '../geocoding/geocoding.module';
import { RagModule } from '../rag/rag.module';
import { WeatherModule } from '../weather';
import { AgentService } from './agent.service';

@Module({
  imports: [GeocodingModule, WeatherModule, RagModule],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
