import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeocodingModule } from '../geocoding/geocoding.module';
import { createAppMastra } from '../mastra/app-mastra';
import { RagModule } from '../rag/rag.module';
import { WeatherModule } from '../weather';
import { AgentService } from './agent.service';

export const MASTRA = Symbol('MASTRA');

@Module({
  imports: [GeocodingModule, WeatherModule, RagModule],
  providers: [
    AgentService,
    {
      provide: MASTRA,
      useFactory: (agentService: AgentService, config: ConfigService) => {
        const mastra = createAppMastra({
          agent: agentService.getAgent(),
          nodeEnv: config.get<string>('NODE_ENV') ?? 'development',
          storageUrl: config.get<string>('MASTRA_STORAGE_URL'),
        });
        agentService.bindMastra(mastra);
        return mastra;
      },
      inject: [AgentService, ConfigService],
    },
  ],
  exports: [AgentService, MASTRA],
})
export class AgentModule {}
