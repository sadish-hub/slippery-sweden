import { describe, expect, it, vi } from 'vitest';
import { EMBEDDING_DIMENSIONS } from './embedding.constants';
import { PgVectorStore } from './pg-vector-store';

describe('PgVectorStore', () => {
  it('inserts rows with pgvector literal and returns UUID ids', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ id: 'id-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'id-2' }] });
    const release = vi.fn();
    const connect = vi.fn().mockResolvedValue({ query, release });
    const pool = { connect } as never;

    const store = new PgVectorStore(pool);
    const embedding = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.01);
    const ids = await store.insertEmbeddings([
      {
        content: 'chunk one',
        metadata: { chunkId: '1177-0', sourceId: '1177' },
        embedding,
      },
      {
        content: 'chunk two',
        metadata: { chunkId: '1177-1', sourceId: '1177' },
        embedding,
      },
    ]);

    expect(ids).toEqual(['id-1', 'id-2']);
    expect(query).toHaveBeenCalledTimes(2);
    const [, params] = query.mock.calls[0]!;
    expect(params[0]).toBe('chunk one');
    expect(JSON.parse(params[1])).toEqual({ chunkId: '1177-0', sourceId: '1177' });
    expect(params[2]).toMatch(/^\[0\.01/);
    expect(release).toHaveBeenCalled();
  });

  it('searches by cosine distance and returns similarity scores', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          id: 'uuid-1',
          content: 'CE-märkta halkskydd',
          metadata: { sourceId: 'ntf', url: 'https://ntf.se/', title: 'NTF' },
          score: '0.88',
        },
      ],
    });
    const release = vi.fn();
    const connect = vi.fn().mockResolvedValue({ query, release });
    const pool = { connect } as never;

    const store = new PgVectorStore(pool);
    const embedding = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.02);
    const hits = await store.searchSimilar(embedding, 3);

    expect(hits).toHaveLength(1);
    expect(hits[0]!.score).toBeCloseTo(0.88);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('embedding <=>'),
      expect.any(Array),
    );
    expect(release).toHaveBeenCalled();
  });
});