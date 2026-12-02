import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgentModule } from './agent/agent.module';
import { AppController } from './app.controller';
import { loadConfig } from './common/config/app.config';
import { EvalsModule } from './evals/evals.module';
import { GeocodingModule } from './geocoding/geocoding.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [() => loadConfig()],
    }),
    GeocodingModule,
    AgentModule,
    EvalsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
