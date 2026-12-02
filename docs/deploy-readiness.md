# Deploy readiness (local compose smoke)

Container image and compose stack for a **local** production-mode smoke — not cloud deploy.

## Build and run

```bash
# App + pgvector postgres
docker compose up -d --build

# Health (host)
curl -sS http://localhost:3000/health
```

`app` waits for `postgres` health, uses `DATABASE_URL` pointing at the `postgres` service, and exposes `GET /health`. Set `GOOGLE_API_KEY` in the environment (or `.env` for compose variable substitution) before calling `POST /assess`.

## Image

- `Dockerfile`: multi-stage `node:22-bookworm-slim`, `npm ci` + `tsc`, `CMD node dist/main.js`
- `HEALTHCHECK`: `GET /health` via Node `fetch`
- `.dockerignore`: excludes `node_modules`, tests, and orchestration metadata

## Postgres only

To run only the Phase 3 pgvector foothold:

```bash
docker compose up -d postgres
```

See [pgvector.md](./pgvector.md).