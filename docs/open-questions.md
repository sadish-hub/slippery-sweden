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

## 3. LLM Judge Model Selection

**Context**: The eval strategy uses LLM-as-judge for fuzzy qualities (reasoning clarity, advice appropriateness). We need to decide which model evaluates the agent's output.

### Options

#### A. Use Same Model (Gemini 1.5 Flash)
**Pros**:
- Simpler config (one API key, one model)
- Cheaper evals (Flash is free tier)
- Consistency: judge uses same "worldview" as agent

**Cons**:
- Judge may be biased toward agent's reasoning style
- Less capable judging than a more powerful model
- Risk of judge missing subtle errors

#### B. Use More Capable Model (Gemini 1.5 Pro or Sonnet)
**Pros**:
- Higher quality judgments
- Less likely to miss subtle reasoning flaws
- Better for nuanced criteria (e.g. "advice appropriateness")

**Cons**:
- More expensive (Pro is not free tier; Sonnet requires Anthropic API key)
- Adds complexity (second API key, second model config)

#### C. Mix: Flash for Trajectory, Pro for Fuzzy Qualities
**Pros**:
- Cost-optimize: use Flash for deterministic checks (tool calls), Pro for nuanced grading
- Best of both worlds

**Cons**:
- Most complex setup
- Harder to debug which judge is failing

### Recommendation

**Start with Gemini 1.5 Flash (same model)** for Phase 0-1.

**Rationale**:
1. **Simplicity**: One API key, one model, easier debugging
2. **Cost**: Free tier is sufficient for eval dataset of 50-100 cases
3. **Iterative improvement**: If judge quality is insufficient, we can upgrade to Pro in Phase 2 without changing eval logic (just model name)
4. **Learning**: Understanding agent behavior is more important than perfect judge in Phase 0

**Future**: Consider upgrading to Gemini 1.5 Pro for LLM-judge if:
- Flash judge shows bias (high false positive/negative rate)
- Fuzzy criteria (reasoning clarity) have poor inter-rater reliability
- Budget allows (Sadish's Google Cloud credits)

**Decision Point**: Sadish to confirm or override.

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
- Evals: use mocked API responses (pre-recorded)

**Pros**:
- Fast, deterministic unit tests
- Integration tests catch API contract changes
- Evals are reproducible

**Cons**:
- Need to maintain mock fixtures
- Integration tests require network, may be flaky

#### B. Always Mock
**Pros**: Fastest, no flakiness
**Cons**: Miss API changes, false confidence

#### C. Always Live
**Pros**: High confidence
**Cons**: Slow, flaky, rate limits

### Recommendation

**Option A: Mocks for units, live for integration, mocks for evals.**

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

## 11. Production Deployment (Out of Scope for Phase 0-1, But Plan Ahead)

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

**Decision Point**: No decision needed now. This is a Phase 3+ concern.

---

## Summary of Recommendations

| # | Question | Recommendation | Priority | Phase |
|---|----------|----------------|----------|-------|
| 1 | Agent Framework | **Mastra** | P0 | Phase 0 |
| 2 | Trafikverket API Key | **Defer to Phase 1** | P1 | Phase 1 |
| 3 | LLM Judge Model | **Gemini 1.5 Flash (same model)** | P2 | Phase 0 |
| 4 | Geocoding API | **Nominatim (free, cached)** | P1 | Phase 0 |
| 5 | SMHI Forecast API | **SNOW1gv1 (current)** | P0 | Phase 1 |
| 6 | Guardrail Scope | **Minimal (3 rules)** | P0 | Phase 2 |
| 7 | Structured Output | **Yes (Zod schema)** | P1 | Phase 1 |
| 8 | Testing Strategy | **Mocks for units, live for integration, mocks for evals** | P1 | Phase 0 |
| 9 | Error Handling | **Retry + graceful degradation** | P2 | Phase 1 |
| 10 | Commit Approval | **Show diff + message before each commit** | P2 | Phase 1 |
| 11 | Deployment | **Local dev (Phase 0-1); Fly.io later** | P3 | Phase 3+ |

**Next Steps for Sadish**:
1. Review all recommendations
2. Confirm or override decisions marked P0 (blocking Phase 0)
3. Register for Trafikverket API key (for Phase 1 readiness)
4. Approve Phase 0 plan, then implementation begins

---

**Version**: 1.0  
**Last Updated**: 2026-11-19  
**Awaiting**: Sadish's review and approval
