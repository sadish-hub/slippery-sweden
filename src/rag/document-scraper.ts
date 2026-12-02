import { tracedFetch } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  type KnowledgeSourceId,
  ragSourceCatalog,
  scrapedDocumentSchema,
  type ScrapedDocument,
} from './ingest.schemas';

/** Fetches raw HTML for a knowledge-base source (live or fixture-backed). */
export interface DocumentScraper {
  fetchDocument(sourceId: KnowledgeSourceId): Promise<ScrapedDocument>;
}

/**
 * Offline/test scraper: map source id → HTML fixture string.
 * Does not perform HTTP.
 */
export class FixtureDocumentScraper implements DocumentScraper {
  constructor(private readonly fixtures: Partial<Record<KnowledgeSourceId, string>>) {}

  async fetchDocument(sourceId: KnowledgeSourceId): Promise<ScrapedDocument> {
    const html = this.fixtures[sourceId];
    if (!html) {
      throw new Error(`FixtureDocumentScraper: no fixture for source "${sourceId}"`);
    }
    const meta = ragSourceCatalog[sourceId];
    return scrapedDocumentSchema.parse({
      sourceId,
      url: meta.url,
      title: meta.title,
      html,
      fetchedAt: new Date().toISOString(),
    });
  }
}

/**
 * Live fetch via global `fetch`. Callers should mock in unit tests.
 * Gracefully surfaces HTTP failures for supervisor wiring later.
 */
export class HttpDocumentScraper implements DocumentScraper {
  constructor(private readonly tracer?: Tracer) {}

  async fetchDocument(sourceId: KnowledgeSourceId): Promise<ScrapedDocument> {
    const meta = ragSourceCatalog[sourceId];
    const response = await tracedFetch(
      meta.url,
      {
        headers: { Accept: 'text/html,application/xhtml+xml' },
      },
      {
        tracer: this.tracer,
        tool: 'ragIngest',
        label: `document-scraper.${sourceId}`,
      },
    );
    if (!response.ok) {
      throw new Error(
        `HttpDocumentScraper: ${sourceId} HTTP ${response.status} for ${meta.url}`,
      );
    }
    const html = await response.text();
    return scrapedDocumentSchema.parse({
      sourceId,
      url: meta.url,
      title: meta.title,
      html,
      fetchedAt: new Date().toISOString(),
    });
  }
}