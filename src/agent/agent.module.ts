import { Module } from '@nestjs/common';
import { GeocodingModule } from '../geocoding/geocoding.module';
import { AgentService } from './agent.service';

@Module({
  imports: [GeocodingModule],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
