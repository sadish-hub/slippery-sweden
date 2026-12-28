import { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import { Observability } from '@mastra/observability';
import { describe, expect, it } from 'vitest';
import {
  MASTRA_AGENT_KEY,
  createAppMastra,
  resolveMastraStorageUrl,
} from './app-mastra';

function stubAgent() {
  return new Agent({
    id: 'slipperinessAgent',
    name: 'Swedish Winter Slipperiness Predictor',
    instructions: 'Assess winter slipperiness.',
    model: 'google/gemini-3.8-flash',
  });
}

describe('createAppMastra', () => {
  it('registers the slipperiness agent on a Mastra instance with observability', () => {
    const agent = stubAgent();
    const mastra = createAppMastra({
      agent,
      nodeEnv: 'test',
    });

    expect(mastra.getAgent(MASTRA_AGENT_KEY)).toBe(agent);
    expect(mastra.observability).toBeInstanceOf(Observability);
    expect(mastra.getStorage()).toBeDefined();
  });

  it('uses in-memory storage in test so unit tests do not write mastra.db', () => {
    const mastra = createAppMastra({
      agent: stubAgent(),
      nodeEnv: 'test',
    });

    expect(mastra.getStorage()).toBeInstanceOf(InMemoryStore);
  });

  it('uses in-memory storage when inMemory is set', () => {
    const mastra = createAppMastra({
      agent: stubAgent(),
      nodeEnv: 'development',
      inMemory: true,
    });

    expect(mastra.getStorage()).toBeInstanceOf(InMemoryStore);
  });

  it('uses LibSQL file storage outside test', () => {
    const mastra = createAppMastra({
      agent: stubAgent(),
      nodeEnv: 'development',
      storageUrl: 'file::memory:',
    });

    expect(mastra.getStorage()).toBeInstanceOf(LibSQLStore);
  });
});

describe('resolveMastraStorageUrl', () => {
  it('defaults to a local mastra.db file', () => {
    expect(resolveMastraStorageUrl(undefined)).toBe('file:./mastra.db');
  });

  it('keeps an explicit storage URL', () => {
    expect(resolveMastraStorageUrl('file:/tmp/custom-mastra.db')).toBe(
      'file:/tmp/custom-mastra.db',
    );
  });
});
