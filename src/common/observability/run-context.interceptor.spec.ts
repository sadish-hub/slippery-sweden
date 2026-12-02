import { describe, expect, it, vi } from 'vitest';
import { of, lastValueFrom, throwError } from 'rxjs';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { AppLoggerService } from './app-logger.service';
import { getRunId } from './run-context';
import { RunContextInterceptor } from './run-context.interceptor';

function mockHttpContext(options?: {
  response?: { setHeader: ReturnType<typeof vi.fn>; statusCode?: number };
  request?: {
    method?: string;
    url?: string;
    headers?: Record<string, string | undefined>;
  };
}) {
  const res = options?.response ?? { setHeader: vi.fn(), statusCode: 200 };
  const req = {
    method: 'GET',
    url: '/health',
    headers: {},
    ...options?.request,
  };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

describe('RunContextInterceptor', () => {
  it('binds a uuid runId for the request handler lifetime', async () => {
    const interceptor = new RunContextInterceptor();
    let seen: string | undefined;
    const next: CallHandler = {
      handle: () => {
        seen = getRunId();
        return of({ ok: true });
      },
    };

    await lastValueFrom(interceptor.intercept(mockHttpContext(), next));

    expect(seen).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(getRunId()).toBeUndefined();
  });

  it('sets x-run-id response header to the same runId', async () => {
    const interceptor = new RunContextInterceptor();
    const setHeader = vi.fn();
    let seen: string | undefined;
    const next: CallHandler = {
      handle: () => {
        seen = getRunId();
        return of({ ok: true });
      },
    };

    await lastValueFrom(
      interceptor.intercept(
        mockHttpContext({ response: { setHeader, statusCode: 200 } }),
        next,
      ),
    );

    expect(setHeader).toHaveBeenCalledWith('x-run-id', seen);
  });

  it('reuses an incoming x-run-id request header when present', async () => {
    const interceptor = new RunContextInterceptor();
    const setHeader = vi.fn();
    let seen: string | undefined;
    const next: CallHandler = {
      handle: () => {
        seen = getRunId();
        return of({ ok: true });
      },
    };

    await lastValueFrom(
      interceptor.intercept(
        mockHttpContext({
          response: { setHeader, statusCode: 200 },
          request: {
            method: 'GET',
            url: '/health',
            headers: { 'x-run-id': 'client-run-fixed' },
          },
        }),
        next,
      ),
    );

    expect(seen).toBe('client-run-fixed');
    expect(setHeader).toHaveBeenCalledWith('x-run-id', 'client-run-fixed');
  });

  it('logs http.request start/end with method, path, statusCode, durationMs', async () => {
    const writes: string[] = [];
    const logger = new AppLoggerService(
      { get: () => 'info' } as never,
      { write: (line) => writes.push(line) },
    );
    const interceptor = new RunContextInterceptor(logger);
    const next: CallHandler = {
      handle: () => of({ status: 'ok' }),
    };

    await lastValueFrom(
      interceptor.intercept(
        mockHttpContext({
          response: { setHeader: vi.fn(), statusCode: 200 },
          request: { method: 'GET', url: '/health', headers: {} },
        }),
        next,
      ),
    );

    const entries = writes.map((line) => JSON.parse(line));
    const start = entries.find((e) => e.message === 'http.request.start');
    const end = entries.find((e) => e.message === 'http.request.end');
    expect(start).toBeDefined();
    expect(end).toBeDefined();
    expect(start.method).toBe('GET');
    expect(start.path).toBe('/health');
    expect(start.runId).toBeTruthy();
    expect(end.runId).toBe(start.runId);
    expect(end.statusCode).toBe(200);
    expect(typeof end.durationMs).toBe('number');
    expect(writes.join('\n')).not.toMatch(/AIza|sk-|api[_-]?key\s*[:=]/i);
  });

  it('logs http.request.end as error when the handler fails', async () => {
    const writes: string[] = [];
    const logger = new AppLoggerService(
      { get: () => 'info' } as never,
      { write: (line) => writes.push(line) },
    );
    const interceptor = new RunContextInterceptor(logger);
    const next: CallHandler = {
      handle: () => throwError(() => new Error('boom')),
    };

    await expect(
      lastValueFrom(
        interceptor.intercept(
          mockHttpContext({
            response: { setHeader: vi.fn(), statusCode: 500 },
            request: { method: 'GET', url: '/health', headers: {} },
          }),
          next,
        ),
      ),
    ).rejects.toThrow('boom');

    const end = writes.map((line) => JSON.parse(line)).find(
      (e) => e.message === 'http.request.end',
    );
    expect(end?.level).toBe('error');
    expect(end?.error).toBe('boom');
    expect(typeof end?.durationMs).toBe('number');
  });
});
