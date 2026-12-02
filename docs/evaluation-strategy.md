# Evaluation Strategy

Canonical detail lives in **[docs/evals.md](./evals.md)** (philosophy, datasets, metrics, CI).

## Phase 2 foothold — humour / Swedish sayings

LLM-as-judge scorers (Mastra `createScorer`) for persona quality:

| Scorer id | Criteria (summary) | Threshold (foothold) |
|-----------|--------------------|----------------------|
| `humour-appropriateness-scorer` | Humour present and tone-matched to risk; **safety gate** fails if humour softens/obscures verdict or footwear advice | ≥ 0.75 avg |
| `swedish-saying-appropriateness-scorer` | Authentic spelling + contextual proverb when used; invented sayings fail | ≥ 0.75 avg |

- **Fixtures**: `src/evals/datasets/humour-swedish-saying.json` (2–3 hand-labeled cases)
- **Implementation**: `src/evals/humour-judge.scorers.ts`
- **CI / `npm test`**: inject `mockAnalyze` (function-mode analyze) — **no live Gemini**
- **Live**: construct scorers with `{ model: 'google/gemini-2.0-flash' }` and call `.run` / `runEvals`

See also `docs/evals.md` § LLM-as-Judge Scoring and § Phase 2.
