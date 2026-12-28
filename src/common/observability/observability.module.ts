import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AppLoggerService } from './app-logger.service';
import { RunContextInterceptor } from './run-context.interceptor';

@Global()
@Module({
  providers: [
    AppLoggerService,
    {
      provide: APP_INTERCEPTOR,
      useClass: RunContextInterceptor,
    },
  ],
  exports: [AppLoggerService],
})
export class ObservabilityModule {}
