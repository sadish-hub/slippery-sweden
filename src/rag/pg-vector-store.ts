import type { Pool, PoolClient } from 'pg';
import type { EmbeddingRecord, VectorStoreWriter } from './vector-store.port';

function toVectorLiteral(values: number[]): string {
  return `[${values.join(',')}]`;
}

/**
 * Persists embedding rows into `embeddings` (see `db/init/001_embeddings.sql`).
 */
export class PgVectorStore implements VectorStoreWriter {
  constructor(private readonly pool: Pool) {}

  async insertEmbeddings(records: EmbeddingRecord[]): Promise<string[]> {
    const client: PoolClient = await this.pool.connect();
    try {
      const ids: string[] = [];
      for (const record of records) {
        const result = await client.query<{ id: string }>(
          `INSERT INTO embeddings (content, metadata, embedding)
           VALUES ($1, $2::jsonb, $3::vector)
           RETURNING id`,
          [
            record.content,
            JSON.stringify(record.metadata),
            toVectorLiteral(record.embedding),
          ],
        );
        ids.push(result.rows[0]!.id);
      }
      return ids;
    } finally {
      client.release();
    }
  }
}