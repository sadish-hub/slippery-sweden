# Product Specification: Swedish Winter Slipperiness Predictor

## Vision

An AI-powered service that translates raw weather data into actionable winter walking advice for Swedish residents. Given a location, the system predicts slipperiness risk and recommends appropriate footwear.

---

## User Stories

### Primary User Journey

**As a** Stockholm resident preparing for my morning commute  
**I want to** know if sidewalks will be icy, slushy, or snowy today  
**So that** I can choose the right footwear and avoid falls

**Acceptance Criteria**:
- User provides area name (e.g. "Nacka, Stockholm" or "Gamla Stan")
- System returns slipperiness assessment within 5 seconds
- Output includes: risk category, reasoning, and footwear advice
- System explains its reasoning based on weather conditions

### Secondary Scenarios

1. **Fresh snowfall at steady cold**: "It snowed overnight and temperature has stayed at -5°C. Snow is fresh and soft, not icy yet. Regular winter boots are fine."

2. **Thaw-then-freeze cycle**: "Temperature was +3°C yesterday (thawing), now -2°C. High ice risk from refrozen meltwater. Wear ice cleats."

3. **Rain on frozen ground**: "Rain started at 0°C ground temperature. Immediate black ice risk. Avoid travel if possible; if going out, use ice cleats and extreme caution."

4. **Slushy conditions**: "Temperature near 0°C with ongoing snow. Very slushy, messy conditions. Avoid white/fabric shoes; wear waterproof boots."

---

## Inputs & Outputs

### Input
- **Location**: Area name (e.g. "Nacka", "Stockholm City", "Södermalm")
  - System geocodes to lat/lon for weather API queries
  - Stored as structured data: `{ name: string, lat: number, lon: number }`

### Response Tone & Persona

The agent's responses should be **friendly, witty, and grounded in Swedish winter culture**. Each response should include **one short, light joke or quip** that matches the assessed condition.

**Core Requirements**:
- **Safety first**: Humour must never obscure, soften, or contradict the risk verdict and footwear advice
- **Clarity**: The verdict and advice come first and are stated clearly; humour is additive
- **Appropriate intensity**: On **high ice risk**, keep humour minimal and the warning unmistakable; on low/moderate risk, be more playful
- **Cultural fit**: Reference Swedish winter experiences (e.g. ice cleats season, white sneaker regret, bus delays)
- **Swedish proverbs/sayings**: Weave in authentic Swedish proverbs, sayings, and phrases when contextually appropriate, with English translation/gloss when helpful for clarity

**Authentic Swedish Sayings for Winter Context**:

Well-known Swedish proverbs that may be contextually woven into responses (all verified authentic):

1. **"Det finns inget dåligt väder, bara dåliga kläder"**  
   Translation: "There's no such thing as bad weather, only the wrong clothes"  
   Use case: Any condition, especially when emphasizing footwear choice

2. **"Det som göms i snö kommer fram vid tö"**  
   Translation: "What is hidden in snow is revealed at thaw"  
   Use case: Thaw conditions, when old snow/ice becomes visible; metaphorically about hidden dangers

3. **"Det gäller att smida medan järnet är varmt"**  
   Translation: "You should forge while the iron is hot" (Strike while the iron is hot)  
   Use case: When conditions are changing rapidly; act on current info

4. **"Det som inte dödar, härdar"**  
   Translation: "What doesn't kill you makes you harder/stronger"  
   Use case: Moderate conditions; light toughening-up humor (use sparingly, never on high risk)

**Note**: Only use genuine, verified Swedish sayings. Do not invent or paraphrase proverbs. If a saying is used, it must be spelled correctly and applied in a contextually appropriate way.

**Example Quips by Risk Category**:

**High Ice Risk (Minimal Humour)**:
- "Classic thaw-refreeze: nature's ice rink, but without the Zamboni. Ice cleats are not optional today."
- "Black ice conditions. If you've been putting off buying ice cleats, today is not the day to test your luck."
- "Det som göms i snö kommer fram vid tö—and what's revealed is pure ice. Ice cleats essential."

**Moderate Risk (Light Humour)**:
- "Slippery in spots. Good traction helps, or you'll be doing the Swedish shuffle all the way to work."
- "Older snow is playing tricks—looks harmless, grips like a politician. Consider ice cleats."
- "Det finns inget dåligt väder, bara dåliga kläder—and today, bad clothes means shoes without grip."

**Low Risk / Slushy (More Playful)**:
- "Maximum slush. If you've been meaning to change your sneaker colour from white to muddy brown, now's the time."
- "Fresh snow at steady cold—this is the good kind. Your regular boots can handle it without the drama. Det finns inget dåligt väder, right?"
- "Very slushy. Waterproof boots recommended, unless you're into the soggy sock aesthetic."

**Dry / Clear (Playful)**:
- "Clear and cold. Your footwear options are wide open—even those sneakers you retired in November."
- "Dry conditions. The streets won't betray you today. Walk with confidence."

**Note**: Swedish sayings should feel natural and contextual, not forced. One quip OR one Swedish saying per response is sufficient; combining both should be done sparingly and only when it enhances clarity or humor.

**Integration**: Humour is part of the agent's natural language reasoning output, not a separate field in the JSON response.

### Output (JSON)
```json
{
  "location": {
    "name": "Nacka, Stockholm",
    "lat": 59.3094,
    "lon": 18.1631
  },
  "assessment": {
    "riskLevel": "high" | "moderate" | "low",
    "primaryCondition": "icy" | "slushy" | "snowy" | "dry" | "wet",
    "reasoning": "Temperature was +2°C yesterday with thaw, now -3°C. Classic thaw-refreeze pattern creates black ice risk.",
    "confidence": "high" | "medium" | "low"
  },
  "advice": {
    "footwear": "Ice cleats or grip shoes essential",
    "additional": "Walk carefully; prioritize cleared/salted paths",
    "alternatives": "Consider public transport if walking distance is long"
  },
  "dataContext": {
    "currentTemp": -3.0,
    "tempRange24h": { "min": -3.5, "max": 2.1 },
    "precipitation24h": 5.2,
    "roadSurfaceTemp": -2.8,
    "observationTime": "2026-11-19T21:00:00Z"
  }
}
```

---

## Risk Categories & Footwear Mapping

### Ice Risk Levels

| Risk Level | Conditions | Footwear Advice |
|------------|-----------|-----------------|
| **High** | Thaw-refreeze cycle; rain on frozen ground; temperature oscillating around 0°C | Ice cleats / grip shoes **essential** |
| **Moderate** | Partial thaw; older snow compacted; temperatures -1°C to +1°C | Shoes with good traction; consider ice cleats |
| **Low** | Fresh snow at steady cold; dry cold; fully cleared/salted | Regular winter boots sufficient |

### Surface Conditions

| Condition | Description | Footwear Guidance |
|-----------|-------------|-------------------|
| **Icy** | Frozen meltwater, black ice, compacted snow refrozen | Ice cleats / grip shoes |
| **Slushy** | Wet snow, temperature near 0°C, ongoing precipitation | Waterproof boots; avoid fabric/white shoes |
| **Snowy** | Fresh snow, not compacted, steady cold temps | Regular winter boots with good tread |
| **Dry** | No precipitation, cold, cleared surfaces | Any winter footwear |
| **Wet** | Rain above freezing, puddling | Waterproof boots |

---

## Agent Architecture

### Agent Role

The **Slipperiness Assessment Agent** (Google Gemini model) acts as a reasoning layer that:
- Fetches weather data through tools
- Analyzes temporal patterns (thaw-refreeze, precipitation timing)
- Evaluates multiple signals (air temp, road surface temp, precipitation, wind)
- Produces natural-language reasoning and structured risk assessment
- Delivers advice with a friendly, witty tone that includes light humour appropriate to the condition

### Agent Tools

The agent has access to the following tools:

#### 1. `geocodeLocation`
- **Purpose**: Convert area name to coordinates
- **Input**: `{ locationName: string }`
- **Output**: `{ lat: number, lon: number, canonicalName: string }`
- **Provider**: OpenStreetMap Nominatim API (free, no auth) or Google Geocoding API

#### 2. `fetchWeatherHistory`
- **Purpose**: Get recent weather observations (past 24-48 hours)
- **Input**: `{ lat: number, lon: number, hoursBack: number }`
- **Output**: Hourly observations and, when complete, `observed24h` (current temperature, timestamp, min/max and total precipitation). The agent requests 27 hours to allow for reporting delays. The last 24 hourly observations ending at the latest measured temperature define the summary; forecasts never contribute.
- **Station selection**: Keep the nearest active temperature station. If it has no hourly precipitation in the requested window, use a single active precipitation gauge within 50 km of the requested location, if available. `precipitationProxy` identifies its station and distance. The assessment discloses the proxy and sets confidence to low. Incomplete history also forces low confidence.
- **Data Source**: SMHI Meteorological Observations API
  - Endpoint: `https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/{parameter}/station/{station}/period/{period}/data.json` (`latest-day` up to 24 hours, otherwise `latest-months`)
  - Parameters: 1=air temp, 7=hourly precipitation, 4=wind speed
  - License: CC BY 4.0 SE (attribution required)
  - Ref: [SMHI Open Data docs](https://opendata.smhi.se/apidocs/metobs)

#### 3. `fetchWeatherForecast`
- **Purpose**: Get upcoming weather forecast (next 12-24 hours)
- **Input**: `{ lat: number, lon: number }`
- **Output**: Hourly forecast with temp, precipitation, conditions
- **Data Source**: SMHI Meteorological Forecast API
  - Endpoint: `https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/{lon}/lat/{lat}/data.json`
  - Retry a 503 once after one second if no `Retry-After` header is present. Persistent errors remain tool failures.
  - License: CC BY 4.0 SE
  - Ref: [SMHI forecast docs](https://opendata.smhi.se/apidocs/metfcst)

#### 4. `fetchRoadWeather`
- **Purpose**: Get road surface conditions from nearby road weather stations
- **Input**: `{ lat: number, lon: number, radiusKm: number }`
- **Output**: Road surface temp, friction measurement, surface condition
- **Data Source**: Trafikverket WeatherMeasurePoint API
  - Endpoint: `https://api.trafikinfo.trafikverket.se/v2/data.xml` (POST with XML request)
  - ObjectType: `WeatherMeasurePoint` (latest reading per station)
  - Namespace: `Road.WeatherInfo`, schema version 2.1
  - Auth: API key required (free registration at data.trafikverket.se)
  - License: Custom API license (requires acceptance on registration)
  - Ref: [Trafikverket API docs](https://data.trafikverket.se/documentation/datacache)

#### 5. `retrieveKnowledgeBase`
- **Purpose**: Retrieve relevant safety and footwear guidance from RAG knowledge base
- **Input**: `{ query: string, topK: number }`
- **Output**: Array of relevant document chunks with metadata (source, URL, snippet)
- **Data Source**: Curated winter-safety knowledge base (see RAG Knowledge Base section below)
- **Implementation**: Vector similarity search against embedded documents

#### Tool Selection Logic (Agent Prompt Guidance)

The agent should:
1. Always geocode first
2. Fetch weather history to detect thaw-refreeze patterns
3. Fetch forecast to understand upcoming conditions
4. Optionally fetch road weather if available nearby (urban areas more likely to have stations)
5. **Retrieve relevant safety/footwear guidance from knowledge base** (for grounding advice in authoritative sources)
6. Synthesize all signals and retrieved context into assessment

---

## RAG Knowledge Base

### Purpose

Ground the agent's footwear and safety advice in **authoritative, citable sources** rather than relying solely on the LLM's pre-training. The knowledge base provides:
- Evidence-based fall prevention guidance
- Ice cleat and footwear selection criteria
- Gritting/sanding practices and road conditions context
- Citations for user transparency

### Source Documents

All sources are **publicly accessible, legally reusable**, and attribution is provided:

#### 1. **1177 Vårdguiden: Fall Prevention for Older Adults**
- **URL**: https://www.1177.se/olyckor--skador/skador-pa-overkropp-och-hofter/fallskador/
- **License**: Public domain health information (1177 is Swedish public healthcare advice)
- **Content**: 
  - Risk factors for falls (balance, medication, alcohol)
  - Indoor/outdoor safety measures
  - Halkskydd (ice cleat) recommendations
  - Training exercises (strength, balance)
  - What to do if you fall
- **Chunk examples**: "Använd halkskydd till dina skor, till exempel broddar", "Sanda eller salta vid ingången till ditt hus när det är halt"

#### 2. **NTF (Nationalföreningen för Trafiksäkerhetens Främjande): Ice Cleat Guidance**
- **URL**: https://ntf.se/konsumentupplysning/gaende/halkskydd/
- **License**: Public traffic safety information
- **Content**:
  - CE-marked ice cleat selection criteria
  - Different types of halkskydd (dubbade skor, löstagbara broddar)
  - When to use/remove ice cleats (indoor vs outdoor)
  - Statistics on fall injuries (2000 serious injuries/year)
- **Chunk examples**: "Leta efter CE-märkta halkskydd", "Undvik att gå långa sträckor på barmark med halkskyddet på"

#### 3. **Trafikverket: Winter Road Maintenance**
- **URL**: https://www.trafikverket.se/resa-och-trafik/underhall/sa-skotervi-vagar/vintervaghallning/
- **License**: Public infrastructure information
- **Content**:
  - Road classification (vägklass 1-5) and priority
  - Salt vs. sand usage by road type
  - Temperature limits for salt effectiveness (-6 to -10°C)
  - Plowing timelines after snowfall
- **Chunk examples**: "Högtrafikerade vägar (vägklass 1–3) saltas normalt", "Salt används vanligen vid temperaturer ner till cirka 6–10 minusgrader"

#### 4. **Seniorval: Winter Walking Tips**
- **URL**: https://seniorval.se/tips-och-guider/sa-undviker-du-att-halka
- **License**: Public advisory content
- **Content**:
  - Walking technique for icy conditions (short steps, bent knees, hands out of pockets)
  - Free broddar programs in some municipalities
  - Practical tips (whole foot on ground, avoid distractions)

### Ingestion Pipeline

```
1. Document Collection
   ├─ Scrape/fetch source URLs (HTML/text)
   ├─ Extract clean text (remove navigation, ads, etc.)
   └─ Preserve metadata (URL, title, section, last-updated)

2. Chunking Strategy
   ├─ Semantic chunking by paragraph/section (~300-500 tokens per chunk)
   ├─ Preserve context: include section heading in chunk metadata
   └─ Overlap: 50-token overlap between consecutive chunks for continuity

3. Embedding Generation
   ├─ Model: gemini-embedding-2 (current, multimodal, 8192 token limit)
   ├─ Dimension: 768 (recommended for storage efficiency)
   ├─ Task type prefix: "RETRIEVAL_DOCUMENT: <text>" for document chunks
   └─ Endpoint: https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent

4. Vector Storage
   ├─ **Vector Store**: PostgreSQL with pgvector extension
   ├─ **Deployment**: Local PostgreSQL in Docker container (docker-compose)
   ├─ **Testing**: Testcontainers for isolated integration tests
   ├─ Metadata fields: source, url, title, section, text, chunk_id, timestamp
   └─ Index name: "winter-safety-kb"
```

**Vector Store Setup**:
- **Database**: PostgreSQL with pgvector extension
- **Local Development**: Docker Compose with `pgvector/pgvector` official image
- **Benefits**: Single database for app data, embeddings, and eval results
- **Testing**: Testcontainers for integration tests (isolated ephemeral containers)

**Reference**: 
- [Google Gemini Embeddings API](https://ai.google.dev/gemini-api/docs/embeddings)
- [Mastra PgVector Integration](https://mastra.ai/integrations/vectors/pg)

### Retrieval at Inference

When agent needs context:
```typescript
// 1. Embed user query or agent's intermediate reasoning
const queryEmbedding = await embedQuery("ice cleats selection criteria");

// 2. Vector similarity search (cosine similarity)
const results = await vectorStore.query({
  indexName: "winter-safety-kb",
  queryVector: queryEmbedding,
  topK: 3,  // Top 3 most relevant chunks
  minScore: 0.7,  // Similarity threshold
});

// 3. Provide to agent as context
// Agent cites sources in its response
```

### Citation Format

Agent responses must cite retrieved sources:
```
"Ice cleats (broddar) are essential. CE-marked ice cleats provide tested grip on ice [1]. 
Remove them indoors to avoid slipping on smooth floors [1]."

[1] NTF Halkskydd Guide: https://ntf.se/konsumentupplysning/gaende/halkskydd/
```

### Licensing & Attribution

- **1177 Vårdguiden**: Public Swedish healthcare information; attribution provided
- **NTF**: Public traffic safety guidance; attribution provided
- **Trafikverket**: Public infrastructure information; attribution provided
- **Seniorval**: Public advisory content; attribution provided

All sources allow redistribution for informational purposes with proper attribution. URLs are cited in agent responses for user verification.

---

## System Architecture

### High-Level Components

```
┌─────────────────┐
│   NestJS API    │
│   Controller    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Agent Service  │◄──────┐
│  (Mastra Agent) │       │
└────────┬────────┘       │
         │                │
         │ uses           │ calls
         ▼                │
┌─────────────────┐       │
│  Agent Tools    │───────┘
│  - Geocoding    │
│  - SMHI Obs     │
│  - SMHI Fcst    │
│  - Trafikverket │
│  - RAG Retrieval│
└─────────┬───────┘
          │
          ├──────────────┐
          ▼              ▼
┌─────────────────┐  ┌─────────────────┐
│  External APIs  │  │  Vector Store   │
│  - SMHI         │  │  (Knowledge Base│
│  - Trafikverket │  │   Embeddings)   │
│  - Nominatim    │  └─────────────────┘
└─────────────────┘
```

### NestJS Module Structure

```
src/
  app.module.ts                 # Root module
  main.ts                       # Bootstrap
  
  agent/
    agent.module.ts             # Agent module (Mastra integration)
    agent.service.ts            # Agent orchestration
    app-mastra.ts               # Shared Mastra factory for assess() and evals
    agent.config.ts             # Agent & model config
    tools/
      geocoding.tool.ts
      weather-history.tool.ts
      weather-forecast.tool.ts
      road-weather.tool.ts
      rag-retrieval.tool.ts     # RAG knowledge base retrieval
    guardrails/
      safety-guardrail.ts       # Deterministic safety checks
  
  rag/
    rag.module.ts               # RAG module
    ingestion.service.ts        # Document ingestion pipeline
    embedding.service.ts        # Gemini embedding generation
    vector-store.service.ts     # Vector DB operations
    sources/
      1177-fallskador.md        # Ingested source documents
      ntf-halkskydd.md
      trafikverket-vinter.md
      seniorval-tips.md
  
  assessment/
    assessment.module.ts
    assessment.controller.ts    # REST endpoints
    assessment.service.ts       # Business logic
    dto/
      assessment-request.dto.ts
      assessment-response.dto.ts
  
  common/
    config/
      app.config.ts             # Env var config
      secrets.config.ts         # API keys management
  
  evals/
    assessment.eval.ts          # Live evaluation flow and CLI
    run-assessment.ts           # Single agent run and captured tool results
    eval.config.ts              # Cities, pacing and score thresholds
    checks/                     # Tool gates and call order
    scorers/                    # Weather evidence, safety and faithfulness
    reporters/                  # Redacted console output
    tests/                      # Offline scoring rules
```

---

## Live evaluations

See [evals.md](./evals.md) for full evaluation strategy. Key points:

- **Inputs**: Stockholm and Kiruna with current Nominatim and SMHI results, not historical labels.
- **Metrics**: Tool order and errors, weather evidence, safety and faithfulness of the guarded assessment.
- **CI**: Live evaluations run on manual dispatch on `main`. PR checks are offline.
- **Limits**: Live weather does not guarantee coverage of specific hazards or guardrail triggers. The success criteria below are goals, not measured results.

---

## Production Guardrail

A lightweight **safety guardrail** runs after agent produces output. It does NOT replace the agent's reasoning; it only catches obviously dangerous misses.

### Guardrail Rules (Deterministic)

1. **Thaw-refreeze detector**:
   - IF temp crossed 0°C in past 24h AND now below -1°C
   - AND agent says `riskLevel: "low"`
   - THEN flag as unsafe, escalate to `riskLevel: "high"`, add warning

2. **Rain-on-frozen detector**:
   - IF precipitation occurred in past 6h AND temp < 0°C
   - AND agent says `riskLevel: "low"`
   - THEN flag as unsafe, escalate to `riskLevel: "moderate"` minimum

3. **Contradiction check**:
   - IF `riskLevel: "low"` BUT `advice.footwear` mentions "ice cleats"
   - THEN flag as inconsistent, force `riskLevel: "moderate"` or higher

**Implementation**: Simple TypeScript functions; no ML. Logs all guardrail activations for eval dataset improvement.

---

## Non-Functional Requirements

### Performance
- **Latency**: P95 < 5 seconds end-to-end (including all external API calls)
- **Caching**: Cache geocoding results (location → lat/lon) for 7 days
- **Rate Limiting**: Respect SMHI/Trafikverket rate limits (see API docs)

### Reliability
- **Graceful Degradation**: If road weather unavailable, proceed with meteorological data only; note in response
- **Timeout Handling**: External API timeout: 8 seconds; fail with helpful error message
- **Retry Logic**: Exponential backoff for transient failures (network errors)

### Security
- **API Keys**: Store in environment variables (NestJS ConfigModule)
- **Input Validation**: Sanitize location names; reject SQL-injection-like patterns
- **Output Sanitization**: Agent output is user-facing; sanitize before returning

### Observability
- **Logging**: Structured JSON logs (Pino or Winston)
- **Tracing**: Mastra observability traces for agent, model, and tool runs
- **Metrics**: Prometheus metrics for eval pass rates, API latency, guardrail activation rate

---

## Out of Scope (Phase 0-1)

- **User accounts / authentication**: No login; stateless API
- **Historical query log**: No database for now; focus on real-time assessment
- **Mobile app**: REST API only; clients can build frontends
- **Multi-day forecast**: Assess current/next 12 hours only
- **Hyperlocal microclimate modeling**: Use nearest weather station; no interpolation
- **Alternative LLM providers**: Google Gemini only for Phase 0-1
- **Multi-language support**: Swedish/English location names accepted; output in English

---

## References

### Data Sources
- **SMHI Open Data Portal**: https://opendata.smhi.se
  - Meteorological Observations API: https://opendata.smhi.se/apidocs/metobs
  - Meteorological Forecast API: https://opendata.smhi.se/apidocs/metfcst
  - License: CC BY 4.0 SE (https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning)
  - Usage guidelines: Use documented APIs only; avoid bulk downloads; cache appropriately

- **Trafikverket Öppna API**: https://data.trafikverket.se
  - Road Weather API: https://data.trafikverket.se/documentation/datacache
  - WeatherMeasurePoint: Latest observations from road weather stations
  - WeatherObservation: Historical observations (7 days back)
  - License: Custom API-specific license (requires registration and acceptance)
  - Registration: https://www.trafikverket.se/e-tjanster/trafikverkets-oppna-api-for-trafikinformation/

### Related Standards
- ISO 8601 for timestamps
- GeoJSON for geographic data (where applicable)
- OpenAPI 3.0 for REST API documentation (future)

---

## Success Criteria

Phase 0-1 is successful when:
1. Agent correctly identifies thaw-refreeze patterns (eval pass rate ≥ 90%)
2. Guardrails catch 100% of obviously dangerous misses in eval set
3. P95 latency < 5 seconds on representative queries
4. System deployed and Sadish can query via REST API from Cursor or CLI
5. Eval suite runs in CI and blocks regressions

---

**Version**: 1.0  
**Last Updated**: 2026-11-19  
**Approved By**: [Awaiting Sadish's review]
