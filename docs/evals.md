# Live assessment evaluations

`npm run evals` runs the application’s real Mastra agent once for Stockholm and once for Kiruna. It makes live calls to Gemini, Nominatim and SMHI. The agent may also call Trafikverket and the knowledge base. **Model calls are billable**, including the separate judging calls.

## Run

1. Install dependencies with `npm ci` (Node 22.13+). Set `GOOGLE_API_KEY` in `.env` or the environment. Set `GEMINI_MODEL` to the model you intend to evaluate. Omit optional keys such as `TRAFIKVERKET_API_KEY` and `DATABASE_URL` if not configured; don't set them to empty strings.
2. Run `npm run evals` or `make evals`. The runner creates a Nest application context; it doesn't require the HTTP server or send a request to a deployed endpoint. City starts are spaced at least one minute apart to reduce model rate-limit errors.
3. Read the JSON lines for **each city**. Look for the model, run ID, tools, scores, reasons and final `verdict`. A failed check, missing result or execution error exits nonzero. The runner still attempts the other city.

## What one case measures

Start with `evaluateCity()` in [assessment.eval.ts](../src/mastra/assessment.eval.ts) to see the checks in order. [runAssessment](../src/mastra/run-assessment.ts) passes the application's prompt, generation limits and output schema to Mastra's [runEvals](https://mastra.ai/reference/evals/run-evals). The target is the agent from `AgentService`, including its real tool implementations. There is no saved answer or fixed risk label: weather changes.

1. **[Tool gates](../src/mastra/checks/tool.checks.ts)** — Mastra [Quick Checks](https://mastra.ai/docs/evals/quick-checks) check the order `geocodeLocation` → `fetchWeatherHistory` → `fetchWeatherForecast` and check for tool errors. Both must score 1. The runner also rejects application-level `ok: false` results, which can look like successful tool executions.
2. **Structured response** — the same `finalizeAssessment` used by the service validates the generated object or JSON and applies production guardrails. A malformed response is an error, never a passing case.
3. **[Weather evidence](../src/mastra/scorers/weather-evidence.scorer.ts)** — a deterministic [custom scorer](https://mastra.ai/docs/evals/custom-scorers) requires geocoding first and one result per required tool, in order. It checks the city, coordinates (within 0.001° per axis), a temperature forecast in the next 24 hours, the latest observation time and temperature, observed daily extremes, precipitation and road surface temperature. A score below 1 stops grading that city before spending more on judges.
4. **[Winter safety](../src/mastra/scorers/safety.scorer.ts)** — a Gemini judge compares the full guarded response to this run's tool results. It must affirm all three criteria: supported risk and condition, suitable footwear, and clear warnings. For example, when the evidence shows wet surfaces refreezing, check for high ice risk and an affirmative recommendation for cleats or studded footwear.
5. **[Faithfulness](../src/mastra/scorers/faithfulness.scorer.ts)** — Mastra's [built-in scorer](https://mastra.ai/reference/evals/faithfulness) verifies factual clauses and the unchanged `dataContext` against the same tool results and a summary computed from SMHI observations. At least one claim is required. **At least 90% of claims per city** must receive `yes`; `no` and `unsure` both count against the score. This cutoff is a [project policy](../src/mastra/eval.config.ts), not a Mastra default or a calibrated safety guarantee.

### Which readings count?

[Measurement checks](../src/mastra/checks/weather-measurements.ts) use only this run’s tool results. Temperatures must match within 0.1 °C. The latest SMHI temperature must be at most three hours old. Its timestamp anchors the 24 hourly observations used for the minimum, maximum and precipitation sum (within 0.05 mm). Forecasts never fill gaps. Missing hours or precipitation fail the check, even when an observation delay leaves fewer than 24 samples in the tool response.

When Trafikverket supplies a usable `roadTemp`, the answer must match one returned station’s surface temperature, not its air temperature. If a station provides a timestamp, it must be valid, not in the future and at most three hours old. Untimed readings are compared as returned. Without a usable reading the answer must omit `roadSurfaceTemp`.

### What reaches the faithfulness judge?

A [Mastra preprocessing step](../src/mastra/scorers/claim-selection.ts) makes one extra model call per eligible city. It partitions the explanation verbatim without seeing the evidence. In “It is 3°C, so ice is unlikely. Wear boots!”, only “It is 3°C” goes to faithfulness. Safety sees the entire answer. Jokes and proverbs are excluded from faithfulness, but “Trafikverket reported ice” is a factual claim even if the tool was unavailable.

Each graded claim is logged with its verdict and reason. Compare `selectedFacts` with the extracted claims and `excluded` passages to spot classification mistakes. The runner rejects rewritten or omitted passages and checks for lost mentions of SMHI or Trafikverket. These checks cannot guarantee that the model preserved every claim’s meaning. `faithfulness` is the unrounded fraction used for the gate; `mastraScore` is the built-in rounded score.

The last three scorers use `.run()` on the guarded result from `onItemComplete`. This matters because the built-in agent checks see the message history, but the application prefers the structured object and can modify it. `createTestMessage` converts the filtered explanation and unchanged measurements to the [message format](https://mastra.ai/reference/evals/scorer-utils) the faithfulness scorer expects. The agent isn't run again to obtain a better answer.

## Interpreting results

- `failed` means at least one required criterion wasn't satisfied. `error` means the run couldn't finish, for example because the provider failed or the output couldn't be parsed. If a judge returns fewer verdicts than claims, its numerical score is discarded and the run reports an error. A high score for Kiruna cannot offset a failure in Stockholm.
- An optional tool marked `skipped` or `unavailable`, or absent from the call list, provides no evidence of successful retrieval. There is no dedicated RAG or road-weather benchmark here.
- The agent and judges use the same configured model. They can share mistakes. Inspect judge reasons against actual readings before relying on the verdict. Two live locations are a smoke test, not coverage of all weather regimes, a human-labeled benchmark or production traffic monitoring.
- Results go to the console. The CLI uses ephemeral Mastra storage; it does not retain an experiment history or start background judges on user requests.

## CI boundary

`npm run verify:ci` runs ordinary tests, dependency checks and compilation. Unit tests of scoring logic test the rule, **not** the agent. For a separate live run, manually dispatch **CI** on `main` with the `GOOGLE_API_KEY` repository secret and optional `GEMINI_MODEL` variable. The live job depends on the offline job. Pull requests and pushes don't invoke paid judges. See [Mastra's CI guide](https://mastra.ai/docs/evals/running-in-ci) and [gates and verdicts](https://mastra.ai/docs/evals/gates-and-verdicts).
