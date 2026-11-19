# Swedish Winter Slipperiness Predictor

A learning project exploring agentic AI with evaluations in a real-world context: predicting winter road and sidewalk conditions in Sweden.

## Purpose

This project serves as a hands-on learning environment for **Sadish** to explore:

- **Agentic AI patterns**: Building agents that reason over external data sources and make contextual judgments
- **Evaluation-driven development**: Creating comprehensive eval sets that combine hand-labeled scenarios, real-world ground truth, and LLM-as-judge metrics
- **Production guardrails**: Implementing safety checks that catch dangerous misses without replacing agent reasoning

## The Problem

Winter weather in Sweden creates unpredictable walking conditions. Snow that falls and refreezes becomes icy; thaw-then-freeze cycles create black ice; fresh snow stays soft at steady cold. Standard weather apps show temperature and precipitation but don't translate this into actionable advice: "Should I wear ice cleats today?" or "Will my white sneakers survive the walk to the station?"

This app takes an area name (e.g. "Nacka, Stockholm"), fetches relevant weather data, and uses an AI agent to reason about slipperiness risk and appropriate footwear.

## Approach

- **NestJS backend** (TypeScript)
- **Google Gemini model** for agent reasoning
- **Evaluation-first development**: eval set drives quality, not hard-coded rules
- **Data sources**: SMHI (Swedish meteorology) and Trafikverket (road weather stations)
- **Lightweight guardrails**: deterministic checks catch only the most obvious dangerous misses

## Current Status

**Planning phase**: This repository contains specifications and planning documents only. Implementation begins after Sadish reviews and approves the approach.

## Repository Structure

```
docs/
  spec.md                    # Product specification
  evals.md                   # Evaluation strategy
  plans/
    phase-0-plan.md          # Phase 0: scaffolding and first tool
  open-questions.md          # Decisions awaiting Sadish's input
```

## Next Steps

1. Review specifications and open questions
2. Choose agent framework (recommendation: Mastra)
3. Execute Phase 0: project scaffold, first data-source tool, test setup
4. Build eval dataset iteratively
5. Develop agent with eval-driven refinement

---

**License**: Personal learning project  
**Author**: Sadish Kumar Neelamegam
