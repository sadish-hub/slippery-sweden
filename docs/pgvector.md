# PostgreSQL + pgvector (Phase 3 foothold)

Local vector store for the RAG knowledge base. This foothold only stands up Docker Postgres with pgvector and a minimal `embeddings` schema — **no ingest or retrieval yet**.

## Start the database

```bash
# From repo root
docker compose up -d

# Optional: wait until healthy
docker compose ps
```

Schema SQL under `db/init/` is applied once on first container init (`docker-entrypoint-initdb.d`). To re-run init from scratch:

```bash
docker compose down -v
docker compose up -d
```

## Connection

Copy `.env.example` → `.env` (or set locally):

```bash
DATABASE_URL=postgresql://app_user:dev_password@localhost:5432/slippery_sweden
```

Credentials match `docker-compose.yml` (`POSTGRES_*`). Dev-only; do not reuse in production.

## Schema stub

`db/init/001_embeddings.sql`:

| Column | Type | Notes |
|--------|------|--------|
| `id` | `UUID` | Primary key (`gen_random_uuid()`) |
| `content` | `TEXT` | Chunk text |
| `metadata` | `JSONB` | source, url, title, etc. |
| `embedding` | `vector(768)` | Gemini `gemini-embedding-2` dimension |

Includes `CREATE EXTENSION vector` and an HNSW cosine index placeholder for later retrieval work.

## Validate without starting containers

```bash
docker compose config
npm test -- test/pgvector-foothold.spec.ts
```

## Document ingest (RagModule)

`IngestionService` and `EmbeddingPipelineService` are wired in `RagModule`. Default CI/dev uses **fixture HTML** (`test/fixtures/rag/`) — no live HTTP.

Opt-in live scrape (falls back to fixtures on network errors when a fixture exists):

```bash
LIVE_INGEST_HTTP=1 npm run start:dev
```

## Out of scope

- Full multi-source fixture catalog (only 1177 checked in for offline path)
- Automated ingest cron / Mastra tool surface
