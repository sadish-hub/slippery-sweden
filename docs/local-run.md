# Local run and verify

Checklist for running **slippery-sweden** on a laptop and confirming it works. Prefer the repo `Makefile` (`make help`).

Unit tests run offline. Both `npm run evals` and `POST /assess` use a real `GOOGLE_API_KEY` and can incur charges.

## 1. Setup

Prerequisites:

- Node.js 22.13+ and npm (CI and the Docker image use Node 22)
- Google API key for Gemini, required to boot the app outside `NODE_ENV=test`
- Docker, if you want local PostgreSQL + pgvector or the compose stack
- `make` (macOS and typical Linux)

```bash
make setup
# equivalent: npm ci (or npm install) and copy .env.example -> .env if missing
```

`make setup` copies `.env.example` to `.env` only when `.env` is missing. It leaves an existing `.env` unchanged.

## 2. Environment (`.env`)

Edit `.env`. Do not commit it.

| Variable | Required | Notes |
|----------|----------|--------|
| `GOOGLE_API_KEY` | Yes, for the server and evals | Use a real key, not the example value |
| `GEMINI_MODEL` | No | Configurable model id. Code and `.env.example` default to `gemini-3.8-flash`. See [Gemini model](#gemini-model) |
| `PORT` | No | Default `3000` |
| `TRAFIKVERKET_API_KEY` | No | Road weather is skipped (`not_configured`) when unset |
| `DATABASE_URL` | For RAG against Postgres | See [Docker / pgvector](#6-docker-and-pgvector) |
| `LOG_LEVEL` | No | `debug` / `info` / `warn` / `error` |
| `MASTRA_STORAGE_URL` | No | LibSQL URL for local Mastra traces. Default `file:./mastra.db`. See [observability.md](./observability.md) |

`src/main.ts` validates config **before** Nest finishes bootstrapping. Nest `ConfigModule` reads `.env` later, so the process environment must already include `GOOGLE_API_KEY` for a normal start. `make start` and `make start-dev` source `.env` for you. Plain `npm start` / `npm run start:dev` do not, unless you export the variables yourself.

### Gemini model

`GEMINI_MODEL` is a free-form string. Change it in `.env` and restart the server.

Ids that already appear in this repo:

- `gemini-3.8-flash` — default in `src/common/config/app.config.ts` and `.env.example`
- `gemini-3.6-flash` — listed in [open-questions.md](./open-questions.md) as a still-stable previous Flash generation
- `gemini-4-hydrogen` — listed in the same notes as a GA general-purpose model

Confirm the current Google lineup before switching; this file does not track live API availability.

## 3. Start the app

```bash
make start-dev
# watches TypeScript via `npm run start:dev`, with .env loaded
```

Production-style local start:

```bash
make start
# builds if needed, then `npm start`, with .env loaded
```

Leave the process running in that terminal.

## 4. Health and assess

In a second terminal:

```bash
make health
# GET http://127.0.0.1:${PORT:-3000}/health
```

Expected: HTTP 200 and JSON like `{"status":"ok","timestamp":"..."}`.

Live assessment (needs `GOOGLE_API_KEY` and network access to Gemini, Nominatim, and SMHI):

```bash
curl -sS -X POST http://127.0.0.1:3000/assess \
  -H 'Content-Type: application/json' \
  -d '{"locationName":"Stockholm"}'
```

Success is HTTP **201** with `location`, `assessment` (`riskLevel`, `primaryCondition`, `reasoning`, `confidence`), `advice`, `dataContext`, and `runId`.

Use `PORT` from `.env` if it is not 3000.

## 5. Tests and evals

Passing offline tests does not establish that Gemini is available or that the agent gives good advice.

```bash
make test       # npm test  → vitest run
make test-cov   # coverage
make build      # tsc
make lint
```

Run `make evals` separately for [live Mastra evaluations](./evals.md) (network and a real Gemini key). No running HTTP server is required.

Opt-in suites stay skipped unless you set the flag:

```bash
LIVE_INGEST_HTTP=1 npm test -- test/ingest-http-live.spec.ts
npm run test:docker-rag-e2e   # DOCKER_RAG_E2E=1; needs Docker
```

CI gate used in GitHub Actions:

```bash
npm run verify:ci
```

## 6. Docker and pgvector

Postgres-only (RAG ingest/retrieval on the host):

```bash
docker compose up -d postgres
# DATABASE_URL=postgresql://app_user:dev_password@localhost:5432/slippery_sweden
```

Full compose stack (app + pgvector):

```bash
make docker-up     # docker compose up -d --build
make health
make docker-down
```

See [pgvector.md](./pgvector.md) and [deploy-readiness.md](./deploy-readiness.md). Dev compose credentials are local-only.

## Verify checklist

- [ ] `make setup` completed; `.env` exists and is gitignored
- [ ] `GOOGLE_API_KEY` is set in `.env` (value never committed)
- [ ] `GEMINI_MODEL` is set to the id you intend to run
- [ ] `make test` — unit/e2e with mocks (2 suites skipped unless opt-in flags are set)
- [ ] `make evals` — inspect both live city verdicts and individual scores
- [ ] `make build` — TypeScript compiles
- [ ] `make start-dev` — Nest maps `GET /health` and `POST /assess`
- [ ] `make health` — `status: ok`
- [ ] `POST /assess` with `{"locationName":"Stockholm"}` — 201, or a recorded upstream error
- [ ] Optional: `docker compose up -d postgres` if you are exercising RAG
- [ ] Server stopped when you are done (`Ctrl+C` on `make start-dev`)

## Troubleshooting

### Gemini 503 / "Assessment service temporarily unavailable"

`POST /assess` maps agent and upstream failures to HTTP **503** with `{ statusCode, message, runId }`. The Nest access log may still show `statusCode: 201` because the handler is declared `@HttpCode(201)`; trust the HTTP status from `curl`.

If logs show Gemini `503` / `UNAVAILABLE` / "high demand", wait and retry. The model id in the log (`modelId`) should match `GEMINI_MODEL`. Unit tests stay green during a live Gemini outage.

### Missing or invalid `GOOGLE_API_KEY`

Startup throws `Config validation failed` and requires `GOOGLE_API_KEY` when `NODE_ENV` is not `test`. Confirm `.env` has a real key and that you started with `make start-dev` or `make start` so the file is sourced.

A placeholder key lets the process boot; live assess then fails at the Gemini call.

### Port already in use

Default listen port is `3000`. Check with `lsof -nP -iTCP:3000 -sTCP:LISTEN`, stop the other process, or set `PORT` in `.env` and use that port in curl / `make health`.

### `make health` fails with connection refused

The server is not running, or it is on a different `PORT`. Start `make start-dev` and wait for `Nest application successfully started`.

### Assess works but RAG retrieval is empty

`DATABASE_URL` unset, Postgres not running, or embeddings not ingested. Start `docker compose up -d postgres` and follow [pgvector.md](./pgvector.md). Default tests use fixtures and an in-memory store.

### Tests fail after changing only `.env`

`make test` does not require a live key. `make evals` does: check the configured model, credentials and upstream services if a run errors before it can be scored.
