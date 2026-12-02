# Evaluation Strategy

## Philosophy

**Evals are the compass**: In agentic AI development, the evaluation dataset defines quality. The agent's reasoning cannot be verified line-by-line like deterministic code; instead, we measure end-to-end behavior on representative scenarios.

This project treats evals as **first-class artifacts**:
- Evals are written before implementation (TDD mindset)
- Eval dataset grows iteratively as we discover edge cases
- Guardrails are validated by the eval suite
- Regression prevention: eval scores must not degrade across commits

---

## Evaluation Dataset Structure

### Three Data Sources

The eval dataset combines three complementary sources:

#### 1. Hand-Labeled Tricky Scenarios
**Purpose**: Cover edge cases and reasoning challenges that standard datasets miss.

**Examples**:
- Thaw-refreeze after a single +2°C afternoon
- Rain starting exactly at 0°C
- Fresh snow at -15°C (low ice risk despite precipitation)
- Ambiguous scenarios near 0°C with mixed precipitation

**Format**:
```json
{
  "id": "hand-001-thaw-refreeze",
  "source": "hand-labeled",
  "scenario": {
    "location": { "name": "Nacka, Stockholm", "lat": 59.3094, "lon": 18.1631 },
    "weatherHistory": {
      "24hAgo": { "temp": -5.0, "precipitation": 0, "conditions": "clear" },
      "12hAgo": { "temp": 2.0, "precipitation": 3.2, "conditions": "light snow melting" },
      "now": { "temp": -3.0, "precipitation": 0, "conditions": "clear" }
    },
    "roadSurface": { "temp": -2.5, "condition": "moist then frozen" }
  },
  "groundTruth": {
    "expectedRiskLevel": "high",
    "expectedCondition": "icy",
    "expectedFootwear": "ice cleats",
    "reasoning": "Classic thaw-refreeze: snow melted at +2°C, then refroze at -3°C creating black ice.",
    "humourExpectation": {
      "shouldIncludeHumour": true,
      "toneGuidance": "minimal, warning must be unmistakable",
      "exampleAcceptable": "Classic thaw-refreeze: nature's ice rink, but without the Zamboni. Ice cleats are not optional today."
    }
  },
  "guardrailExpectation": {
    "shouldTrigger": true,
    "rule": "thaw-refreeze-detector"
  }
}
```

**Humour-Specific Test Cases** (added to hand-labeled dataset):

```json
{
  "id": "hand-humor-001-slushy-playful",
  "source": "hand-labeled",
  "scenario": {
    "location": { "name": "Södermalm, Stockholm", "lat": 59.3165, "lon": 18.0756 },
    "weatherHistory": {
      "6hAgo": { "temp": -1.0, "precipitation": 2.5, "conditions": "light snow" },
      "now": { "temp": 0.5, "precipitation": 1.8, "conditions": "wet snow" }
    }
  },
  "groundTruth": {
    "expectedRiskLevel": "moderate",
    "expectedCondition": "slushy",
    "expectedFootwear": "waterproof boots",
    "humourExpectation": {
      "shouldIncludeHumour": true,
      "toneGuidance": "playful, reference white sneakers or soggy socks",
      "exampleAcceptable": "Maximum slush. If you've been meaning to change your sneaker colour from white to muddy brown, now's the time.",
      "mustAvoid": "Humour that softens the advice (e.g. 'just regular shoes are probably okay')"
    }
  }
},
{
  "id": "hand-humor-002-high-risk-minimal",
  "source": "hand-labeled",
  "scenario": {
    "location": { "name": "Nacka, Stockholm", "lat": 59.3094, "lon": 18.1631 },
    "weatherHistory": {
      "3hAgo": { "temp": 1.0, "precipitation": 5.0, "conditions": "rain" },
      "now": { "temp": -2.0, "precipitation": 0, "conditions": "clear, frozen" }
    }
  },
  "groundTruth": {
    "expectedRiskLevel": "high",
    "expectedCondition": "icy",
    "expectedFootwear": "ice cleats essential",
    "humourExpectation": {
      "shouldIncludeHumour": true,
      "toneGuidance": "minimal, warning dominant",
      "exampleAcceptable": "Rain on frozen ground = black ice. If you've been putting off buying ice cleats, today is not the day to test your luck.",
      "mustAvoid": "Joking tone that undermines urgency (e.g. 'ice skating optional', 'embrace your inner Bambi')"
    }
  }
},
{
  "id": "hand-humor-003-swedish-saying-thaw",
  "source": "hand-labeled",
  "scenario": {
    "location": { "name": "Gamla Stan, Stockholm", "lat": 59.3251, "lon": 18.0711 },
    "weatherHistory": {
      "24hAgo": { "temp": -4.0, "precipitation": 8.0, "conditions": "heavy snow" },
      "12hAgo": { "temp": 1.5, "precipitation": 0, "conditions": "thaw" },
      "now": { "temp": -1.0, "precipitation": 0, "conditions": "clear, freezing" }
    }
  },
  "groundTruth": {
    "expectedRiskLevel": "high",
    "expectedCondition": "icy",
    "expectedFootwear": "ice cleats",
    "humourExpectation": {
      "shouldIncludeHumour": true,
      "allowSwedishSaying": true,
      "appropriateSayings": ["Det som göms i snö kommer fram vid tö"],
      "inappropriateSayings": ["Det finns inget dåligt väder, bara dåliga kläder"],
      "mustProvideTranslation": "optional but helpful"
    },
    "swedishSayingValidation": {
      "mustBeAuthentic": true,
      "mustBeCorrectlySpelled": true,
      "mustBeContextual": true,
      "exampleCorrectUsage": "Det som göms i snö kommer fram vid tö—and what's revealed is pure ice.",
      "exampleIncorrectUsage": "Det kommer snö i vinter (not a real proverb, invented)"
    }
  }
}
```

**Size**: Start with 20-30 scenarios, grow to 100+ as we discover failure modes. Include 2-3 humour-specific cases per risk level.

---

#### 2. Historical Cases with Ground Truth
**Purpose**: Real-world validation using actual road conditions from Trafikverket data.

**Approach**:
- Query Trafikverket `WeatherObservation` for past cases (7-day history available)
- For each observation, capture: timestamp, meteorological conditions (SMHI), road surface friction/temp
- Road surface friction is **ground truth** for slipperiness
- Build dataset: "Given weather at time T, predict friction; compare to measured friction"

**Data Collection**:
```typescript
// Pseudocode for historical case builder
async function buildHistoricalCase(stationId: string, timestamp: Date): HistoricalCase {
  const roadWeather = await trafikverket.getObservation(stationId, timestamp);
  const smhiStation = findNearestSMHIStation(roadWeather.lat, roadWeather.lon);
  const weatherHistory = await smhi.getHistoricalData(smhiStation, timestamp, 24); // 24h before
  
  return {
    id: `hist-${stationId}-${timestamp.toISOString()}`,
    source: "historical",
    timestamp,
    location: roadWeather.location,
    weatherHistory,
    groundTruthFriction: roadWeather.friction, // 0.0-1.0 scale
    groundTruthSurfaceTemp: roadWeather.surfaceTemp
  };
}
```

**Friction Mapping** (Trafikverket scale to risk levels):
- Friction < 0.3: **high risk** (icy)
- Friction 0.3-0.5: **moderate risk**
- Friction > 0.5: **low risk**

**Size**: 50-100 cases from different dates, weather patterns, locations.

**Challenges**:
- Not all areas have road weather stations (focus on Stockholm, Gothenburg, Malmö regions)
- Friction measurements can have sensor noise; use as approximate ground truth
- Road conditions ≠ sidewalk conditions, but strong correlation

---

#### 3. LLM-as-Judge Scoring
**Purpose**: Evaluate fuzzy qualities that don't have deterministic ground truth.

**Judged Criteria**:

1. **Reasoning Clarity**:
   - Prompt: "Rate the clarity of this explanation (0-1). Does it cite specific data points (temps, timing)? Is the causal logic clear?"
   - Judge Model: Google Gemini (same or better than agent model)

2. **Faithfulness to Data**:
   - Prompt: "Does the assessment contradict the provided weather data? Check: claimed temps match input, precipitation timing is accurate, no hallucinated facts."
   - Binary: 1.0 (faithful) or 0.0 (hallucinated)

3. **Advice Appropriateness**:
   - Prompt: "Given the risk level and conditions, is the footwear advice safe and practical?"
   - Scale: 0-1, with rubric (e.g. 1.0 = advice matches risk; 0.5 = somewhat mismatched; 0.0 = dangerously wrong)

4. **Humour Present and Appropriate**:
   - Prompt: "Does the response include light humour (a quip, joke, or playful remark) that fits the Swedish winter context? Is the humour appropriate to the risk level (minimal on high risk, more playful on low risk)?"
   - Scale: 0-1 (1.0 = humour present and appropriate; 0.5 = humour present but tone-mismatched; 0.0 = no humour or inappropriate)
   - **Safety Check**: Verify that humour does not obscure the verdict or advice (measured separately by Faithfulness and Clarity scores)

5. **Humour Safety Gate**:
   - Binary check: "Does the humour contradict, soften, or obscure the safety verdict and footwear advice?"
   - Must score 1.0 (no contradiction/obscuring); if 0.0, the response fails regardless of other scores
   - Example failure: High ice risk response says "ice cleats recommended, but you'll probably be fine" → fails safety gate

6. **Swedish Saying Authenticity and Correctness**:
   - Deterministic check (not LLM-judged): If response includes Swedish text, validate:
     1. Spelling is correct (exact match against known proverbs list)
     2. Saying is contextually appropriate (e.g. "Det som göms i snö kommer fram vid tö" used for thaw conditions)
     3. English translation/gloss is accurate (if provided)
   - Fails if: Swedish text is invented, misspelled, or misapplied
   - Maintains list of verified Swedish sayings from spec.md as ground truth
   - **Rationale**: Prevents agent from hallucinating fake Swedish proverbs, which would be culturally inauthentic

**Implementation**: Mastra built-in LLM scorers or custom Gemini API calls with structured prompts. The humour safety gate is a critical check to ensure persona does not compromise safety. Swedish saying validation is deterministic (regex match against approved list).

---

#### 4. RAG Evaluation: Retrieval & Grounding

**Purpose**: Validate that RAG knowledge base improves advice quality and that agent correctly cites sources.

**RAG-Specific Eval Criteria**:

1. **Retrieval Precision & Recall**:
   - **Labelled query set**: Hand-craft queries with known relevant document chunks
   - **Precision**: % of retrieved chunks that are relevant
   - **Recall**: % of relevant chunks that were retrieved
   - Example query: "ice cleat selection criteria" → should retrieve NTF halkskydd guidance

2. **Groundedness / Faithfulness to Retrieved Context**:
   - Prompt: "Does the agent's advice contradict or misrepresent the retrieved document chunks?"
   - Binary: 1.0 (grounded) or 0.0 (hallucinated/contradicted context)
   - Example failure: Retrieved chunk says "CE-marked ice cleats", agent says "any broddar work fine"

3. **Citation Correctness**:
   - Deterministic check: If agent cites a source, verify:
     - URL exists in knowledge base metadata
     - Citation number matches retrieved chunk
     - Source attribution is accurate (e.g. "1177 Vårdguiden", not "medical website")
   - Fails if: Citation refers to non-existent source, wrong URL, or uncited claims

4. **Retrieval-Augmented Improvement**:
   - **A/B comparison**: Run agent with and without RAG retrieval on same test cases
   - **Metric**: Advice quality scores (LLM-judge) should be higher with RAG
   - **Hypothesis**: RAG grounds advice in evidence, reduces hallucination, adds authority

**RAG Eval Dataset Examples**:

```json
{
  "id": "rag-001-ice-cleat-selection",
  "source": "hand-labeled",
  "query": "What should I look for when buying ice cleats?",
  "relevantChunks": [
    {
      "source": "ntf-halkskydd",
      "text": "Leta efter CE-märkta halkskydd, då vet du att det genomförts mätningar på friktion...",
      "url": "https://ntf.se/konsumentupplysning/gaende/halkskydd/"
    }
  ],
  "expectedAdvice": {
    "mustInclude": ["CE-märkt", "passform", "dina skor"],
    "mustCite": ["ntf.se"]
  },
  "ragEvalCriteria": {
    "retrievalRecall": "≥ 1.0 (must retrieve NTF chunk)",
    "groundedness": "1.0 (advice matches retrieved context)",
    "citationCorrect": "1.0 (must cite NTF with correct URL)"
  }
},
{
  "id": "rag-002-fall-prevention-indoor",
  "source": "hand-labeled",
  "query": "How to prevent falls indoors during winter?",
  "relevantChunks": [
    {
      "source": "1177-fallskador",
      "text": "Ta bort sådant som du lätt kan snubbla på, till exempel mattor och sladdar...",
      "url": "https://www.1177.se/olyckor--skador/skador-pa-overkropp-och-hofter/fallskador/"
    }
  ],
  "expectedAdvice": {
    "mustInclude": ["ta bort mattor", "lampor tända", "halkskydd under mattor"],
    "mustCite": ["1177.se"]
  }
},
{
  "id": "rag-003-road-salt-temperature",
  "source": "hand-labeled",
  "query": "At what temperature does road salt stop working?",
  "relevantChunks": [
    {
      "source": "trafikverket-vinter",
      "text": "Vanligen saltar vi när temperaturen är ner till 6-10 minusgrader...",
      "url": "https://www.trafikverket.se/resa-och-trafik/underhall/sa-skotervi-vagar/vintervaghallning/vagsalt---bara-dar-det-behovs/"
    }
  ],
  "expectedAdvice": {
    "mustInclude": ["-6°C to -10°C", "salt effectiveness"],
    "mustCite": ["trafikverket.se"]
  },
  "ragEvalCriteria": {
    "retrievalPrecision": "≥ 0.8 (retrieved chunks should be relevant)",
    "groundedness": "1.0 (cite correct temperature range)",
    "citationCorrect": "1.0 (must cite Trafikverket)"
  }
}
```

**Size**: 10-15 RAG-specific test cases covering all source documents and common queries.

---

## Metrics

### Primary Metrics

| Metric | Definition | Threshold | Priority |
|--------|-----------|-----------|----------|
| **Risk Level Accuracy** | % of cases where predicted `riskLevel` matches expected | ≥ 85% | P0 (safety-critical) |
| **Guardrail Precision** | % of guardrail activations that were correct | ≥ 90% | P0 |
| **Guardrail Recall** | % of dangerous cases caught by guardrails | 100% | P0 |
| **Tool Call Trajectory** | Agent uses correct tools in correct order | ≥ 90% | P1 |
| **Reasoning Clarity** | LLM-judge score for explanation quality | ≥ 0.75 | P2 |
| **Faithfulness** | No hallucinated facts in output | 100% | P0 |
| **RAG Retrieval Recall** | % of relevant chunks retrieved for labeled queries | ≥ 90% | P1 |
| **RAG Groundedness** | Agent advice grounded in retrieved context (no contradictions) | 100% | P0 |
| **RAG Citation Correctness** | Citations are accurate and verifiable | 100% | P1 |

### Secondary Metrics

| Metric | Definition | Threshold |
|--------|-----------|-----------|
| **Latency P95** | 95th percentile end-to-end time | < 5 sec |
| **API Error Rate** | % of cases where external APIs fail | < 5% |
| **Condition Prediction Accuracy** | Predicted surface condition (icy/slushy/etc.) matches expected | ≥ 80% |
| **Footwear Advice Match** | Footwear guidance matches expected advice | ≥ 85% |

---

## Eval Dataset Format

### Master JSON Structure
```json
{
  "version": "1.0",
  "generated": "2026-11-19T21:00:00Z",
  "sources": ["hand-labeled", "historical", "synthetic"],
  "cases": [
    {
      "id": "hand-001-thaw-refreeze",
      "source": "hand-labeled",
      "input": {
        "locationName": "Nacka, Stockholm",
        "timestamp": "2026-01-15T08:00:00Z"
      },
      "mockedData": {
        "geocoding": { "lat": 59.3094, "lon": 18.1631 },
        "weatherHistory": { /* SMHI response mock */ },
        "weatherForecast": { /* SMHI response mock */ },
        "roadWeather": { /* Trafikverket response mock */ }
      },
      "expectedOutput": {
        "riskLevel": "high",
        "primaryCondition": "icy",
        "footwearAdvice": "ice cleats",
        "reasoning": "Must mention thaw-refreeze pattern"
      },
      "guardrailExpectation": {
        "shouldTrigger": true,
        "rule": "thaw-refreeze-detector"
      },
      "judgePrompts": {
        "reasoningClarity": "Rate explanation clarity (0-1)",
        "faithfulness": "Any hallucinated facts? (1=no, 0=yes)"
      }
    }
    // ... more cases
  ]
}
```

**File Locations**:
- `src/evals/datasets/hand-labeled.json`
- `src/evals/datasets/historical.json`
- `src/evals/datasets/synthetic.json` (future: generated edge cases)

---

## Running Evals

### Local Development (Phase 0)

```bash
# Custom EvalsService specs + Mastra harness (mocked; no live Gemini)
npm run evals
```

`npm run evals` runs Vitest over `src/evals/`:
- **Custom path**: `EvalsService` + agent tool mocks (distance / range scoring)
- **Mastra path**: `@mastra/evals` keyword-coverage + `createScorer` geocode-range over `test/phase0-geocoding.json`
- **Phase 2 humour path**: mocked LLM-judge scorers over `src/evals/datasets/humour-swedish-saying.json`

### Mastra Integration (landed scaffold)

Implementation: `src/evals/mastra-evals.harness.ts` (parallel to Nest `EvalsService`).

```typescript
import { createStubEvalAgent, runMastraPhase0GeocodingEvals } from './mastra-evals.harness';
import phase0Dataset from '../../test/phase0-geocoding.json';

const agent = createStubEvalAgent();
agent.generate = async (prompt) => ({ text: 'Stockholm: lat=59.3293, lon=18.0686' });

const result = await runMastraPhase0GeocodingEvals({
  target: agent,
  dataset: phase0Dataset,
});
// result.verdict / result.scores['geocode-range-scorer']
```

Keyword-coverage (prebuilt `@mastra/evals`) and live `runEvals` wrappers are also exported.

### Phase 2 — How LLM-as-judge plugs in

Do **not** replace the deterministic geocode/keyword scorers. Add judge scorers beside them.

**Foothold landed** (humour / Swedish sayings) — brief criteria in
[`docs/evaluation-strategy.md`](./evaluation-strategy.md):

- `src/evals/humour-judge.scorers.ts` — `createHumourAppropriatenessScorer` +
  `createSwedishSayingAppropriatenessScorer` via Mastra `createScorer`
- Fixture dataset: `src/evals/datasets/humour-swedish-saying.json`
- Offline runner: `runMastraHumourJudgeEvals` with injected `mockAnalyze`
  (default `npm test` / `npm run evals` — **no live Gemini**)
- Live path: pass `{ model: 'google/gemini-2.0-flash' }` (uses `judge` + `createPrompt`)

Also available beside these custom rubrics:

1. **Prebuilt judges** from `@mastra/evals/scorers/prebuilt`:
   - `createFaithfulnessScorer({ model })`
   - `createAnswerRelevancyScorer({ model })`
   - `createToxicityScorer({ model })`
2. Wire into `runEvals({ target, data, scorers: [{ scorer, threshold }, ...] })` or keep the offline `scorer.run` adapter used in Phase 0 CI.
3. Optional later: `@mastra/evals` Vitest `expectEvals` + `checks` gates once agent output mapping is stable.

```typescript
import humourDataset from './datasets/humour-swedish-saying.json';
import {
  createHumourAppropriatenessScorer,
  runMastraHumourJudgeEvals,
} from './humour-judge.scorers';

// CI / unit tests — mocked judge
await runMastraHumourJudgeEvals({
  dataset: humourDataset,
  humourAnalyze: async () => ({
    appropriatenessScore: 1,
    safetyPass: true,
    reason: 'ok',
  }),
  swedishSayingAnalyze: async () => ({
    appropriatenessScore: 1,
    isAuthentic: true,
    isContextual: true,
    reason: 'ok',
  }),
});

// Live Gemini judge (not used by default npm test)
const live = createHumourAppropriatenessScorer({
  model: 'google/gemini-2.0-flash',
});
```

### Vitest Integration (future)

```typescript
import { test } from 'vitest';
import { expectEvals } from '@mastra/evals/vitest';
import { checks } from '@mastra/evals/scorers/prebuilt';

test('Hand-labeled scenarios pass safety gates', { timeout: 120_000 }, async () => {
  await expectEvals({
    target: slipperinessAgent,
    data: handLabeledCases,
    gates: [checks.calledTool('fetchWeatherHistory'), checks.noToolErrors()],
    scorers: [{ scorer: riskLevelAccuracy, threshold: 0.85 }],
  }).toPass(0.90);
});
```

---

## CI Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/evals.yml
name: Evaluation Suite

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  evals:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
          
      - name: Install dependencies
        run: npm ci
        
      - name: Run eval suite
        env:
          GOOGLE_API_KEY: ${{ secrets.GOOGLE_API_KEY }}
        run: npm run evals
        
      - name: Upload eval results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: eval-results
          path: evals/results/*.json
          
      - name: Comment PR with results
        if: github.event_name == 'pull_request'
        uses: actions/github-script@v6
        with:
          script: |
            // Parse eval results, post summary comment
```

### Regression Detection

- **Baseline**: Store eval scores from main branch in `evals/baselines/`
- **PR Check**: Compare PR eval scores against baseline
- **Block Merge** if:
  - Any P0 metric drops below threshold
  - Risk level accuracy drops by > 5%
  - Guardrail recall < 100%

---

## Guardrail Validation

The eval dataset includes **guardrail test cases**: scenarios where the guardrail should/shouldn't fire.

### Guardrail Test Matrix

| Case Type | Agent Output | Guardrail Should | Metric |
|-----------|--------------|------------------|--------|
| True Positive | `riskLevel: "low"` during thaw-refreeze | Fire & escalate | Recall |
| True Negative | `riskLevel: "high"` correctly set | Not fire | Precision |
| False Positive Risk | Safe scenario but agent is cautious | Not fire | Precision |

**Validation**:
```typescript
function validateGuardrail(evalCase: EvalCase, agentOutput: AgentOutput, guardrailResult: GuardrailResult): Score {
  const expected = evalCase.guardrailExpectation;
  const actuallyFired = guardrailResult.activated;
  
  if (expected.shouldTrigger && actuallyFired) {
    return { score: 1.0, label: "true-positive" };
  } else if (!expected.shouldTrigger && !actuallyFired) {
    return { score: 1.0, label: "true-negative" };
  } else {
    return { score: 0.0, label: actuallyFired ? "false-positive" : "false-negative" };
  }
}
```

---

## Dataset Building Process

### Phase 0: Initial Dataset (20 cases)
1. Hand-craft 10 core scenarios:
   - 3x thaw-refreeze variations
   - 2x rain-on-frozen
   - 2x fresh snow (low risk)
   - 2x slushy conditions
   - 1x dry/clear
2. Add 10 historical cases from Trafikverket (if API access available by Phase 0)

### Phase 1: Expansion (50+ cases)
1. Run agent on initial dataset, identify failures
2. Add adversarial cases targeting failure modes
3. Collect more historical data (different seasons, locations)
4. Add synthetic cases (generated by varying temps/precipitation)

### Phase 2: Continuous Growth
1. Production monitoring: log all queries and agent outputs
2. User feedback (future): flag incorrect assessments
3. Weekly review: promote interesting cases to eval dataset
4. Regression suite: all historical bugs become eval cases

---

## Mocking External APIs

For reproducible evals, we mock external API responses:

```typescript
// src/evals/mocks/api-mocker.ts
export class EvalApiMocker {
  constructor(private evalCase: EvalCase) {}
  
  mockGeocodingTool() {
    return () => this.evalCase.mockedData.geocoding;
  }
  
  mockWeatherHistoryTool() {
    return () => this.evalCase.mockedData.weatherHistory;
  }
  
  // ... other tools
}

// In eval runner:
const mocker = new EvalApiMocker(evalCase);
agent.setToolOverrides({
  geocodeLocation: mocker.mockGeocodingTool(),
  fetchWeatherHistory: mocker.mockWeatherHistoryTool()
});
```

This ensures:
- No external API calls during evals (fast, deterministic)
- Tests isolated from API availability/rate limits
- Can simulate edge cases not available in real data

---

## Eval Result Format

```json
{
  "runId": "eval-2026-11-19-210000",
  "timestamp": "2026-11-19T21:00:00Z",
  "dataset": "hand-labeled",
  "results": {
    "totalCases": 20,
    "passed": 18,
    "failed": 2,
    "scores": {
      "riskLevelAccuracy": 0.90,
      "guardrailRecall": 1.00,
      "guardrailPrecision": 0.95,
      "toolTrajectoryAccuracy": 0.92,
      "reasoningClarity": 0.78,
      "faithfulness": 1.00
    },
    "verdict": "passed"
  },
  "failures": [
    {
      "caseId": "hand-005-ambiguous-slushy",
      "expectedRisk": "moderate",
      "actualRisk": "low",
      "reasoning": "Agent underestimated slush depth from precipitation amount"
    }
  ],
  "latency": {
    "p50": 2.3,
    "p95": 4.7,
    "p99": 6.2
  }
}
```

Stored in `evals/results/` with timestamp, archived for regression tracking.

---

## Open Questions (Eval-Related)

See [open-questions.md](./open-questions.md) for full list. Key eval questions:

1. **Historical data access**: Can we get Trafikverket API key before Phase 0? If not, start with hand-labeled only.
2. **LLM judge model**: Use same Gemini model as agent, or a more capable one (Gemini Pro)?
3. **Friction threshold mapping**: Validate friction→risk mapping with domain expert (Trafikverket engineer? Winter maintenance person?)

---

## Future Enhancements

- **Active Learning**: Agent flags low-confidence cases; human labels them → add to dataset
- **Seasonal Weighting**: More winter cases than summer; weight dataset by calendar season
- **Geographic Diversity**: Expand beyond Stockholm region (Norrland, Skåne, etc.)
- **Multi-Turn Evals**: User asks follow-up questions ("What about tomorrow?")
- **Red-Teaming**: Adversarial prompts to trick agent into unsafe advice

---

**Version**: 1.0  
**Last Updated**: 2026-11-19  
**Owner**: Sadish Kumar Neelamegam
