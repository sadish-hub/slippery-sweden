import { describe, expect, it, beforeEach } from 'vitest';
import { AppLoggerService } from './app-logger.service';
import { runWithContext, getRunId } from './run-context';

describe('AppLoggerService', () => {
  let writes: string[];
  let logger: AppLoggerService;

  beforeEach(() => {
    writes = [];
    logger = new AppLoggerService(
      { get: (key: string) => (key === 'LOG_LEVEL' ? 'info' : undefined) } as never,
      {
        write: (line: string) => {
          writes.push(line);
        },
      },
    );
  });

  it('emits a single JSON object per log with level, message, time, and runId', () => {
    runWithContext({ runId: 'run-abc-123' }, () => {
      logger.info('assess.start', { locationName: 'Stockholm' });
    });

    expect(writes).toHaveLength(1);
    const entry = JSON.parse(writes[0]);
    expect(entry.level).toBe('info');
    expect(entry.message).toBe('assess.start');
    expect(entry.runId).toBe('run-abc-123');
    expect(typeof entry.time).toBe('string');
    expect(entry.locationName).toBe('Stockholm');
  });

  it('omits debug logs when LOG_LEVEL is info', () => {
    logger.debug('noisy', { tool: 'geocodeLocation' });
    expect(writes).toHaveLength(0);
  });

  it('never writes raw API key values into log output', () => {
    runWithContext({ runId: 'run-secret' }, () => {
      logger.info('provider.call', {
        GOOGLE_API_KEY: 'AIzaSyMustNotAppear',
        apiKey: 'sk-must-not-appear',
        tool: 'geocodeLocation',
      });
    });

    const raw = writes.join('\n');
    expect(raw).not.toContain('AIzaSyMustNotAppear');
    expect(raw).not.toContain('sk-must-not-appear');
    const entry = JSON.parse(writes[0]);
    expect(entry.GOOGLE_API_KEY).toBe('[REDACTED]');
    expect(entry.apiKey).toBe('[REDACTED]');
    expect(entry.tool).toBe('geocodeLocation');
  });

  it('includes durationMs and tool on tool span-style logs', () => {
    runWithContext({ runId: 'run-tool' }, () => {
      logger.info('tool.exit', {
        tool: 'fetchWeatherHistory',
        durationMs: 42,
        event: 'exit',
      });
    });

    const entry = JSON.parse(writes[0]);
    expect(entry.tool).toBe('fetchWeatherHistory');
    expect(entry.durationMs).toBe(42);
    expect(entry.event).toBe('exit');
    expect(entry.runId).toBe('run-tool');
  });

  it('redacts inline GOOGLE_API_KEY values on assessment.http.end error logs', () => {
    runWithContext({ runId: 'run-assess-err' }, () => {
      logger.error('assessment.http.end', {
        event: 'end',
        runId: 'run-assess-err',
        error: 'GOOGLE_API_KEY=secret-leak Gemini upstream boom',
      });
    });

    const raw = writes.join('\n');
    expect(raw).not.toContain('secret-leak');
    const entry = JSON.parse(writes[0]);
    expect(entry.message).toBe('assessment.http.end');
    expect(entry.error).toBe('GOOGLE_API_KEY=[REDACTED] Gemini upstream boom');
  });
});

describe('runWithContext', () => {
  it('exposes runId via getRunId inside the callback', () => {
    let seen: string | undefined;
    runWithContext({ runId: 'nested-run' }, () => {
      seen = getRunId();
    });
    expect(seen).toBe('nested-run');
    expect(getRunId()).toBeUndefined();
  });
});
