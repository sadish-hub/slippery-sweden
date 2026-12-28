import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('fetches catalog HTML over HTTP', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      new Response('<html><body>test</body></html>', { status: 200 }),
    );

    const scraper = new HttpDocumentScraper();
    const doc = await scraper.fetchDocument('ntf');

    expect(doc.html).toContain('test');
    expect(globalThis.fetch).toHaveBeenCalled();
  });
});
