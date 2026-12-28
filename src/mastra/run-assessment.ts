import type { Agent } from '@mastra/core/agent';
import { runEvals } from '@mastra/core/evals';
import { extractToolResults } from '@mastra/evals/scorers/utils';
import { assessmentOptions, assessmentPrompt } from '../agent/agent.service';
import { createToolGates, passedToolChecks } from './checks/tool.checks';

type AgentResult = Awaited<ReturnType<Agent['generate']>>;

export async function runAssessment(agent: Agent, city: string) {
  const gates = createToolGates();
  // Keep the original structured result: the gates see the message history,
  // but the application finalizes the generated object, without a second call.
  let result: AgentResult | undefined;
  const run = await runEvals({
    target: agent,
    targetOptions: assessmentOptions,
    data: [{ input: assessmentPrompt(city) }],
    gates,
    onItemComplete: ({ targetResult }) => {
      result = targetResult;
    },
  });

  if (!result?.scoringData || result.error || result.tripwire || result.usedFallbackValue) {
    throw new Error('Agent did not complete with usable scoring data');
  }

  const { input, output } = result.scoringData;
  const calls = extractToolResults(output);
  return {
    result,
    input,
    calls,
    gates: run.gateResults,
    toolChecksPassed: passedToolChecks(run, gates.length, calls),
  };
}

export type AssessmentRun = Awaited<ReturnType<typeof runAssessment>>;
