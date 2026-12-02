import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AppLoggerService } from './app-logger.service';
import { RunContextInterceptor } from './run-context.interceptor';
import { defaultTracer, type Tracer } from './tracing.stub';

export const TRACER = Symbol('TRACER');

@Global()
@Module({
  providers: [
    AppLoggerService,
    {
      provide: TRACER,
      useValue: defaultTracer as Tracer,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RunContextInterceptor,
    },
  ],
  exports: [AppLoggerService, TRACER],
})
export class ObservabilityModule {}
