import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Span, Tracer } from '../common/observability/tracing.stub';
import { FixtureDocumentScraper, HttpDocumentScraper } from './document-scraper';

describe('FixtureDocumentScraper', () => {
  it('returns catalog metadata for a fixture hit', async () => {
    const scraper = new FixtureDocumentScraper({
      ntf: '<html><body><p>CE-märkta halkskydd</p></body></html>',
    });
    const doc = await scraper.fetchDocument('ntf');
    expect(doc.url).toMatch(/ntf\.se/);
    expect(doc.html).toContain('CE-märkta');
  });

  it('throws when fixture missing', async () => {
    const scraper = new FixtureDocumentScraper({});
    await expect(scraper.fetchDocument('1177')).rejects.toThrow(/no fixture/);
  });
});

describe('HttpDocumentScraper', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('uses tracedFetch with ragIngest tool and source label', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      new Response('<html><body>test</body></html>', { status: 200 }),
    );

    const spans: Array<{ name: string; attrs: Record<string, unknown> }> = [];
    const tracer: Tracer = {
      startSpan(name, attributes) {
        const record = { name, attrs: { ...(attributes ?? {}) } };
        spans.push(record);
        const span: Span = {
          setAttributes(attrs) {
            Object.assign(record.attrs, attrs);
          },
          end() {},
        };
        return span;
      },
    };

    const scraper = new HttpDocumentScraper(tracer);
    const doc = await scraper.fetchDocument('ntf');

    expect(doc.html).toContain('test');
    expect(spans[0]?.name).toBe('tool.http');
    expect(spans[0]?.attrs.tool).toBe('ragIngest');
    expect(spans[0]?.attrs.label).toBe('document-scraper.ntf');
  });
});