import {
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AgentService } from '../agent/agent.service';
import { parseAssessmentResponse } from '../agent/parse-assessment-response';
import {
  AppLoggerService,
  createRunId,
  getRunId,
} from '../common/observability';
import type { AssessmentResponse } from '../common/schemas';
import type { AssessmentHttpResponseDto } from './dto/assessment-response.dto';

type AssessCapable = {
  assessStructured?: (locationName: string) => Promise<AssessmentResponse>;
  assess?: (locationName: string) => Promise<unknown>;
};

@Injectable()
export class AssessmentService {
  constructor(
    private readonly agentService: AgentService,
    @Optional() private readonly logger?: AppLoggerService,
  ) {}

  async assessLocation(locationName: string): Promise<AssessmentHttpResponseDto> {
    const runId = getRunId() ?? createRunId();
    this.logger?.info('assessment.http.start', {
      event: 'start',
      locationName,
      runId,
    });

    try {
      const assessment = await this.invokeAgent(locationName);
      this.logger?.info('assessment.http.end', {
        event: 'end',
        runId,
        riskLevel: assessment.assessment.riskLevel,
      });
      return { ...assessment, runId };
    } catch (error) {
      this.logger?.error('assessment.http.end', {
        event: 'end',
        runId,
        error: error instanceof Error ? error.message : 'unknown',
      });
      throw new ServiceUnavailableException({
        statusCode: 503,
        message: 'Assessment service temporarily unavailable',
        runId,
      });
    }
  }

  private async invokeAgent(locationName: string): Promise<AssessmentResponse> {
    const agent = this.agentService as AssessCapable;

    if (typeof agent.assessStructured === 'function') {
      return agent.assessStructured(locationName);
    }

    if (typeof agent.assess === 'function') {
      const raw = await agent.assess(locationName);
      return parseAssessmentResponse(raw);
    }

    throw new Error('AgentService has no assessStructured or assess method');
  }
}
