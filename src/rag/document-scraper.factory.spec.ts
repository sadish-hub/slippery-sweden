import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  createDocumentScraper,
  isLiveIngestHttpEnabled,
  loadDefaultIngestFixtures,
} from './document-scraper.factory';

describe('isLiveIngestHttpEnabled', () => {
  const original = process.env.LIVE_INGEST_HTTP;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.LIVE_INGEST_HTTP;
    } else {
      process.env.LIVE_INGEST_HTTP = original;
    }
  });

  it('is false by default (offline CI)', () => {
    delete process.env.LIVE_INGEST_HTTP;
    expect(isLiveIngestHttpEnabled()).toBe(false);
  });

  it('is true when LIVE_INGEST_HTTP=1', () => {
    process.env.LIVE_INGEST_HTTP = '1';
    expect(isLiveIngestHttpEnabled()).toBe(true);
  });
});

describe('loadDefaultIngestFixtures', () => {
  it('loads checked-in 1177 HTML fixture', () => {
    const fixtures = loadDefaultIngestFixtures();
    expect(fixtures['1177']).toContain('halkskydd');
  });
});

describe('createDocumentScraper', () => {
  const originalFetch = globalThis.fetch;
  const fixture1177 = readFileSync(
    resolve(__dirname, '../../test/fixtures/rag/1177-fallskador.html'),
    'utf8',
  );

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.LIVE_INGEST_HTTP;
  });

  it('uses fixtures only when live HTTP is off', async () => {
    const scraper = createDocumentScraper({
      liveHttp: false,
      fixtures: { '1177': fixture1177 },
    });
    const doc = await scraper.fetchDocument('1177');
    expect(doc.html).toContain('halkskydd');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('uses live HTTP when enabled', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      new Response('<html><body>live</body></html>', { status: 200 }),
    );
    const scraper = createDocumentScraper({ liveHttp: true });
    const doc = await scraper.fetchDocument('ntf');
    expect(doc.html).toContain('live');
    expect(globalThis.fetch).toHaveBeenCalled();
  });

  it('falls back to fixture when live HTTP fails and fixture exists', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('offline'));
    const scraper = createDocumentScraper({
      liveHttp: true,
      fixtures: { '1177': fixture1177 },
    });
    const doc = await scraper.fetchDocument('1177');
    expect(doc.html).toContain('halkskydd');
  });

  it('rethrows HTTP failure when no fixture fallback', async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('offline'));
    const scraper = createDocumentScraper({
      liveHttp: true,
      fixtures: {},
    });
    await expect(scraper.fetchDocument('ntf')).rejects.toThrow(/offline/);
  });

  it('accepts optional tracer without changing offline path', async () => {
    const tracer: Tracer = { startSpan: () => ({ setAttributes() {}, end() {} }) };
    const scraper = createDocumentScraper({
      liveHttp: false,
      tracer,
      fixtures: { '1177': fixture1177 },
    });
    const doc = await scraper.fetchDocument('1177');
    expect(doc.sourceId).toBe('1177');
  });
});