import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Optional,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { AppLoggerService } from './app-logger.service';
import { createRunId, runWithContext } from './run-context';

type HttpRequestLike = {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
};

type HttpResponseLike = {
  statusCode?: number;
  setHeader?: (name: string, value: string) => void;
};

function headerValue(
  headers: HttpRequestLike['headers'],
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' && raw.length > 0 ? raw : undefined;
}

/**
 * Binds a per-request runId via AsyncLocalStorage so structured logs
 * from handlers and nested tool calls share one correlation id.
 * Lightweight stand-in until full OTel lands (Phase 4).
 */
@Injectable()
export class RunContextInterceptor implements NestInterceptor {
  constructor(@Optional() private readonly logger?: AppLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<HttpRequestLike>();
    const response = http.getResponse<HttpResponseLike>();

    const incoming = headerValue(request?.headers, 'x-run-id');
    const runId = incoming ?? createRunId();
    response?.setHeader?.('x-run-id', runId);

    const method = request?.method ?? 'UNKNOWN';
    const path = request?.url ?? '';
    const started = Date.now();

    return new Observable((subscriber) => {
      runWithContext({ runId }, () => {
        this.logger?.info('http.request.start', {
          event: 'start',
          method,
          path,
        });

        next.handle().subscribe({
          next: (value) => subscriber.next(value),
          error: (err) => {
            this.logger?.error('http.request.end', {
              event: 'end',
              method,
              path,
              statusCode: response?.statusCode,
              durationMs: Date.now() - started,
              error: err instanceof Error ? err.message : 'unknown',
            });
            subscriber.error(err);
          },
          complete: () => {
            this.logger?.info('http.request.end', {
              event: 'end',
              method,
              path,
              statusCode: response?.statusCode ?? 200,
              durationMs: Date.now() - started,
            });
            subscriber.complete();
          },
        });
      });
    });
  }
}
