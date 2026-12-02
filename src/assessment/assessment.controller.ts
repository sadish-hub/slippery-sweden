import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { AssessmentService } from './assessment.service';
import {
  assessmentRequestSchema,
  type AssessmentRequestDto,
} from './dto/assessment-request.dto';
import type { AssessmentHttpResponseDto } from './dto/assessment-response.dto';

@Controller()
export class AssessmentController {
  constructor(private readonly assessmentService: AssessmentService) {}

  /**
   * POST /assess — slipperiness assessment for a place name.
   * Body: `{ locationName: string }`
   */
  @Post('assess')
  @HttpCode(HttpStatus.CREATED)
  async assess(
    @Body() body: unknown,
  ): Promise<AssessmentHttpResponseDto> {
    const parsed = assessmentRequestSchema.safeParse(body);
    if (!parsed.success) {
      const detail =
        parsed.error.issues.map((i) => i.message).join('; ') ||
        'Invalid request body';
      throw new BadRequestException(detail);
    }

    const request: AssessmentRequestDto = parsed.data;
    return this.assessmentService.assessLocation(request.locationName);
  }
}
