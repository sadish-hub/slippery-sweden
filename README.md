# Swedish Winter Slipperiness Predictor

A learning project exploring agentic AI with evaluations in a real-world context: predicting winter road and sidewalk conditions in Sweden.

## Status: Phases 0–4 implemented locally ✅

Phases 0–4 are implemented on `main` (see [Phase Status](#phase-status)). Phase 0 foundation details:

### What's Implemented

- **NestJS Project Structure** with TypeScript strict mode
- **Mastra Agent Integration** with Google Gemini model
- **Geocoding Tool** using Nominatim API (OpenStreetMap)
  - Rate-limited (1 req/sec as per Nominatim guidelines)
  - Restricted to Swedish locations
  - Proper User-Agent header
- **Evaluation Harness** with 5 hand-labeled test cases
- **Observability** — structured JSON logs with shared `runId` (HTTP → assess → tools); secret redaction; OpenTelemetry foothold (see [docs/observability.md](docs/observability.md))
- **Test-Driven Development** with Vitest unit/e2e coverage

### Tech Stack

- **Framework**: NestJS (TypeScript)
- **Agent Framework**: Mastra (`@mastra/core`)
- **AI Model**: Google Gemini (configurable via `GEMINI_MODEL` env var)
- **Testing**: Vitest with coverage reporting
- **Geocoding API**: Nominatim (OpenStreetMap)

## Setup

### Prerequisites

- Node.js 20+ and npm
- Google API key for Gemini (optional for Phase 0 - tests use mocks)
- Docker (optional until RAG) for local PostgreSQL + pgvector

### Installation

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env and add your GOOGLE_API_KEY (optional for Phase 0)
```

### Local PostgreSQL + pgvector

Used by the Phase 3 RAG pipeline (ingest, embeddings, retrieval). See [docs/pgvector.md](docs/pgvector.md).

```bash
docker compose up -d
# DATABASE_URL is documented in .env.example
```

### Environment Variables

Create a `.env` file based on `.env.example`:

```bash
NODE_ENV=development
PORT=3000
GEMINI_MODEL=gemini-3.8-flash
GOOGLE_API_KEY=your_google_api_key_here  # Optional for Phase 0
LOG_LEVEL=info
DATABASE_URL=postgresql://app_user:dev_password@localhost:5432/slippery_sweden  # docker compose
```

## Development

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:cov

# Build the project
npm run build

# Start (requires .env with GOOGLE_API_KEY)
npm start
```

## Project Structure

```
swedish-slipperiness-predictor/
├── src/
│   ├── agent/
│   │   ├── agent.service.ts       # Mastra agent with Gemini
│   │   └── agent.service.spec.ts
│   ├── common/
│   │   └── observability/         # JSON logger, runId context, redaction
│   ├── geocoding/
│   │   ├── geocoding.tool.ts      # Nominatim geocoding tool
│   │   └── geocoding.tool.spec.ts
│   └── evals/
│       ├── evals.service.ts       # Evaluation harness
│       └── evals.service.spec.ts
├── test/
│   ├── geocoding.e2e.spec.ts      # E2E tests for geocoding
│   ├── agent.e2e.spec.ts          # E2E tests for agent
│   └── phase0-geocoding.json      # Hand-labeled test cases
├── docs/
│   ├── spec.md                    # Project specification
│   ├── observability.md           # Structured logs / runId troubleshooting
│   ├── open-questions.md          # Decisions & rationale
│   └── plans/
│       └── phase-0-plan.md        # This phase's implementation plan
└── README.md                      # This file
```

## Testing

The project uses Test-Driven Development (TDD) throughout:

### Unit Tests
- Input validation
- Error handling
- Output structure validation
- Coordinate bounds checking

### E2E Tests (Mocked)
- Full agent workflow with tool calling
- Rate limiting verification
- API request format validation

### Evaluation Tests
- 5 hand-labeled Swedish locations
- Coordinate range validation
- Distance-based accuracy scoring
- Coverage tracking

### Current Test Results

```
Test Files:  5 passed (5)
Tests:       30 passed (30)
Coverage:    91.66% statements
             70.27% branches
             100% functions
             91.54% lines
```

## Evaluation Harness

### Custom geocoding evals (`EvalsService`)

The eval harness validates geocoding accuracy against known Swedish locations:

1. **Stockholm** - Capital city
2. **Nacka, Stockholm** - Suburb
3. **Göteborg** - Second largest city
4. **Malmö** - Southern city
5. **Kiruna** - Northern city

Scoring:
- Perfect score (1.0) if within 1km of expected center
- Linear decay to 0.5 at 10km
- Tests pass if score ≥ 0.9 and coordinates within expected range

### Mastra org-ready evals (`@mastra/evals`)

Thin adapter: `src/evals/mastra-evals.harness.ts` — parallel to Nest `EvalsService`:

- **Keyword-coverage** via `createKeywordCoverageScorer` from `@mastra/evals`
- **Phase 0 geocoding fixtures** via Mastra `createScorer` range check over
  `test/phase0-geocoding.json` (`runMastraPhase0GeocodingEvals`)
- Offline `scorer.run` paths — no live Gemini / Nominatim in unit tests
- `runEvals` wrapper available for live agents

```bash
# Custom EvalsService + Mastra harness (mocked fixtures)
npm run evals
```

**Phase 2 humour / Swedish-saying LLM-judge foothold:**
`src/evals/humour-judge.scorers.ts` + `src/evals/datasets/humour-swedish-saying.json`
(`createScorer` with mocked `mockAnalyze` in CI). Criteria summary:
`docs/evaluation-strategy.md` (canonical detail in `docs/evals.md`).
Prebuilt judges (`createFaithfulnessScorer`, …) remain available beside these.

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
- [x] Humour / Swedish-saying judge evals

### Phase 3: RAG Knowledge Base — done
- [x] PostgreSQL + pgvector
- [x] Document ingest, chunking, Gemini embeddings
- [x] `retrieveKnowledgeBase` agent tool + RAG evals
- [ ] Additional offline fixtures (NTF, Trafikverket, Seniorval)

### Phase 4: Production — footholds done
- [x] CI workflow with eval gate (`npm run verify:ci`)
- [x] OpenTelemetry foothold
- [x] Dockerfile + compose app health
- [ ] CI live Gemini judges (needs `GOOGLE_API_KEY` secret)
- [ ] Cloud deploy (see [docs/deploy-readiness.md](docs/deploy-readiness.md))
- [ ] OTel against a real collector

## Contributing

This is a learning project. Feedback welcome!

## License

ISC

---

**Status**: Phases 0–4 local implementation complete on `main` @ `760e3f5`  
**Tests**: 278 passed, 2 skipped (opt-in live/docker)  
**Evals**: 31/31  
**Remaining**: ops gates (CI secrets, deploy) and optional polish
