import { describe, expect, it } from 'vitest';
import {
  documentChunkSchema,
  knowledgeSourceIdSchema,
  ragSourceCatalog,
  scrapedDocumentSchema,
} from './ingest.schemas';

describe('ingest.schemas', () => {
  it('accepts all four Phase 3 source ids', () => {
    for (const id of ['1177', 'ntf', 'trafikverket', 'seniorval'] as const) {
      expect(knowledgeSourceIdSchema.parse(id)).toBe(id);
    }
  });

  it('rejects unknown source id', () => {
    expect(() => knowledgeSourceIdSchema.parse('wikipedia')).toThrow();
  });

  it('catalog has URLs for every source', () => {
    for (const id of knowledgeSourceIdSchema.options) {
      const entry = ragSourceCatalog[id];
      expect(entry.url).toMatch(/^https:\/\//);
      expect(entry.title.length).toBeGreaterThan(0);
    }
  });

  it('parsed scraped document carries metadata', () => {
    const doc = scrapedDocumentSchema.parse({
      sourceId: '1177',
      url: 'https://www.1177.se/olyckor--skador/',
      title: 'Fallskador',
      html: '<p>Hej</p>',
      fetchedAt: '2026-12-01T00:00:00.000Z',
    });
    expect(doc.sourceId).toBe('1177');
  });

  it('document chunk requires section and content', () => {
    const chunk = documentChunkSchema.parse({
      chunkId: '1177-0',
      sourceId: '1177',
      url: 'https://example.test',
      title: 'Fallskador',
      section: 'Förebygga fall',
      content: 'Använd halkskydd till dina skor.',
      index: 0,
    });
    expect(chunk.index).toBe(0);
  });
});