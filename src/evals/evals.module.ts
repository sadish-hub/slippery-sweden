import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { EvalsService } from './evals.service';

@Module({
  imports: [AgentModule],
  providers: [EvalsService],
  exports: [EvalsService],
})
export class EvalsModule {}
