import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { redactSecrets } from './redact';
import { getRunId } from './run-context';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export type LogSink = {
  write(line: string): void;
};

const defaultSink: LogSink = {
  write(line: string) {
    process.stdout.write(`${line}\n`);
  },
};

@Injectable()
export class AppLoggerService {
  private readonly minLevel: LogLevel;
  private readonly sink: LogSink;

  constructor(
    @Optional() configService?: ConfigService,
    @Optional() sink?: LogSink,
  ) {
    const configured = configService?.get<string>('LOG_LEVEL');
    this.minLevel =
      configured === 'debug' ||
      configured === 'info' ||
      configured === 'warn' ||
      configured === 'error'
        ? configured
        : 'info';
    this.sink = sink ?? defaultSink;
  }

  debug(message: string, fields?: Record<string, unknown>): void {
    this.log('debug', message, fields);
  }

  info(message: string, fields?: Record<string, unknown>): void {
    this.log('info', message, fields);
  }

  warn(message: string, fields?: Record<string, unknown>): void {
    this.log('warn', message, fields);
  }

  error(message: string, fields?: Record<string, unknown>): void {
    this.log('error', message, fields);
  }

  private log(
    level: LogLevel,
    message: string,
    fields?: Record<string, unknown>,
  ): void {
    if (LEVEL_RANK[level] < LEVEL_RANK[this.minLevel]) {
      return;
    }

    const knownSecrets = this.collectKnownSecrets(fields);
    const safeFields = fields
      ? (redactSecrets(fields, { knownSecrets }) as Record<string, unknown>)
      : undefined;

    const entry: Record<string, unknown> = {
      level,
      message,
      time: new Date().toISOString(),
      runId: getRunId(),
      ...safeFields,
    };

    this.sink.write(JSON.stringify(entry));
  }

  private collectKnownSecrets(
    fields?: Record<string, unknown>,
  ): string[] {
    const secrets: string[] = [];
    const walk = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      for (const [key, nested] of Object.entries(
        value as Record<string, unknown>,
      )) {
        if (
          typeof nested === 'string' &&
          nested.length > 0 &&
          /api[_-]?key|authorization|password|secret|token/i.test(key)
        ) {
          secrets.push(nested);
        } else {
          walk(nested);
        }
      }
    };
    walk(fields);
    return secrets;
  }
}
