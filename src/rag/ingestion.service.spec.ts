import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FixtureDocumentScraper } from './document-scraper';
import { IngestionService } from './ingestion.service';

const FIXTURE_1177 = resolve(
  __dirname,
  '../../test/fixtures/rag/1177-fallskador.html',
);

describe('IngestionService', () => {
  const html = readFileSync(FIXTURE_1177, 'utf8');
  const scraper = new FixtureDocumentScraper({ '1177': html });
  const service = new IngestionService(scraper);

  it('strips navigation and extracts halkskydd guidance from 1177 fixture', async () => {
    const chunks = await service.ingestSource('1177');
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    const text = chunks.map((c) => c.content).join(' ');
    expect(text).toMatch(/halkskydd/i);
    expect(text).toMatch(/broddar/i);
    expect(text).not.toMatch(/site-nav/);
  });

  it('preserves section headings in chunk metadata', async () => {
    const chunks = await service.ingestSource('1177');
    const prevention = chunks.find((c) =>
      c.section.toLowerCase().includes('förebygga'),
    );
    expect(prevention).toBeDefined();
    expect(prevention!.content).toMatch(/sand/i);
  });

  it('assigns stable chunk ids and monotonic index', async () => {
    const chunks = await service.ingestSource('1177');
    for (let i = 0; i < chunks.length; i++) {
      expect(chunks[i]!.index).toBe(i);
      expect(chunks[i]!.chunkId).toBe(`1177-${i}`);
    }
  });

  it('uses catalog URL and title', async () => {
    const chunks = await service.ingestSource('1177');
    expect(chunks[0]!.url).toMatch(/1177\.se/);
    expect(chunks[0]!.title.length).toBeGreaterThan(0);
  });
});

describe('IngestionService chunking', () => {
  it('merges short paragraphs and applies overlap between chunks', () => {
    const longBody = Array.from({ length: 40 }, (_, i) => (
      `<p>Paragraph ${i} about winter safety and footwear on icy sidewalks in Sweden.</p>`
    )).join('\n');
    const html = `<html><body><h2>Tips</h2>${longBody}</body></html>`;
    const service = new IngestionService(
      new FixtureDocumentScraper({ seniorval: html }),
    );
    const chunks = service.chunkDocument({
      sourceId: 'seniorval',
      url: 'https://seniorval.se/tips',
      title: 'Tips',
      html,
      fetchedAt: new Date().toISOString(),
      plainText: IngestionService.extractPlainText(html),
    });
    expect(chunks.length).toBeGreaterThan(1);
    const joined = chunks.map((c) => c.content).join(' ');
    expect(joined).toContain('Paragraph 0');
    expect(joined).toContain('Paragraph 39');
  });
});