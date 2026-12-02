import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgentModule } from './agent/agent.module';
import { AppController } from './app.controller';
import { AssessmentModule } from './assessment/assessment.module';
import { loadConfig } from './common/config/app.config';
import { ObservabilityModule } from './common/observability';
import { EvalsModule } from './evals/evals.module';
import { GeocodingModule } from './geocoding/geocoding.module';
import { WeatherModule } from './weather';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [() => loadConfig()],
    }),
    ObservabilityModule,
    GeocodingModule,
    WeatherModule,
    AgentModule,
    EvalsModule,
    AssessmentModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
