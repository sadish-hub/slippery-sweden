import { checks } from '@mastra/evals/checks';
import type { ToolResultInfo } from '@mastra/evals/scorers/utils';

const requiredTools = ['geocodeLocation', 'fetchWeatherHistory', 'fetchWeatherForecast'];

export function createToolGates() {
  return [checks.toolOrder(requiredTools), checks.noToolErrors()];
}

type GateRun = {
  verdict?: string;
  gateResults?: { passed: boolean }[];
  summary: { notScorable?: Record<string, number> };
};

export function passedToolChecks(
  run: GateRun,
  expectedGateCount: number,
  calls: Pick<ToolResultInfo, 'result'>[],
): boolean {
  // A tool can return an error envelope without throwing a Mastra tool error.
  return (
    run.verdict === 'passed' &&
    run.gateResults?.length === expectedGateCount &&
    !Object.keys(run.summary.notScorable ?? {}).length &&
    !calls.some((call) => call.result?.ok === false)
  );
}

// Quick Checks allow a subsequence. The weather scorer needs one result per
// required tool, with geocoding first. Optional tools may appear in between.
export function orderedWeatherCalls<T extends { toolName: string }>(calls: T[]) {
  if (calls[0]?.toolName !== requiredTools[0]) return;
  const required = calls.filter((call) => requiredTools.includes(call.toolName));
  if (required.length !== requiredTools.length) return;
  if (required.some((call, i) => call.toolName !== requiredTools[i])) return;
  return required;
}
