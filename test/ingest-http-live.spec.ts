import { describe, expect, it } from 'vitest';
import { createDocumentScraper } from '../src/rag/document-scraper.factory';

const liveIngestHttp =
  process.env.LIVE_INGEST_HTTP === '1' ||
  process.env.LIVE_INGEST_HTTP === 'true';

describe.skipIf(!liveIngestHttp)('live ingest HTTP (opt-in)', () => {
  it('fetches NTF HTML when network is available', async () => {
    const scraper = createDocumentScraper({ liveHttp: true });
    const doc = await scraper.fetchDocument('ntf');
    expect(doc.html.length).toBeGreaterThan(200);
    expect(doc.url).toMatch(/ntf\.se/);
  }, 30_000);
});