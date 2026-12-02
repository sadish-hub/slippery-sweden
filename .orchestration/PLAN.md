# Orchestration Plan — slippery-sweden Autonomous Engineering Supervisor

**Generated**: 2026-12-02  
**Workspace**: `/Users/SNEELAME/Desktop/projects/personal/slippery-sweden`  
**Sources**: `README.md`, `AGENTS.md`, `docs/spec.md`, `docs/evals.md` (evaluation strategy; no `docs/evaluation-strategy.md`), `docs/open-questions.md`, `docs/plans/phase-0-plan.md` (only plan on disk; Phases 1–4 exist as previews), tree/`package.json`/hooks, git `main`, declare-dependencies skill

---

## 1. Reality check vs README

| Claim (README / plan checkboxes) | Reality |
|----------------------------------|---------|
| NestJS project structure | Deps present; **no** `main.ts`, `app.module.ts`, controllers, Nest modules |
| Mastra + Gemini agent | **Yes** — `src/agent/agent.service.ts` (plain class, `@mastra/core/agent`) |
| Geocoding tool | **Yes** — `src/geocoding/geocoding.tool.ts` (+ specs/e2e) |
| Evaluation harness | **Yes (custom)** — `src/evals/evals.service.ts` + `test/phase0-geocoding.json` |
| `@mastra/evals` | **No** — not in `package.json`; docs only |
| Config / secrets Nest | **No** — `.env.example` only; agent uses `process.env` |
| Health endpoint | **No** |
| Observability | **No** |
| `npm test` 30 passing | **Yes** (verified 2026-12-02) |
| declare-dependencies + hooks | **Yes** — `.cursor/hooks.json` + check script OK |

**Verdict**: Phase 0 is **partial**. Close Nest foundation + contracts before / in parallel with Phase 1 weather. Do not treat README “Phase 0 Complete” as authoritative.

---

## 2. Dependency graph (text)

```
[Shared contracts: env + AssessmentResponse + tool I/O Zod]
        │
        ├──────────────────────┬────────────────────────────┐
        ▼                      ▼                            ▼
[WP Nest foundation]    [WP Weather history]         [Later: forecast / road wx]
 main, AppModule,         SMHI metobs tool              (Phase 1)
 health, ConfigModule,    fixtures + unit tests
 wire Agent/Evals DI
        │
        ▼
[Observability foothold]  ← after Nest boots (logs; OTel deferred OK to Phase 4 slice)
        │
        ▼
[Weather forecast SNOW1gv1] ──► [Trafikverket road weather*]
        │                         *needs API key; graceful degrade
        ▼
[Phase 2: structured AssessmentResponse + persona + guardrails + LLM-judge]
        │
        ▼
[Phase 3: pgvector Docker + ingest + retrieveKnowledgeBase + RAG evals]
        │
        ▼
[Phase 4: assessment REST API + CI eval gates + OTel + deploy readiness]
```

**Critical path**: Shared contracts → Nest foundation (runnable app) → weather tools → structured assessment + guardrails → RAG → API/CI.

**Parallelization**: After contracts land (or land simultaneously with careful interface freeze), Nest foundation and weather-history tool are independent. Max **3** concurrent impl agents.

---

## 3. Remaining phases (from phase-0-plan preview + spec)

| Phase | Scope | Plan doc |
|-------|--------|----------|
| **0 close-out** | Nest boot, health, config DI, optional `@mastra/evals` bridge, light observability | `docs/plans/phase-0-plan.md` (AC still unchecked at bottom) |
| **1 Weather** | `fetchWeatherHistory` (SMHI metobs), `fetchWeatherForecast` (SNOW1gv1), optional `fetchRoadWeather`, expand hand-labeled weather evals | Preview only — **write `phase-1-plan.md` before large impl** |
| **2 Reasoning** | Persona/humour, Zod structured `AssessmentResponse`, minimal guardrails, LLM-as-judge | Preview |
| **3 RAG** | Docker pgvector, ingest 4 sources, embeddings, retrieval tool, RAG evals | Preview; vector store **decided** (open-questions #13) |
| **4 API/prod** | Assessment controller, logging/OTel, CI eval gates | Preview |

---

## 4. Work packages

### WP-0 — Shared contracts (FIRST / wave 1)

| Field | Value |
|-------|--------|
| **Objective** | Freeze Zod schemas + TypeScript types for env config, geocoding (re-export), weather tool I/O, and `AssessmentResponse` so Nest and Phase 1 agents do not diverge |
| **Owned modules/files** | `src/common/config/env.schema.ts`, `src/common/schemas/assessment.schema.ts`, `src/common/schemas/weather.schema.ts`, `src/common/schemas/index.ts`; thin README note in `.orchestration` or `docs/` only if supervisor asks |
| **Branch** | `orch/wp-shared-contracts` |
| **Worktree** | `.orchestration/worktrees/wp-shared-contracts` |
| **Acceptance** | Schemas match `docs/spec.md` JSON; unit tests for parse/reject; no Nest/weather business logic; `check-declared-deps` green; geocoding schemas either moved or re-exported without breaking existing tests |
| **Dependencies** | None |
| **Shared contracts** | *This package defines them* |

### WP-1 — Nest foundation close-out (wave 1)

| Field | Value |
|-------|--------|
| **Objective** | Make the app boot: `main.ts`, `AppModule`, `GET /health`, Nest `ConfigModule` + Zod env, Nest-wrap existing `AgentService` / geocoding / evals |
| **Owned modules/files** | `src/main.ts`, `src/app.module.ts`, `src/app.controller.ts` (health), `src/common/config/*`, `src/agent/agent.module.ts`, `src/evals/evals.module.ts`; e2e `test/app.e2e-spec.ts`; keep product assess API out of scope |
| **Branch** | `orch/wp-p0-nest-foundation` |
| **Worktree** | `.orchestration/worktrees/wp-p0-nest-foundation` |
| **Acceptance** | `npm run start:dev` boots with valid `.env`; health 200; missing `GOOGLE_API_KEY` fails in non-test env; existing 30 tests still pass (adapt DI); TDD for health + config; declare-deps clean |
| **Dependencies** | Prefer WP-0 env schema; can stub local Zod env if WP-0 not merged yet — **must converge on WP-0 schema before integration** |
| **Blockers** | None technical; do not merge to main without Sadish |

### WP-2 — SMHI weather history tool (wave 1 / Phase 1 start)

| Field | Value |
|-------|--------|
| **Objective** | Implement `fetchWeatherHistory` against SMHI metobs with TDD mocks + fixture-backed eval cases (thaw-refreeze signals) |
| **Owned modules/files** | `src/weather/weather-history.tool.ts` (+ spec), fixtures under `test/fixtures/smhi/`, optional agent tool registration behind feature flag / branch-local agent update; **do not** take Nest files |
| **Branch** | `orch/wp-p1-weather-history` |
| **Worktree** | `.orchestration/worktrees/wp-p1-weather-history` |
| **Acceptance** | Unit tests mock HTTP; input/output validate against shared weather schemas; station/nearest-station strategy documented in code comments + open-questions follow-up if needed; ≥1 hand-labeled history fixture for thaw-refreeze; declare-deps for any new packages |
| **Dependencies** | **WP-0 weather I/O schemas** (hard). Nest not required (tools are plain classes today). |
| **Risks** | SMHI station selection / parameter IDs — verify against live API docs (Context7/Firecrawl) during impl |

### Deferred (next waves — not first dispatch)

| ID | Package | Why deferred |
|----|---------|--------------|
| WP-3 | SMHI forecast (SNOW1gv1) | Depends on weather schema + history patterns |
| WP-4 | Trafikverket road weather | API key; graceful degradation contract |
| WP-5 | `@mastra/evals` migration | After Nest + contracts; org-ready bar |
| WP-6 | Structured output + guardrails | Phase 2; needs AssessmentResponse + weather |
| WP-7 | RAG/pgvector | Phase 3 |
| WP-8 | Assessment REST + CI + OTel | Phase 4 |

### Phase 2 sequence (Full Agent Reasoning & Persona)

WP-8 structured `AssessmentResponse` already **INTEGRATED**. Remaining Phase 2 order:

1. **`fetchRoadWeather` agent wire** — in progress elsewhere; do not implement here  
2. **Phase 2 contracts WP** (`orch/wp-p2-contracts`) — freeze `GuardrailResult` + Phase-2 eval fixture schemas/fixtures (**this package**; no detectors)  
3. **Safety guardrails** — implement the three deterministic detectors against the frozen contracts  
4. **Persona / humour prompt** — agent tone wiring (no schema invent)  
5. **LLM-as-judge + 30+ cases** — expand fixtures + Mastra judge scorers  

Shared contract freeze: D-005 (`src/common/schemas/guardrail.schemas.ts`, `phase2-eval-case.schemas.ts`, `src/evals/datasets/phase2-hand-labeled.json`).

**Do not reuse** dirty `.orchestration/worktrees/wp-p2-guardrails` (conflicted / mixed files).

---

## 5. First wave (≤3) — ready to dispatch after approval

1. **`orch/wp-shared-contracts`** — schemas/types (critical shared surface)  
2. **`orch/wp-p0-nest-foundation`** — close Phase 0 Nest gaps  
3. **`orch/wp-p1-weather-history`** — start Phase 1 (blocked only on contracts)

**Integration branch suggestion**: `orch/integration` — merge WPs here for integration testing; **never** merge to `main` / push / deploy without Sadish approval.

**Concurrency**: Start WP-0 immediately. Start WP-1 and WP-2 once WP-0 schemas are on the integration branch (or after WP-0 PR reviewed into integration). If supervisor proceeds fully autonomously, sequence: WP-0 lands first in worktree → then spawn WP-1 + WP-2 in parallel (still ≤3 agents).

---

## 6. Shared contracts to establish first

```typescript
// Env
{ NODE_ENV, PORT, GEMINI_MODEL, GOOGLE_API_KEY, TRAFIKVERKET_API_KEY?, LOG_LEVEL }

// Geocoding (existing — stabilize)
{ locationName } → { lat, lon, canonicalName, country? }

// Weather history (new)
{ lat, lon, hoursBack } → { observations: [{ time, airTemp?, precipitation?, windSpeed? }], stationId?, attribution }

// Weather forecast (stub for later)
{ lat, lon } → { hours: [{ time, airTemp?, precipitation?, ... }] }

// AssessmentResponse (spec.md) — define early even if agent returns NL until Phase 2
{ location, assessment: { riskLevel, primaryCondition, reasoning, confidence },
  advice: { footwear, additional?, alternatives? }, dataContext: {...} }
```

---

## 7. Supervisor operating constraints

- Worktrees under `.orchestration/worktrees/<wp-name>` (or sibling dirs); **one branch per agent**
- Max **3** concurrent implementation agents
- TDD + evals; org-ready includes troubleshooting/observability and eventually `@mastra/evals`
- **declare-dependencies**: every third-party import in `package.json` same change; verify with `.cursor/hooks/check-declared-deps.mjs`
- **Do not** merge to `main`, push, or deploy without Sadish approval
- Commit message approval workflow preferred for Phase 1+ (open-questions #10)

---

## 8. Risks / conflicts

| Risk | Severity | Mitigation |
|------|----------|------------|
| README overstates Phase 0 complete | High (false confidence) | Treat Nest gaps as blocking; update README only after Nest WP verifies |
| Schema drift across parallel agents | High | WP-0 first; freeze interfaces on integration branch |
| Agent tool registration conflict (geocoding vs weather) | Medium | Nest WP owns DI wiring; weather WP exposes tool class only until integrate |
| Mastra Agent API / Gemini model string churn | Medium | Pin via env; verify against current Mastra docs at impl time |
| `@mastra/evals` not started | Medium (org bar) | Schedule WP-5 soon after Nest; keep custom harness until migration |
| Trafikverket key missing | Low for wave 1 | Defer road weather; document graceful degrade |
| Only `phase-0-plan.md` exists | Medium | Draft phase-1 plan before WP-3/WP-4 multi-agent swell |
| Dirty `package-lock.json` on main | Low | Ignore or clean in Nest/deps WP; don't mix with product merges |
| `npm start` broken today | High for demos | Nest foundation WP |

---

## 9. Verification commands (all agents)

```bash
npm test
npm run test:cov   # thresholds in vitest.config.ts
node .cursor/hooks/check-declared-deps.mjs --root .
# After Nest WP:
npm run start:dev  # + curl health
```
