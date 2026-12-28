# Observability

Structured JSON logging with `runId` correlation, plus Mastra traces for agent, model, and tool runs.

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
3. **Tools** — `geocodeLocation`, `fetchWeatherHistory`, `fetchWeatherForecast`, `fetchRoadWeather`, and `retrieveKnowledgeBase` log `tool.start` / `tool.end` (with `durationMs` / error message) inside the same context. Payloads are not dumped; secrets never appear in fields.

## Redaction

`redactSecrets` strips known secret keys (`GOOGLE_API_KEY`, `TRAFIKVERKET_API_KEY`, `apiKey`, tokens, passwords, …) and known secret substrings inside string values before a log line is written.

Mastra spans also pass through `SensitiveDataFilter`, which redacts common secret field names before export.

## Mastra traces

Production `assess()` runs through a Mastra instance (`src/mastra/app-mastra.ts`) configured with:

- `@mastra/observability` `Observability`
- `MastraStorageExporter` (local persistence, no Langfuse)
- LibSQL storage at `MASTRA_STORAGE_URL` (default `file:./mastra.db`)

Mastra records agent runs, model generations, and tool calls. Application JSON logs stay in place for HTTP / `runId` correlation.

| Env | Behaviour |
|-----|-----------|
| default | LibSQL file `./mastra.db` in the process working directory |
| `MASTRA_STORAGE_URL` | Override the LibSQL URL (use an absolute `file:` path if Studio runs from another cwd) |
| `NODE_ENV=test` | In-memory storage so unit tests do not write `mastra.db` |

`mastra.db` is gitignored. Do not commit it.

### Enable and inspect traces locally

Tracing is on whenever the Nest app boots outside `NODE_ENV=test`. No extra flag is required.

1. Start the Nest app (`make start-dev`) and call `POST /assess` so a run is recorded.
2. Confirm LibSQL created `mastra.db` in the process working directory (gitignored).
3. Mastra Studio is the documented UI for those traces. `mastra studio` connects to a Mastra server (default `http://localhost:4111`). This Nest app does not start that Mastra HTTP server, so Studio is not bundled into `make start-dev`. To use Studio, run a Mastra server that shares the same `MASTRA_STORAGE_URL`, then open Observability.

If another process reads the database from a different working directory, set `MASTRA_STORAGE_URL` to an absolute path such as `file:/absolute/path/to/slippery-sweden/mastra.db`.

DuckDB / ClickHouse are not required for this local trace path. Studio metrics dashboards that need a dedicated observability store are out of scope here.

## Module wiring

`ObservabilityModule` is `@Global()`, imported from `AppModule`, exports `AppLoggerService`, and registers `RunContextInterceptor` via `APP_INTERCEPTOR`. `AgentModule` builds the Mastra instance and binds it to `AgentService`.
