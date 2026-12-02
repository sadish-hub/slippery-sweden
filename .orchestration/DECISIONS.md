# Decision Log — slippery-sweden Orchestration

Record supervisor / Sadish decisions here as they are made. Do not invent approvals.

| ID | Date | Decision | Context | Decided by | Status |
|----|------|----------|---------|------------|--------|
| D-001 | 2026-12-02 | Shared Zod contracts location & env rules | Freeze schemas under `src/common/schemas/*` (+ barrel `index.ts`); env via `src/common/config/app.config.ts` with `GOOGLE_API_KEY` required when `NODE_ENV !== 'test'`; geocoding schemas live in common and are re-exported from `geocoding.tool.ts` for backward compatibility; weather history/forecast I/O includes `attribution`; PORT coerced to number | WP-0 | Accepted |
| D-002 | 2026-12-02 | SMHI forecast = SNOW1gv1 point API | Use `https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/{lon}/lat/{lat}/data.json` (not legacy PMP3gv2). Map `air_temperature`, `precipitation_amount_mean`, `wind_speed`, and Wsymb2 `symbol_code` → snake_case `condition`. Treat numeric `9999` as missing. Keep hours with `time <= now+24h`. No Zod schema gaps — WP-0 `weatherForecast*` contracts reused as-is. Nest/agent wiring deferred to WP-4. | WP-3 | Accepted |
| D-003 | 2026-12-02 | WeatherModule owned by WP-4 only | WP-3 ships plain `WeatherForecastTool` (+ history) under `src/weather/` with no Nest `@Injectable`/`WeatherModule`. Nest DI + AppModule/Mastra wiring lives on agent-wire branches (`orch/wp-agent-weather-wire`). Do not add `weather.module.ts` on the forecast branch. | WP-3 | Accepted |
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
- Vector store: PostgreSQL + pgvector local Docker (**decided** 2026-11-22)
- Guardrails: minimal (3 rules) — Phase 2
- Structured output: Zod AssessmentResponse — Phase 1/2
- `@mastra/evals`: org-ready requirement; not yet implemented

## Pending orchestration calls

| Topic | Question | Blocking? |
|-------|----------|-----------|
| Proceed without Nest? | Start Phase 1 weather in parallel with Nest close-out? | Wave-1 plan assumes **yes**, after shared contracts |
| Integration branch name | Confirm `orch/integration` | Soft |
| `@mastra/evals` timing | Wave 2 vs after Phase 1 weather tools | Soft for wave 1 |
| Trafikverket API key | Available for Phase 1 road weather? | Blocks road-weather WP only |
| Commit docs | Commit `.orchestration/` on `orch/supervisor-bootstrap`? | Soft — supervisor choice |
