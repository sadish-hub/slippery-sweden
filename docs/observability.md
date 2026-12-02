# Observability (Phase 0 + Phase 4 foothold)

Structured JSON logging (Phase 0) plus optional OpenTelemetry trace export (Phase 4 foothold).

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

## Tracing

| Env | Behaviour |
|-----|-----------|
| `OTEL_ENABLED=false` (default) | `NoopTracer` — same as Phase 0 stub |
| `NODE_ENV=test` | Always noop (no SDK registration) |
| `OTEL_ENABLED=true` | `createTracer` uses `@opentelemetry/api`; `maybeInitOpenTelemetry` (in `main.ts`) registers `NodeTracerProvider` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` set | OTLP/HTTP trace export |
| endpoint unset | `ConsoleSpanExporter` for local/dev |

`TRACER` still exposes the same span API (`startSpan`, `setAttributes`, `end`). Span-like fields (`tool`, `durationMs`, `event`) also ride on JSON logs.

### Tool outbound HTTP (`tool.http`)

Agent tools that call external HTTP APIs use `tracedFetch` (`src/common/observability/traced-fetch.ts`) with the module-provided `TRACER`:

| Span name | Attributes |
|-----------|------------|
| `tool.http` | `tool`, optional `label`, `http.method`, `http.url.host`, `http.status_code`, `durationMs`, `error` on failure |

Covered tools: `geocodeLocation`, `fetchWeatherHistory`, `fetchWeatherForecast`, `fetchRoadWeather`, `ragIngest` (document-scraper HTTP). In `NODE_ENV=test` spans are noop (same as other tracing).

### Tool embeddings (`tool.embedding`)

RAG paths that call Gemini embeddings use `tracedEmbed` (`src/common/observability/traced-embed.ts`):

| Span name | Attributes |
|-----------|------------|
| `tool.embedding` | `tool`, optional `label`, `embedding.model`, `durationMs`, `error` on failure |

Covered: `retrieveKnowledgeBase` (`gemini.embedQuery`), ingest pipeline (`gemini.embedDocument`).

Optional env (see `.env.example`): `OTEL_SERVICE_NAME` (default `slippery-sweden`).

## Module wiring

`ObservabilityModule` is `@Global()`, imported from `AppModule`, exports `AppLoggerService` + `TRACER`, and registers `RunContextInterceptor` via `APP_INTERCEPTOR`.
