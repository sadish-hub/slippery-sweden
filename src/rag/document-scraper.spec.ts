import { describe, expect, it } from 'vitest';
import { FixtureDocumentScraper } from './document-scraper';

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