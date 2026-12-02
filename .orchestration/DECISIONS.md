# Decision Log — slippery-sweden Orchestration

Record supervisor / Sadish decisions here as they are made. Do not invent approvals.

| ID | Date | Decision | Context | Decided by | Status |
|----|------|----------|---------|------------|--------|
| D-001 | 2026-12-02 | Shared Zod contracts location & env rules | Freeze schemas under `src/common/schemas/*` (+ barrel `index.ts`); env via `src/common/config/app.config.ts` with `GOOGLE_API_KEY` required when `NODE_ENV !== 'test'`; geocoding schemas live in common and are re-exported from `geocoding.tool.ts` for backward compatibility; weather history/forecast I/O includes `attribution`; PORT coerced to number | WP-0 | Accepted |
| D-002 | 2026-12-02 | SMHI forecast = SNOW1gv1 point API | Use `https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/{lon}/lat/{lat}/data.json` (not legacy PMP3gv2). Map `air_temperature`, `precipitation_amount_mean`, `wind_speed`, and Wsymb2 `symbol_code` → snake_case `condition`. Treat numeric `9999` as missing. Keep hours with `time <= now+24h`. No Zod schema gaps — WP-0 `weatherForecast*` contracts reused as-is. Nest/agent wiring filled on integration (`fetchWeatherForecast`). | WP-3 | Accepted |
| D-003 | 2026-12-02 | `@mastra/evals` scaffold beside custom evals | Add `@mastra/evals@^1.10.12` (peer `@mastra/core` 1.x — compatible with installed `^1.86.0`). Offline harness uses `createKeywordCoverageScorer().run` with explicit agent message shapes (no live LLM). Note: `runEvals` + stubbed `Agent.generate` does not populate scorer I/O → empty keywords score as 1; keep `runMastraKeywordEvalsViaRunEvals` for live agents. Keep `EvalsService` for geocoding. Phase 2: LLM judges, gates, `expectEvals`. | WP-5 | Accepted |
| D-004 | 2026-12-02 | Phase 3 pgvector foothold shape | Local Docker only: `pgvector/pgvector:pg17`, compose service `postgres`, DB/user/password `slippery_sweden` / `app_user` / `dev_password`, `DATABASE_URL` documented in `.env.example` (not required by Nest config yet). Schema stub `db/init/001_embeddings.sql` (`id`, `content`, `metadata`, `embedding vector(768)` + HNSW cosine index) auto-applied via `docker-entrypoint-initdb.d`. No `@mastra/pg`, ingest, or retrieval in this foothold. | WP-11 | Accepted |
| D-005 | 2026-12-02 | Phase 2 guardrail + eval fixture contracts | Freeze Zod contracts only (no detector/judge impl): `GuardrailResult` `{ activated, rule?, patchedAssessment?, warnings[] }` + `guardrailInput` (`AssessmentResponse` + weather signals) under `src/common/schemas/guardrail.schemas.ts`; rule ids `thaw-refreeze-detector` \| `rain-on-frozen-detector` \| `risk-footwear-contradiction` (kebab, matching docs/evals.md). Phase-2 eval cases use `groundTruth` (+ nested `humourExpectation`) and optional `guardrailExpectation` per docs/evals.md; dataset fixtures at `src/evals/datasets/phase2-hand-labeled.json`. Dirty `wp-p2-guardrails` worktree abandoned — do not reuse/merge. | WP-p2-contracts | Accepted |
| | | | | | |

## Template

```
| D-NNN | YYYY-MM-DD | Short title | Why it matters / options considered | Sadish | Accepted |
```

## Seed references (from docs — not new decisions)

These are already documented in `docs/open-questions.md` / plans; copy forward only when orchestration needs an explicit call:

- Agent framework: Mastra (recommended)
- Geocoding: Nominatim
- Forecast API: SNOW1gv1
- Vector store: PostgreSQL + pgvector local Docker (**decided** 2026-11-22; foothold shape **D-004** / WP-11)
- Guardrails: minimal (3 rules) — Phase 2; **contract shape frozen in D-005** (detectors still later)
- Structured output: Zod AssessmentResponse — Phase 1/2
- `@mastra/evals`: org-ready scaffolding landed (WP-5 / D-003); custom geocoding evals retained; Phase-2 case schema/fixtures in D-005 (judges later)

## Pending orchestration calls

| Topic | Question | Blocking? |
|-------|----------|-----------|
| Proceed without Nest? | Start Phase 1 weather in parallel with Nest close-out? | Wave-1 plan assumes **yes**, after shared contracts |
| Integration branch name | Confirm `orch/integration` | Soft |
| `@mastra/evals` Phase 2 judges | When to wire LLM-as-judge scorers + gates | Soft after WP-5 scaffold |
| Trafikverket API key | Live key for road weather? | Soft — WP **INTEGRATED** with key-absent skip; live key optional |
| Commit docs | Commit `.orchestration/` on `orch/supervisor-bootstrap`? | Soft — supervisor choice |
