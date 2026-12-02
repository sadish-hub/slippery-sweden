-- Phase 3 foothold: embeddings table stub (no ingest/RAG yet).
-- Applied automatically on first `docker compose up` via docker-entrypoint-initdb.d.
-- Dimension 768 matches Gemini gemini-embedding-2 (storage-efficient size).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding vector(768) NOT NULL
);

CREATE INDEX IF NOT EXISTS embeddings_embedding_hnsw_idx
  ON embeddings
  USING hnsw (embedding vector_cosine_ops);
