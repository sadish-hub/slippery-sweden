# Observability (Phase 0 foothold)

Lightweight structured logging until full OpenTelemetry lands in Phase 4.

## Structured JSON logs

`AppLoggerService` (`src/common/observability/`) writes **one JSON object per line** to stdout:

| Field | Meaning |
|-------|---------|
| `level` | `debug` \| `info` \| `warn` \| `error` |
| `message` | Event name (`assess.start`, `tool.end`, `http.request.start`, …) |
| `time` | ISO-8601 timestamp |
| `runId` | Correlation id (when a run context is active) |
| … | Extra fields (`tool`, `durationMs`, `method`, `path`, …) |

`LOG_LEVEL` (env / ConfigModule) filters below the configured minimum (default `info`).

## `runId` correlation

1. **HTTP** — `RunContextInterceptor` (global) binds AsyncLocalStorage for each request, sets response header `x-run-id`, and reuses an incoming `x-run-id` when present.
2. **`AgentService.assess`** — reuses the request `runId` if already set; otherwise mints one so CLI / direct calls still correlate.
3. **Tools** — `geocodeLocation`, `fetchWeatherHistory`, `fetchWeatherForecast`, and `fetchRoadWeather` log `tool.start` / `tool.end` (with `durationMs` / error message) inside the same context. Payloads are not dumped; secrets never appear in fields.

## Redaction

`redactSecrets` strips known secret keys (`GOOGLE_API_KEY`, `TRAFIKVERKET_API_KEY`, `apiKey`, tokens, passwords, …) and known secret substrings inside string values before a log line is written.

## Tracing stub

`TRACER` / `NoopTracer` mirror a minimal span API so call sites can grow into real `@opentelemetry/api` later without a rewrite. Span-like fields (`tool`, `durationMs`, `event`) already ride on JSON logs.

## Module wiring

`ObservabilityModule` is `@Global()`, imported from `AppModule`, exports `AppLoggerService` + `TRACER`, and registers `RunContextInterceptor` via `APP_INTERCEPTOR`.
