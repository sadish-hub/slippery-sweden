import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  FixtureDocumentScraper,
  HttpDocumentScraper,
  type DocumentScraper,
} from './document-scraper';
import type { KnowledgeSourceId } from './ingest.schemas';

export function isLiveIngestHttpEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const flag = env.LIVE_INGEST_HTTP?.trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

/** Checked-in HTML for offline ingest (default CI path). */
export function loadDefaultIngestFixtures(): Partial<
  Record<KnowledgeSourceId, string>
> {
  const fixturePath = resolve(
    __dirname,
    '../../test/fixtures/rag/1177-fallskador.html',
  );
  return {
    '1177': readFileSync(fixturePath, 'utf8'),
  };
}

export interface CreateDocumentScraperOptions {
  liveHttp: boolean;
  tracer?: Tracer;
  fixtures?: Partial<Record<KnowledgeSourceId, string>>;
}

/**
 * Composite scraper: optional live HTTP with fixture fallback (offline / CI default).
 */
class ResilientDocumentScraper implements DocumentScraper {
  constructor(
    private readonly http: HttpDocumentScraper | null,
    private readonly fixture: FixtureDocumentScraper,
  ) {}

  async fetchDocument(sourceId: KnowledgeSourceId) {
    if (this.http) {
      try {
        return await this.http.fetchDocument(sourceId);
      } catch (err) {
        try {
          return await this.fixture.fetchDocument(sourceId);
        } catch {
          throw err;
        }
      }
    }
    return this.fixture.fetchDocument(sourceId);
  }
}

export function createDocumentScraper(
  options: CreateDocumentScraperOptions,
): DocumentScraper {
  const fixtures = options.fixtures ?? loadDefaultIngestFixtures();
  const fixture = new FixtureDocumentScraper(fixtures);
  const http = options.liveHttp
    ? new HttpDocumentScraper(options.tracer)
    : null;
  return new ResilientDocumentScraper(http, fixture);
}

export const DOCUMENT_SCRAPER = Symbol('DOCUMENT_SCRAPER');