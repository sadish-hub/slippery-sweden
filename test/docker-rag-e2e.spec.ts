import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EMBEDDING_DIMENSIONS } from '../src/rag/embedding.constants';
import { PgVectorStore } from '../src/rag/pg-vector-store';

const root = join(__dirname, '..');

const dockerRagE2e =
  process.env.DOCKER_RAG_E2E === '1' ||
  process.env.DOCKER_RAG_E2E === 'true';

function dockerCmd(): string {
  return process.env.DOCKER_BIN ?? 'docker';
}

function compose(args: string[], project: string): void {
  execFileSync(dockerCmd(), ['compose', '-p', project, ...args], {
    cwd: root,
    stdio: 'inherit',
  });
}

function unitVector(dim: number): number[] {
  const values = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  values[dim] = 1;
  return values;
}

describe.skipIf(!dockerRagE2e)('docker RAG e2e (postgres + pgvector)', () => {
  const project = `slippery-rag-e2e-${process.pid}`;
  const databaseUrl =
    process.env.DATABASE_URL ??
    'postgresql://app_user:dev_password@127.0.0.1:5432/slippery_sweden';

  beforeAll(async () => {
    compose(['up', '-d', 'postgres'], project);

    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      try {
        execFileSync(
          dockerCmd(),
          [
            'compose',
            '-p',
            project,
            'exec',
            '-T',
            'postgres',
            'pg_isready',
            '-U',
            'app_user',
            '-d',
            'slippery_sweden',
          ],
          { cwd: root, stdio: 'ignore' },
        );
        return;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    throw new Error('postgres service did not become ready within 90s');
  }, 120_000);

  afterAll(() => {
    compose(['down'], project);
  }, 60_000);

  it('inserts and cosine-searches embeddings against live pgvector', async () => {
    const pool = new Pool({ connectionString: databaseUrl });
    try {
      const store = new PgVectorStore(pool);
      const queryVec = unitVector(0);
      const nearVec = unitVector(0).map((v, i) => (i === 0 ? 0.99 : v));
      const farVec = unitVector(1);

      await store.insertEmbeddings([
        {
          content: 'near chunk',
          metadata: { sourceId: '1177', url: 'https://1177.se/', title: '1177' },
          embedding: nearVec,
        },
        {
          content: 'far chunk',
          metadata: { sourceId: 'ntf', url: 'https://ntf.se/', title: 'NTF' },
          embedding: farVec,
        },
      ]);

      const hits = await store.searchSimilar(queryVec, 1);
      expect(hits).toHaveLength(1);
      expect(hits[0]?.content).toBe('near chunk');
      expect(hits[0]?.score).toBeGreaterThan(0.9);
    } finally {
      await pool.end();
    }
  });
});