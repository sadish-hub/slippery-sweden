import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AppLoggerService } from './app-logger.service';
import { RunContextInterceptor } from './run-context.interceptor';
import { createTracer } from './tracing.factory';
import type { Tracer } from './tracing.stub';

export const TRACER = Symbol('TRACER');

@Global()
@Module({
  providers: [
    AppLoggerService,
    {
      provide: TRACER,
      useFactory: (config: ConfigService): Tracer =>
        createTracer({
          otelEnabled: config.get<boolean>('OTEL_ENABLED') ?? false,
          nodeEnv: config.get<string>('NODE_ENV') ?? 'development',
          serviceName:
            config.get<string>('OTEL_SERVICE_NAME') ?? 'slippery-sweden',
        }),
      inject: [ConfigService],
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: RunContextInterceptor,
    },
  ],
  exports: [AppLoggerService, TRACER],
})
export class ObservabilityModule {}
