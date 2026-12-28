# Swedish Winter Slipperiness Predictor

A learning project exploring agentic AI with evaluations in a real-world context: predicting winter road and sidewalk conditions in Sweden.

## What's Implemented

- **NestJS Project Structure** with TypeScript strict mode
- **Mastra Agent Integration** with Google Gemini model
- **Geocoding Tool** using Nominatim API (OpenStreetMap)
  - Rate-limited (1 req/sec as per Nominatim guidelines)
  - Restricted to Swedish locations
  - Proper User-Agent header
- **Weather tools** — SMHI history/forecasts; Trafikverket road weather when `TRAFIKVERKET_API_KEY` is set
- **`POST /assess`** — structured slipperiness assessment for a Swedish place name
- **RAG foothold** — PostgreSQL + pgvector, ingest, embeddings, `retrieveKnowledgeBase`
- **Live Mastra evaluations** — real agent, tool checks, weather evidence, safety and faithfulness judges
- **Observability** — structured JSON logs with shared `runId` (HTTP → assess → tools); secret redaction; Mastra traces stored locally (see [docs/observability.md](docs/observability.md))
- **Test-Driven Development** with Vitest unit/e2e coverage

### Tech Stack

- **Framework**: NestJS (TypeScript)
- **Agent Framework**: Mastra (`@mastra/core`)
- **AI Model**: Google Gemini (configurable via `GEMINI_MODEL`; code default `gemini-3.8-flash`)
- **Testing**: Vitest with coverage reporting
- **Geocoding API**: Nominatim (OpenStreetMap)
- **Weather**: SMHI; optional Trafikverket
- **Vector store**: PostgreSQL + pgvector (Docker)

## Setup

Full local checklist (health, assess curl, tests, evals, Docker, troubleshooting): **[docs/local-run.md](docs/local-run.md)**.

### Prerequisites

- Node.js 22.13+ and npm (CI and the Docker image use Node 22)
- `make`
- Google API key for Gemini — required for the server and live evals; unnecessary for unit tests
- Docker (optional until RAG) for local PostgreSQL + pgvector

### Installation

```bash
make setup
# npm ci (or npm install); copies .env.example -> .env if .env is missing
```

Edit `.env` and set `GOOGLE_API_KEY` before `make start` / `make start-dev`. Do not commit `.env`.

`make help` lists Makefile targets.

### Local PostgreSQL + pgvector

Used by the Phase 3 RAG pipeline (ingest, embeddings, retrieval). See [docs/pgvector.md](docs/pgvector.md).

```bash
docker compose up -d postgres
# or full stack (app + postgres): make docker-up
# DATABASE_URL is documented in .env.example
```

### Environment Variables

Create a `.env` file based on `.env.example`:

```bash
NODE_ENV=development
PORT=3000
GEMINI_MODEL=gemini-3.8-flash
GOOGLE_API_KEY=your_google_api_key_here
# TRAFIKVERKET_API_KEY=your_trafikverket_key
LOG_LEVEL=info
DATABASE_URL=postgresql://app_user:dev_password@localhost:5432/slippery_sweden
```

`GEMINI_MODEL` is configurable. The app default and `.env.example` use `gemini-3.8-flash`. Other ids noted in this repo include `gemini-3.6-flash` and `gemini-4-hydrogen` (see [docs/open-questions.md](docs/open-questions.md) and [docs/local-run.md](docs/local-run.md)). Restart after changing the model.

`src/main.ts` validates config before Nest loads `.env`. Use `make start` / `make start-dev` so `.env` is sourced into the process environment.

## Development

```bash
make start-dev    # npm run start:dev, .env loaded
make start        # build if needed, then npm start, .env loaded
make health       # GET /health
make test         # npm test
make test-cov
make evals        # live Gemini agent and judges (billable)
make build
make lint
```

Live check (server already running):

```bash
curl -sS http://127.0.0.1:3000/health

curl -sS -X POST http://127.0.0.1:3000/assess \
  -H 'Content-Type: application/json' \
  -d '{"locationName":"Stockholm"}'
```

`POST /assess` returns **201** with a structured assessment and `runId`. Upstream Gemini failures become HTTP **503** (`Assessment service temporarily unavailable`). Details: [docs/local-run.md](docs/local-run.md).

npm equivalents still work (`npm test`, `npm run start:dev`, `npm run evals`). Prefer Make so `.env` is loaded for boot.

## Project Structure

```
slippery-sweden/
├── src/
│   ├── main.ts                    # Boot; validates env before listen
│   ├── app.controller.ts          # GET /health
│   ├── assessment/                # POST /assess
│   ├── agent/                     # Mastra agent, shared factory, guardrails
│   ├── geocoding/                 # Nominatim tool
│   ├── weather/                   # SMHI + Trafikverket tools
│   ├── rag/                       # Ingest, embeddings, pgvector
│   ├── evals/                     # Live evaluation entry point and scorers
│   └── common/                    # Config, schemas, observability
├── test/                          # E2E and fixtures
├── db/init/                       # pgvector schema
├── docs/
│   ├── local-run.md               # Local setup, run, verify
│   ├── spec.md
│   ├── evals.md
│   ├── pgvector.md
│   ├── observability.md
│   └── plans/
├── Makefile
├── docker-compose.yml
├── Dockerfile
└── README.md
```

## Testing

The project uses Test-Driven Development (TDD). **`make test` / `npm test` mock Gemini and external APIs.** They do not prove a live key or model id.

### Unit Tests

- Input validation, error handling, schemas, tools, RAG, guardrails

### E2E Tests (Mocked)

- HTTP `/health` and `/assess`
- Agent workflow with tool calling

Two suites stay skipped unless opted in: live ingest HTTP (`LIVE_INGEST_HTTP`) and Docker RAG e2e (`DOCKER_RAG_E2E`).

## Live Mastra evaluations

```bash
npm run evals  # or make evals
```

This runs the application's Gemini agent for Stockholm and Kiruna using live Nominatim and SMHI data. Each city must pass tool checks, evidence checks and both model-based scores. These calls can incur charges. See [how to run and read the scores](docs/evals.md). `npm run verify:ci` checks code only; a green build says nothing about live agent quality.

## Agent Persona

The agent has a Swedish persona with:

- Practical and safety-focused approach
- Light humor about winter challenges
- Occasional Swedish proverbs (e.g., "Det finns inget dåligt väder, bara dåliga kläder")
- Warm but direct communication style

## Phase Status

### Phase 1: Weather Data Tools — done

- [x] SMHI weather history and forecasts
- [x] Trafikverket road weather (optional key)

### Phase 2: Reasoning & Persona — done

- [x] Structured `AssessmentResponse` + `POST /assess`
- [x] Production guardrails
- [x] Safety judge checks whether humour weakens warnings

### Phase 3: RAG Knowledge Base — done

- [x] PostgreSQL + pgvector
- [x] Document ingest, chunking, Gemini embeddings
- [x] `retrieveKnowledgeBase` agent tool
- [ ] Additional offline fixtures (NTF, Trafikverket, Seniorval)

### Phase 4: Production — footholds done

- [x] Offline CI (`npm run verify:ci`) and a separate manual live-evals job on `main`
- [x] Mastra observability with local LibSQL traces
- [x] Dockerfile + compose app health
- [ ] Configure and verify the live job with the `GOOGLE_API_KEY` secret
- [ ] Cloud deploy (see [docs/deploy-readiness.md](docs/deploy-readiness.md))

## Contributing

This is a learning project. Feedback welcome!

## License

ISC
