import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { loadConfig } from '../common/config/app.config';
import { ObservabilityModule } from '../common/observability';
import { GeminiEmbeddingService } from './embedding.service';
import { IngestionService } from './ingestion.service';
import { KnowledgeBaseRetrievalTool } from './rag-retrieval.tool';
import { PgVectorStore } from './pg-vector-store';
import { RagModule, RAG_PG_POOL } from './rag.module';

vi.mock('pg', () => ({
  Pool: class MockPool {
    connect = vi.fn();
    end = vi.fn();
  },
}));

const NEST_DI_TIMEOUT_MS = 20_000;

describe('RagModule DI', () => {
  const originalEnv = { ...process.env };
  let moduleRef: TestingModule | undefined;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      GOOGLE_API_KEY: 'test-key',
    };
    delete process.env.DATABASE_URL;

    delete process.env.LIVE_INGEST_HTTP;

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        ObservabilityModule,
        RagModule,
      ],
    }).compile();
  }, NEST_DI_TIMEOUT_MS);

  afterAll(async () => {
    await moduleRef?.close();
    process.env = { ...originalEnv };
  });

  it('wires IngestionService with offline fixture scraper by default', async () => {
    const ingest = moduleRef!.get(IngestionService);
    const chunks = await ingest.ingestSource('1177');
    expect(chunks.length).toBeGreaterThan(0);
    expect(
      chunks.some((c) => c.content.toLowerCase().includes('halkskydd')),
    ).toBe(true);
  });

  it('returns skipped retrieval when DATABASE_URL is unset', async () => {
    const tool = moduleRef!.get(KnowledgeBaseRetrievalTool);
    const result = await tool.execute({
      query: 'halkskydd',
      topK: 3,
    });
    expect(result.status).toBe('skipped');
    expect(result.reason).toBe('missing_database_url');
    expect(result.chunks).toHaveLength(0);
  });

  it('wires PgVectorStore and GeminiEmbeddingService when DATABASE_URL is set', async () => {
  process.env.DATABASE_URL =
    'postgresql://app_user:dev_password@localhost:5432/slippery_sweden';

    const wired = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => loadConfig()],
        }),
        RagModule,
      ],
    }).compile();

    const pool = wired.get(RAG_PG_POOL);
    const embedder = wired.get(GeminiEmbeddingService);
    const store = wired.get(PgVectorStore);
    const tool = wired.get(KnowledgeBaseRetrievalTool);

    expect(pool).not.toBeNull();
    expect(embedder).toBeInstanceOf(GeminiEmbeddingService);
    expect(store).toBeInstanceOf(PgVectorStore);
    expect(tool).toBeInstanceOf(KnowledgeBaseRetrievalTool);

    await wired.close();
    delete process.env.DATABASE_URL;
  }, NEST_DI_TIMEOUT_MS);

  it('returns skipped when GOOGLE_API_KEY is unset', async () => {
    delete process.env.GOOGLE_API_KEY;
    const config = {
      get: (key: string) =>
        key === 'DATABASE_URL'
          ? 'postgresql://app_user:dev_password@localhost:5432/slippery_sweden'
          : undefined,
    } as ConfigService;

    const tool = new KnowledgeBaseRetrievalTool(config);
    const result = await tool.execute({ query: 'fall prevention', topK: 2 });
    expect(result.status).toBe('skipped');
    expect(result.reason).toBe('missing_api_key');
  });
});