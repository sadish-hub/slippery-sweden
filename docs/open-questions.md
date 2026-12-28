# Open Questions & Decisions

This document tracks all directional decisions that **Sadish** needs to make before or during implementation. Each question includes context, options, and a recommendation based on the research conducted.

---

## 1. Agent Framework Choice

**Context**: The project requires an agent framework with strong eval support. Sadish indicated Mastra as the leading candidate but wants a comparison before committing.

### Options Considered

#### A. Mastra (Recommended ✓)
**Pros**:
- Native TypeScript agent framework with first-class eval support
- `runEvals` function with built-in scorers, gates, and verdicts
- Vitest integration (`expectEvals`) for CI assertions
- Tool trajectory scoring built-in
- LLM-as-judge scorers included (answer relevancy, toxicity, etc.)
- Active development, good documentation
- No hosted backend required for evals (runs locally + CI)

**Cons**:
- Newer framework (less battle-tested than LangChain)
- Smaller community compared to LangChain
- Couples to Mastra's agent abstraction (vendor-specific)

**Reference**: [Mastra Evals Docs](https://mastra.ai/docs/evals/overview)

#### B. Vercel AI SDK + promptfoo
**Pros**:
- Vercel AI SDK is widely used, stable, simple abstraction
- promptfoo has excellent trajectory assertions, trace-based grading
- Good OpenTelemetry integration
- Large community

**Cons**:
- Vercel AI SDK has no native eval story (recommends Vitest snapshots)
- promptfoo is framework-agnostic: need to wire up `AgentRunResult` parsing manually
- More manual integration work than Mastra's batteries-included approach
- Two separate tools to learn (AI SDK + promptfoo)

**Reference**: [Promptfoo Agent Evals](https://www.promptfoo.dev/docs/tracing/)

#### C. Google ADK (Agent Development Kit)
**Pros**:
- Official Google framework for Gemini agents
- Native eval support with `adk eval` CLI
- Tool trajectory scoring, LLM-judge criteria built-in
- Good fit since we're using Gemini

**Cons**:
- Newer, less community adoption
- TypeScript support exists but documentation is thinner than Python version
- Eval config is more verbose (JSON-based vs. code-first)
- Less flexible than Mastra for custom scorers

**Reference**: [ADK TypeScript Quickstart](https://adk.dev/get-started/typescript/)

### Recommendation

**Choose Mastra** for Phase 0-1.

**Rationale**:
1. **Eval-first fit**: Mastra's eval framework is the tightest fit for the project's eval-driven development approach. `runEvals` + Vitest integration = minimal boilerplate.
2. **Learning goal alignment**: Sadish wants to learn agentic AI + evals; Mastra's opinionated structure teaches good patterns (gates, verdicts, scorers).
3. **Low switching cost**: If Mastra becomes a blocker, the agent logic is portable. Tools are plain TypeScript functions; agent prompt is a string. Migration to Vercel AI SDK or ADK would take ~1 day.
4. **Community momentum**: Mastra is gaining traction; better to learn it now than later.

**Decision Point**: Sadish to confirm or override before Phase 0 implementation.

---

## 2. Trafikverket API Key Availability

**Context**: The evaluation strategy includes historical cases with ground truth from Trafikverket road weather data. However, Trafikverket requires API key registration.

### Question
Can Sadish obtain a Trafikverket API key **before Phase 0**? If not, should we defer Trafikverket integration to Phase 1?

### Options

#### A. Get API Key Before Phase 0
**Pros**:
- Can include `fetchRoadWeather` tool in Phase 0
- Start collecting historical data immediately
- More comprehensive eval dataset from day 1

**Cons**:
- Registration may take time (manual approval?)
- Risk of blocking Phase 0 start

#### B. Defer to Phase 1
**Pros**:
- Phase 0 unblocked; focus on geocoding + SMHI tools
- SMHI data (CC BY 4.0, no auth) is sufficient for initial evals
- Can validate end-to-end flow without Trafikverket

**Cons**:
- No road surface ground truth in Phase 0 eval dataset
- Historical case collection starts later

### Recommendation

**Defer Trafikverket to Phase 1** unless API key is trivially obtainable.

**Rationale**:
- Phase 0 goal is to validate the architecture, not build the full eval dataset
- SMHI meteorological data is sufficient for initial hand-labeled scenarios
- Trafikverket integration is additive (new tool + expanded eval cases); won't require refactoring

**Action**: Sadish to register for Trafikverket API key during Phase 0 implementation, so it's ready for Phase 1. Registration link: https://www.trafikverket.se/e-tjanster/trafikverkets-oppna-api-for-trafikinformation/

---

## 3. LLM Model Selection (Agent and Judge)

**Context**: The eval strategy uses LLM-as-judge for fuzzy qualities (reasoning clarity, advice appropriateness). We need to decide which model runs the agent and which evaluates its output.

**Important Note**: The original recommendation of "Gemini 1.5 Flash" is **outdated**. As of November 2026, the current Gemini model lineup has evolved significantly:

**Current Gemini Models (Nov 2026)**:
- **Gemini 3.8 Flash** (`gemini-3.8-flash`): Current stable Flash model, GA since Sept 2026. Most intelligent Flash model for long-horizon software, agents, and enterprise workflows.
- **Gemini 3.6 Flash** (`gemini-3.6-flash`): Previous generation, still stable.
- **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`): Low-latency, cost-effective for high-volume tasks.
- **Gemini 4 Hydrogen** (`gemini-4-hydrogen`): GA general-purpose model for everyday coding, web apps, tool-using agents. Recommended upgrade from Gemini 3.8 Flash.
- **Gemini 4 Carbon** and **Gemini 4 Neon**: More advanced Gemini 4 models for complex tasks.
- **Gemini 3.1 Pro Preview** (`gemini-3.1-pro-preview`): Preview model optimized for precise agentic/tool workflows.

**Deprecated Models**:
- Gemini 2.5 Flash/Pro: Deprecated; auto-routes to Gemini 3.x as of Dec 1, 2026.
- Gemini 1.5 Flash/Pro: No longer current.

**Reference**: [Google Gemini API Models (Nov 2026)](https://aistudio.google.com/docs/models) and [Firebase AI Logic Model Support](https://firebase.google.com/docs/ai-logic/models)

### Options

#### A. Gemini 3.8 Flash for Both Agent and Judge
**Pros**:
- Simpler config (one API key, one model)
- Current stable Flash model (GA)
- Free tier available
- Good balance of capability and cost

**Cons**:
- Judge may be biased toward agent's reasoning style
- Less capable than Gemini 4 models

#### B. Gemini 4 Hydrogen for Agent, Same for Judge
**Pros**:
- Recommended by Google for tool-using agents
- More capable than Flash models
- Still general-purpose, not overkill
- Unified 1M-token context window

**Cons**:
- More expensive than Flash
- May be overkill for Phase 0 learning
- Adds cost to evals

#### C. Gemini 3.8 Flash for Agent, Gemini 4 Hydrogen for Judge
**Pros**:
- Cost-optimize: cheaper agent, more capable judge
- Judge less biased toward agent's style
- Best for catching subtle errors

**Cons**:
- More complex setup (two model configs)
- Harder to debug

#### D. Gemini 3.1 Pro Preview for Agent (Agentic Focus)
**Pros**:
- Optimized for "precise agentic/tool workflows"
- May handle tool calling better

**Cons**:
- Preview status (less stable than GA)
- Recommended to migrate to Gemini 4 Hydrogen eventually

### Recommendation

**Phase 0-1: Gemini 3.8 Flash for both agent and judge.**

**Phase 2+: Consider upgrading to Gemini 4 Hydrogen for the agent** (same model for judge, or keep Flash judge for cost).

**Rationale**:
1. **Current and stable**: Gemini 3.8 Flash is GA and the latest Flash model
2. **Simplicity**: One API key, one model, easier debugging
3. **Cost**: Free tier sufficient for eval dataset of 50-100 cases
4. **Iterative improvement**: Easy to upgrade to Gemini 4 Hydrogen later without changing logic (just model name)
5. **Learning**: Understanding agent behavior is more important than maximum capability in Phase 0

**Action Required**: Sadish to verify current model availability and pricing in his Google Cloud account before Phase 0, and choose:
- **Gemini 3.8 Flash** (recommended for Phase 0)
- **Gemini 4 Hydrogen** (if budget allows and immediate production quality desired)

**Decision Point**: Sadish to confirm model choice and verify access before implementation.

---

## 4. Geocoding API: Nominatim vs. Google

**Context**: The `geocodeLocation` tool needs a geocoding service. Two options: free OSM Nominatim or paid Google Geocoding.

### Options

#### A. Nominatim (OpenStreetMap, Free)
**Pros**:
- Free, no API key required
- Good coverage in Sweden
- Open data ethos (fits project learning goals)

**Cons**:
- Rate limit: 1 request/second (strict)
- Less accurate for ambiguous queries ("Berlin" → which Berlin?)
- No official SLA or support

**Usage Policy**: https://operations.osmfoundation.org/policies/nominatim/

#### B. Google Geocoding API
**Pros**:
- More accurate, especially for ambiguous locations
- Higher rate limits
- Better canonical names (formatted addresses)

**Cons**:
- Requires API key and billing account
- Costs money (though small: $5 per 1000 requests)
- Overkill for a learning project

### Recommendation

**Use Nominatim for Phase 0-1** with caching.

**Rationale**:
- Free tier is sufficient for development and eval dataset (<100 queries)
- 1 req/sec limit is manageable with caching (location → coordinates cached for 7 days)
- If production deployment requires Google-level accuracy, easy to swap (same tool interface)

**Caching Strategy**:
```typescript
// Cache geocoding results in-memory or Redis
const cache = new Map<string, GeocodingResult>();
if (cache.has(locationName)) return cache.get(locationName);
// ... fetch from Nominatim, then cache.set(locationName, result)
```

**Decision Point**: Sadish to confirm. If he prefers Google Geocoding from the start, it's a simple config change.

---

## 5. SMHI Forecast API Version

**Context**: SMHI is deprecating the old forecast API (PMP3gv2) on March 31, 2026, in favor of SNOW1gv1. We're building this in November 2026, so the old API is already sunset.

### Options

#### A. Use Legacy PMP3gv2 (Deprecated)
**Pros**: None (it's already past deprecation date)

**Cons**: API may be offline or unreliable

#### B. Use New SNOW1gv1
**Pros**: 
- Current, supported API
- Future-proof

**Cons**: 
- Newer, possibly less documented (but still official)

### Recommendation

**Use SNOW1gv1** exclusively. Do not implement PMP3gv2.

**Rationale**: The legacy API was deprecated in March 2026; we're in November 2026, so it's risky to rely on. SNOW1gv1 is the current standard.

**Reference**: [SMHI Forecast API Update](https://www.smhi.se/data/om-smhis-data/uppdateringar-oppna-data/uppdateringar-i-smhis-oppna-data/2025-09-12-nya-apier-for-meteorologiska-prognoser-och-analyser)

**Decision Point**: No decision needed; this is a factual constraint.

---

## 6. Guardrail Scope

**Context**: The spec includes a lightweight deterministic guardrail. The question is: how aggressive should it be?

### Options

#### A. Minimal Guardrails (Recommended)
**Rules**:
1. Thaw-refreeze detector
2. Rain-on-frozen detector
3. Output contradiction check (risk vs. advice mismatch)

**Philosophy**: Catch only **obviously dangerous** misses (e.g. agent says "not slippery" during classic thaw-refreeze). Let the agent handle nuanced cases.

**Pros**:
- Respects agent's reasoning
- Low false positive rate
- Easy to validate in evals

**Cons**:
- Won't catch subtle errors

#### B. Comprehensive Guardrails
**Rules**: Add 10+ hard-coded rules for every edge case (e.g. "if precipitation > 5mm and temp < -2°C, escalate risk").

**Pros**: Higher safety net

**Cons**:
- Defeats the purpose of agent reasoning
- Becomes a rule-based system (not agentic AI)
- High maintenance burden

### Recommendation

**Minimal guardrails (Option A)**.

**Rationale**: The project's thesis is that the **agent does the reasoning**, not hard-coded rules. Guardrails are a safety backstop, not the primary logic. If we need more rules, it means the agent or evals are insufficient—fix those first.

**Validation**: Eval dataset should include cases where guardrails should fire (recall = 100%) and cases where they shouldn't (precision > 90%).

**Decision Point**: Sadish to confirm philosophy.

---

## 7. Structured Output vs. Natural Language

**Context**: Agent can return either structured JSON (using Gemini's function calling / structured output) or natural language that we parse.

### Options

#### A. Structured Output (Recommended)
**Approach**: Define Zod schema for `AssessmentResponse`, use Gemini's structured output mode.

**Pros**:
- Deterministic parsing
- Type-safe
- No need to parse LLM text (error-prone)

**Cons**:
- Slightly more complex setup
- Agent's reasoning may be constrained by schema

**Example**:
```typescript
const assessmentSchema = z.object({
  riskLevel: z.enum(['high', 'moderate', 'low']),
  primaryCondition: z.enum(['icy', 'slushy', 'snowy', 'dry', 'wet']),
  reasoning: z.string(),
  footwearAdvice: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
});
```

#### B. Natural Language Parsing
**Approach**: Agent returns free-form text, we extract JSON with regex or another LLM call.

**Pros**: Agent has maximum flexibility

**Cons**:
- Parsing can fail
- Requires fallback logic
- Harder to validate in evals

### Recommendation

**Use structured output** (Gemini's JSON mode or function calling).

**Rationale**:
- Eval verification is much simpler with structured data
- Production API needs JSON anyway
- Agent's reasoning can still be rich (in the `reasoning` field)

**Implementation**: Mastra should support structured output; if not, use Gemini SDK directly with schema validation.

**Decision Point**: Sadish to confirm. This is a Phase 1 decision; Phase 0 can use natural language.

---

## 8. Testing: Mocked vs. Live API Calls

**Context**: Should unit/integration tests hit real APIs (Nominatim, SMHI) or use mocks?

### Options

#### A. Mocks for Unit Tests, Live for Integration Tests
**Approach**:
- Unit tests: mock all external API calls
- Integration tests: tag with `@slow`, hit real APIs
- Evals: run the real agent, tools and judges on demand

**Pros**:
- Fast, deterministic unit tests
- Integration tests catch API contract changes
- Evals expose failures in live agent behavior and integrations

**Cons**:
- Need to maintain mock fixtures
- Live runs depend on external services, incur model costs and vary with weather

#### B. Always Mock
**Pros**: Fastest, no flakiness
**Cons**: Miss API changes, false confidence

#### C. Always Live
**Pros**: High confidence
**Cons**: Slow, flaky, rate limits

### Recommendation

**Mocks for unit tests, live integrations and [live Mastra evals](./evals.md).**

**Implementation**:
```typescript
// Tool has an injectable API client
export class GeocodingTool {
  constructor(private apiClient: IGeocodingClient = new NominatimClient()) {}
  // ...
}

// Unit test uses mock
const mockClient = { geocode: vi.fn().mockResolvedValue({ lat: 59.3, lon: 18.1 }) };
const tool = new GeocodingTool(mockClient);

// Integration test uses real client
const tool = new GeocodingTool(); // default real client
```

**Decision Point**: Standard practice, no decision needed unless Sadish prefers all-live.

---

## 9. Error Handling Strategy

**Context**: External APIs can fail (network errors, rate limits, malformed responses). How should the system handle these?

### Options

#### A. Fail Fast
**Approach**: If API call fails, return error to user immediately.

**Pros**: Simple, transparent
**Cons**: Bad UX; single API failure = total failure

#### B. Graceful Degradation
**Approach**: 
- If geocoding fails → ask user for coordinates
- If SMHI fails → return limited assessment ("data unavailable")
- If Trafikverket unavailable → proceed without road surface data

**Pros**: Better UX; partial results better than none
**Cons**: More complex logic

#### C. Retry with Exponential Backoff
**Approach**: Retry transient failures (5xx, network timeout) up to 3 times before failing.

**Pros**: Handles flakiness
**Cons**: Adds latency

### Recommendation

**Combination: Retry (C) + Graceful Degradation (B)** for Phase 1+.

**Phase 0**: Fail fast (A) for simplicity; add retries in Phase 1.

**Rationale**:
- Retries are essential for production (SMHI/Trafikverket can be flaky)
- Graceful degradation improves UX without compromising safety (e.g. if road weather unavailable, still assess from meteorological data)

**Decision Point**: Sadish to confirm priority. This is a Phase 1+ concern; Phase 0 can fail fast.

---

## 10. Commit Message Approval Workflow

**Context**: Sadish requires commit messages to be shown and approved before committing in future phases.

### Question
How should the approval workflow work during Phase 1+ implementation?

### Options

#### A. Show Diffs + Proposed Message Before Each Commit
**Approach**: Agent shows:
1. `git diff --staged`
2. Proposed commit message
3. Waits for Sadish's approval: "approve", "edit message", or "abort"

**Pros**: Maximum control, follows TDD/review workflow
**Cons**: Can slow down flow if many small commits

#### B. Batch Approval: Show All Commits at End of Phase
**Approach**: Agent implements full phase, then shows all proposed commits at once for review.

**Pros**: Faster implementation
**Cons**: Harder to review; all-or-nothing

#### C. Hybrid: Auto-Commit Trivial, Approve Non-Trivial
**Approach**: 
- Trivial changes (typos, formatting, config): auto-commit with standard message
- Non-trivial (feature, refactor, bugfix): show for approval

**Pros**: Balances speed and control
**Cons**: Requires defining "trivial" (subjective)

### Recommendation

**Option A for Phase 1+**: Show diff + message before each commit.

**Rationale**: Sadish is learning; seeing commit-by-commit progression is educational. Aligns with TDD workflow (test → impl → commit).

**Implementation**: In planning docs, note commit boundaries (e.g. "Commit 1: Add geocoding tool", "Commit 2: Add tests for geocoding tool").

**Decision Point**: Sadish to confirm workflow before Phase 1 starts. For this **docs-only run (Phase 0 planning)**, commits will be made as work progresses; Sadish will review commit messages in git history.

---

## 11. Humour Intensity and Swedish Saying Frequency

**Context**: The spec now includes light humour and Swedish proverbs/sayings in agent responses. Need to decide on intensity, frequency, and translation approach.

### Question
How much humour and how many Swedish sayings should appear in responses? Should they be user-configurable?

### Options

#### A. Fixed Tone: Light Humour + Occasional Swedish Saying
**Approach**:
- Every response includes **one light quip or joke** (as specified)
- Swedish saying appears **occasionally** (~20-30% of responses) when contextually appropriate
- English translation/gloss always provided for Swedish phrases

**Pros**:
- Consistent persona across all users
- Easier to evaluate (deterministic expectations)
- Simple implementation (no config needed)

**Cons**:
- No user choice if they prefer serious/formal tone
- May not fit all contexts (e.g. API used by another app)

#### B. User-Configurable Tone (Three Levels)
**Approach**:
- **Off**: No humour, no Swedish sayings; purely factual assessment
- **Light** (default): One quip per response; Swedish sayings occasional (~20-30%)
- **Playful**: More frequent humour (up to 2 quips); Swedish sayings more common (~40-50%)

**Config**: Optional query parameter `?tone=off|light|playful` or user setting (if auth added later)

**Pros**:
- User choice; fits different use cases
- Professional users can get formal output
- Culture enthusiasts can get more Swedish flavor

**Cons**:
- More complex implementation (three prompt variations)
- Evaluation needs to cover all three modes
- Risk of inconsistent quality across modes

#### C. Swedish Saying Frequency: Contextual Only
**Approach**:
- Humour always present (one quip)
- Swedish sayings appear **only when highly contextual** (e.g. "Det som göms i snö kommer fram vid tö" for thaw conditions)
- Never forced; some responses may have no Swedish saying

**Pros**:
- Feels more natural; not gimmicky
- Agent has flexibility to judge fit

**Cons**:
- Less predictable; harder to evaluate frequency

#### D. Translation Approach: Always vs. Context-Dependent
**Sub-question**: When Swedish saying is used, should English translation always be provided?

- **Always translate**: More accessible, but verbose
- **Translate well-known sayings optionally**: "Det finns inget dåligt väder..." is well-known enough to skip translation
- **Translate obscure sayings always**: Rare proverbs get glossed

### Recommendation

**Option A + C + Translation approach: Context-dependent**

**Specific Recommendations**:
1. **Humour**: Always include one light quip/joke per response (as specified in spec)
2. **Swedish sayings**: Appear only when highly contextual (~20-30% of responses); never forced
3. **Translation**: 
   - Always provide English gloss for sayings that are not extremely well-known
   - "Det finns inget dåligt väder, bara dåliga kläder" → translation optional (very well-known)
   - "Det som göms i snö kommer fram vid tö" → translation recommended (less common internationally)
4. **No user configuration in Phase 0-1**: Keep it simple; add config in Phase 2+ if users request it

**Rationale**:
- **Predictable**: One quip always; Swedish saying when contextual = consistent eval criteria
- **Natural**: Doesn't force Swedish phrases where they don't fit
- **Accessible**: Translations provided for clarity, not assumed knowledge
- **Testable**: Clear eval criteria (humour present, Swedish saying authentic if used, translation accurate)

**Future Enhancement (Phase 2+)**: If API usage shows demand, add `?tone=off|light|playful` query parameter. For now, keep one tone.

**Decision Point**: Sadish to confirm:
- Is the recommended frequency appropriate? (one quip always, Swedish saying ~20-30%)
- Should translation always be provided, or context-dependent?
- Is user-configurability needed in Phase 0-1, or defer to Phase 2+?

---

## 12. Production Deployment (Out of Scope for Phase 0-1, But Plan Ahead)

**Context**: Eventually, this may be deployed for real use. Where should it run?

### Options

#### A. Local Development Only
**Approach**: Run with `npm run start:dev`, query via `curl` or Postman.
**Scope**: Phase 0-1 only

#### B. Vercel Deployment
**Approach**: Deploy NestJS to Vercel (or Vercel + serverless functions).
**Pros**: Free tier, easy deploys, good for demos
**Cons**: NestJS on Vercel can be tricky (better for Next.js)

#### C. Cloud Run / Railway / Fly.io
**Approach**: Containerize NestJS, deploy to managed container service.
**Pros**: Standard Node.js deployment, flexible
**Cons**: Costs money (small, but non-zero)

#### D. Local Raspberry Pi / Home Server
**Approach**: Run on Sadish's local hardware.
**Pros**: No cloud costs, full control
**Cons**: Maintenance burden, uptime not guaranteed

### Recommendation

**Phase 0-1: Local development only (A).**

**Phase 2+**: If deployment needed, **Fly.io or Railway (C)** is the best fit for NestJS. Both have free tiers, simple Dockerfile deploys, and good support for background jobs (if evals run in CI).

**Decision Point**: No decision needed now. This is a Phase 4+ concern.

---

## 13. Vector Store Choice for RAG Knowledge Base ✓ DECIDED

**Context**: The RAG knowledge base needs a vector database to store and retrieve embeddings. Mastra supports multiple options.

### Decision: PostgreSQL with pgvector (Local Docker)

**Sadish's Choice**: Use PostgreSQL with pgvector extension, running locally in a Docker container.

**Implementation Details**:
- **Container**: `pgvector/pgvector` official Docker image
- **Orchestration**: Docker Compose configuration
- **Database Usage**: Single PostgreSQL database for:
  - Application data (users, settings, etc.)
  - Vector embeddings (knowledge base chunks)
  - Eval results (test runs, metrics, historical data)
- **Testing**: Testcontainers for integration tests (ephemeral isolated containers)

**Setup**:
```bash
npm install @mastra/pg
```

**Docker Compose** (to be created in Phase 3):
```yaml
services:
  postgres:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_DB: slippery_sweden
      POSTGRES_USER: app_user
      POSTGRES_PASSWORD: dev_password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

**Testcontainers Setup** (for integration tests):
```typescript
import { PostgreSqlContainer } from '@testcontainers/postgresql';

const container = await new PostgreSqlContainer('pgvector/pgvector:pg17')
  .withDatabase('test_db')
  .start();
```

**Rationale**:
1. **Unified data model**: One database for all persistent data
2. **Local development**: Docker Compose runs locally, no external dependencies
3. **Production-ready**: Same stack for dev and prod
4. **Testing**: Testcontainers provide clean isolated test environments
5. **Learning**: Practice with production-grade vector DB from the start

**Reference**: [Mastra PgVector Docs](https://mastra.ai/integrations/vectors/pg)

**Status**: ✓ Decided by Sadish (2026-11-22)

---

## 14. RAG Chunking Strategy

**Context**: Source documents (1177, NTF, Trafikverket, Seniorval) must be split into chunks for embedding. Strategy affects retrieval quality.

### Question
How should documents be chunked for optimal retrieval?

### Options

#### A. Fixed-Size Chunking (Simple)
**Approach**: Split by character/token count (e.g. 500 tokens per chunk).

**Pros**: Simple to implement, predictable chunk sizes
**Cons**: Can split mid-sentence or mid-thought; loses semantic coherence

#### B. Semantic Chunking by Paragraph/Section
**Approach**: Split at natural boundaries (paragraphs, section headings).

**Pros**:
- Preserves semantic units
- Chunks represent complete thoughts
- Section headings provide context

**Cons**: Variable chunk sizes (some very short, some long)

#### C. Sliding Window with Overlap
**Approach**: Fixed-size chunks with overlap (e.g. 500 tokens, 50-token overlap).

**Pros**:
- Ensures context continuity across chunks
- Retrieves chunks with partial matches

**Cons**: Duplicate information in overlaps

### Recommendation

**Semantic chunking (B) with metadata + light overlap**:
- **Primary split**: By paragraph or section
- **Target size**: 300-500 tokens per chunk
- **Overlap**: 50 tokens between consecutive chunks (sliding window on long sections)
- **Metadata**: Include section heading, source, URL, timestamp

**Example**:
```json
{
  "chunk_id": "ntf-halkskydd-01",
  "text": "Leta efter CE-märkta halkskydd, då vet du att det genomförts mätningar på friktion...",
  "metadata": {
    "source": "ntf-halkskydd",
    "section": "Vad kan du som gångtrafikant göra",
    "url": "https://ntf.se/konsumentupplysning/gaende/halkskydd/",
    "timestamp": "2026-11-22"
  }
}
```

**Rationale**: Semantic chunking preserves meaning; overlap prevents edge-case misses; metadata enables filtering and citation.

**Decision Point**: Sadish to confirm chunking strategy.

---

## 15. RAG Source Document Selection

**Context**: The spec lists 4 initial sources (1177, NTF, Trafikverket, Seniorval). Should we include more?

### Question
Which additional sources (if any) should be ingested into the knowledge base?

### Options

#### A. Start with Specified 4 Sources Only
**Approach**: 1177 fallskador, NTF halkskydd, Trafikverket vinter, Seniorval tips.

**Pros**:
- Manageable scope for Phase 3
- High-quality, authoritative sources
- All verified as publicly accessible with proper licensing

**Cons**: Limited coverage (no commercial footwear reviews, no municipality-specific guidance)

#### B. Add Municipality Winter Maintenance Pages
**Approach**: Scrape Stockholm, Gothenburg, Malmö city pages on sanding/gritting schedules.

**Pros**: Hyperlocal context (e.g. "Nacka prioritizes main roads first")
**Cons**: Many municipalities; maintenance schedules change frequently; attribution complex

#### C. Add Footwear Retailer Guidance (e.g. Icebug, Stadium)
**Approach**: Include commercial ice cleat product guides.

**Pros**: Detailed product comparisons, usage tips
**Cons**: Commercial bias; licensing unclear; may appear as endorsements

#### D. Add Medical Research (Fall Prevention Studies)
**Approach**: Ingest academic papers on ice cleat effectiveness, fall biomechanics.

**Pros**: Evidence-based, authoritative
**Cons**: Dense technical language; may not translate well to user advice; licensing varies

### Recommendation

**Start with 4 specified sources** (Option A) for Phase 3.

**Phase 4 expansion**: Add Stockholm city winter maintenance page + 1177 balance training guide (both public, relevant).

**Avoid** commercial content (C) and academic papers (D) for now—risk of bias/complexity.

**Rationale**: The 4 specified sources provide comprehensive coverage of safety, footwear, and road conditions. Quality > quantity for RAG. Can always add more sources later based on retrieval gaps identified in evals.

**Decision Point**: Sadish to confirm initial source list. If he wants hyperlocal context, add Stockholm city page in Phase 3.

---

## Summary of Recommendations

| # | Question | Recommendation | Priority | Phase |
|---|----------|----------------|----------|-------|
| 1 | Agent Framework | **Mastra** | P0 | Phase 0 |
| 2 | Trafikverket API Key | **Defer to Phase 1** | P1 | Phase 1 |
| 3 | LLM Model (Agent & Judge) | **Gemini 3.8 Flash** (current GA; verify before Phase 0) | P0 | Phase 0 |
| 4 | Geocoding API | **Nominatim (free, cached)** | P1 | Phase 0 |
| 5 | SMHI Forecast API | **SNOW1gv1 (current)** | P0 | Phase 1 |
| 5b | SMHI metobs station selection (history) | **v1: nearest active station by air-temp catalogue (param 1); same station for precip/wind; optional series may be sparse** — see `WeatherHistoryTool` comment; revisit per-parameter nearest if coverage gaps hurt evals | P1 | Phase 1 |
| 6 | Guardrail Scope | **Minimal (3 rules)** | P0 | Phase 2 |
| 7 | Structured Output | **Yes (Zod schema)** | P1 | Phase 1 |
| 8 | Testing Strategy | **Mocks for units, live for integration and evals** | P1 | Phase 0 |
| 9 | Error Handling | **Retry + graceful degradation** | P2 | Phase 1 |
| 10 | Commit Approval | **Show diff + message before each commit** | P2 | Phase 1 |
| 11 | Humour & Swedish Sayings | **One quip always; Swedish ~20-30% contextual; translation context-dependent** | P1 | Phase 2 |
| 12 | Deployment | **Local dev (Phase 0-2); Fly.io later** | P3 | Phase 4+ |
| 13 | Vector Store | **✓ pgvector (local Docker) - DECIDED** | P1 | Phase 3 |
| 14 | RAG Chunking | **Semantic by paragraph/section, 300-500 tokens, 50-token overlap** | P1 | Phase 3 |
| 15 | RAG Source Documents | **Start with 4 specified (1177, NTF, Trafikverket, Seniorval)** | P1 | Phase 3 |

**Next Steps for Sadish**:
1. Review all recommendations
2. Confirm or override decisions marked P0 (blocking Phase 0)
3. Register for Trafikverket API key (for Phase 1 readiness)
4. Confirm RAG decisions (vector store, chunking, sources) for Phase 3
5. Approve Phase 0 plan, then implementation begins

---

**Version**: 1.1  
**Last Updated**: 2026-11-22  
**Awaiting**: Sadish's review and approval
