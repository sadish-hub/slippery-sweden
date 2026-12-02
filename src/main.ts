import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { loadConfig } from './common/config/app.config';
import { maybeInitOpenTelemetry } from './common/observability/otel.bootstrap';

async function bootstrap() {
  maybeInitOpenTelemetry(loadConfig());
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('PORT') ?? 3000;
  await app.listen(port);
}

void bootstrap();
