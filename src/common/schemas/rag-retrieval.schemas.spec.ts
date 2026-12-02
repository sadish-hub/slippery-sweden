import { describe, expect, it } from 'vitest';
import {
  retrieveKnowledgeBaseInputSchema,
  retrieveKnowledgeBaseOutputSchema,
} from './rag-retrieval.schemas';

describe('rag-retrieval.schemas', () => {
  it('parses retrieveKnowledgeBase input with default topK', () => {
    const parsed = retrieveKnowledgeBaseInputSchema.parse({
      query: 'CE-märkta halkskydd',
    });
    expect(parsed.topK).toBe(5);
  });

  it('rejects empty query', () => {
    expect(() =>
      retrieveKnowledgeBaseInputSchema.parse({ query: '', topK: 3 }),
    ).toThrow();
  });

  it('parses ok output with ranked chunks', () => {
    const parsed = retrieveKnowledgeBaseOutputSchema.parse({
      status: 'ok',
      query: 'ice cleats',
      topK: 2,
      chunks: [
        {
          sourceId: 'ntf',
          url: 'https://ntf.se/konsumentupplysning/gaende/halkskydd/',
          title: 'NTF: Halkskydd',
          snippet: 'Leta efter CE-märkta halkskydd',
          score: 0.91,
        },
      ],
    });
    expect(parsed.chunks).toHaveLength(1);
    expect(parsed.chunks[0]!.sourceId).toBe('ntf');
    expect(parsed.status).toBe('ok');
  });

  it('parses skipped output when RAG is not configured', () => {
    const parsed = retrieveKnowledgeBaseOutputSchema.parse({
      status: 'skipped',
      reason: 'missing_database_url',
      message: 'DATABASE_URL is not set',
      query: 'halkskydd',
      topK: 5,
      chunks: [],
    });
    expect(parsed.status).toBe('skipped');
    expect(parsed.chunks).toHaveLength(0);
  });
});