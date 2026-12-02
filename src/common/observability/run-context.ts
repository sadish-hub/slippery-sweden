import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export type RunContext = {
  runId: string;
};

const storage = new AsyncLocalStorage<RunContext>();

export function runWithContext<T>(
  context: RunContext,
  fn: () => T,
): T {
  return storage.run(context, fn);
}

export function getRunId(): string | undefined {
  return storage.getStore()?.runId;
}

export function createRunId(): string {
  return randomUUID();
}
