import { type DocumentScraper } from './document-scraper';
import {
  documentChunkSchema,
  type DocumentChunk,
  type KnowledgeSourceId,
  ragSourceCatalog,
  type ScrapedDocument,
} from './ingest.schemas';

/** ~400 tokens at ~4 chars/token (docs/open-questions #14 target 300–500 tokens). */
const TARGET_CHUNK_CHARS = 1600;
/** 50-token overlap ≈ 200 chars. */
const CHUNK_OVERLAP_CHARS = 200;

interface SectionBlock {
  section: string;
  paragraphs: string[];
}

/**
 * Phase 3 ingest foothold: scrape/clean/chunk only — no embeddings or DB writes.
 */
export class IngestionService {
  constructor(private readonly scraper: DocumentScraper) {}

  async ingestSource(sourceId: KnowledgeSourceId): Promise<DocumentChunk[]> {
    const scraped = await this.scraper.fetchDocument(sourceId);
    const plainText =
      scraped.plainText ?? IngestionService.extractPlainText(scraped.html);
    return this.chunkDocument({ ...scraped, plainText });
  }

  chunkDocument(
    doc: ScrapedDocument & { plainText: string },
  ): DocumentChunk[] {
    const meta = ragSourceCatalog[doc.sourceId];
    const sections = IngestionService.splitIntoSections(doc.html, doc.plainText);
    const paragraphTexts = sections.flatMap((s) =>
      s.paragraphs.map((p) => ({ section: s.section, text: p })),
    );
    if (paragraphTexts.length === 0) {
      return [];
    }

    const rawChunks: Array<{ section: string; content: string }> = [];
    let buffer = '';
    let activeSection = paragraphTexts[0]!.section;

    const flush = () => {
      const trimmed = buffer.trim();
      if (trimmed.length > 0) {
        rawChunks.push({ section: activeSection, content: trimmed });
      }
      buffer = '';
    };

    for (const { section, text } of paragraphTexts) {
      if (section !== activeSection && buffer.length > 0) {
        flush();
        activeSection = section;
      }
      const candidate = buffer ? `${buffer}\n\n${text}` : text;
      if (candidate.length > TARGET_CHUNK_CHARS && buffer.length > 0) {
        flush();
        buffer = text;
        activeSection = section;
      } else {
        buffer = candidate;
        activeSection = section;
      }
    }
    flush();

    const withOverlap = IngestionService.applyOverlap(rawChunks);

    return withOverlap.map((chunk, index) =>
      documentChunkSchema.parse({
        chunkId: `${doc.sourceId}-${index}`,
        sourceId: doc.sourceId,
        url: doc.url,
        title: meta.title,
        section: chunk.section,
        content: chunk.content,
        index,
      }),
    );
  }

  static extractPlainText(html: string): string {
    let body = html;
    body = body.replace(/<script[\s\S]*?<\/script>/gi, ' ');
    body = body.replace(/<style[\s\S]*?<\/style>/gi, ' ');
    body = body.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
    body = body.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
    body = body.replace(
      /<\/(p|div|section|article|li|h[1-6]|br)\s*>/gi,
      '\n\n',
    );
    body = body.replace(/<[^>]+>/g, ' ');
    body = body
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
    return body
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
  }

  private static splitIntoSections(
    html: string,
    plainText: string,
  ): SectionBlock[] {
    const headingRegex = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
    const sections: SectionBlock[] = [];
    let lastIndex = 0;
    let currentSection = 'Introduction';
    let match: RegExpExecArray | null;

    const pushParagraphs = (slice: string, section: string) => {
      const text = IngestionService.extractPlainText(slice);
      const paragraphs = text
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);
      if (paragraphs.length > 0) {
        sections.push({ section, paragraphs });
      }
    };

    while ((match = headingRegex.exec(html)) !== null) {
      pushParagraphs(html.slice(lastIndex, match.index), currentSection);
      currentSection = IngestionService.stripTags(match[2]!).trim() || currentSection;
      lastIndex = match.index + match[0].length;
    }
    pushParagraphs(html.slice(lastIndex), currentSection);

    if (sections.length === 0 && plainText.trim()) {
      sections.push({
        section: 'Introduction',
        paragraphs: plainText
          .split(/\n\n+/)
          .map((p) => p.trim())
          .filter(Boolean),
      });
    }
    return sections;
  }

  private static stripTags(fragment: string): string {
    return fragment.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  private static applyOverlap(
    chunks: Array<{ section: string; content: string }>,
  ): Array<{ section: string; content: string }> {
    if (chunks.length <= 1) {
      return chunks;
    }
    const result: Array<{ section: string; content: string }> = [chunks[0]!];
    for (let i = 1; i < chunks.length; i++) {
      const prev = chunks[i - 1]!.content;
      const tail = prev.slice(Math.max(0, prev.length - CHUNK_OVERLAP_CHARS));
      const merged = tail ? `${tail}\n\n${chunks[i]!.content}` : chunks[i]!.content;
      result.push({
        section: chunks[i]!.section,
        content: merged.trim(),
      });
    }
    return result;
  }
}