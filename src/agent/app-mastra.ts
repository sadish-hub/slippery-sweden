import { Mastra } from '@mastra/core';
import type { Agent } from '@mastra/core/agent';
import { InMemoryStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import {
  MastraStorageExporter,
  Observability,
  SensitiveDataFilter,
} from '@mastra/observability';

type MastraConfig = NonNullable<ConstructorParameters<typeof Mastra>[0]>;

/** Registration key used by evals and the Nest production path. */
export const MASTRA_AGENT_KEY = 'slipperiness';

export const DEFAULT_MASTRA_STORAGE_URL = 'file:./mastra.db';
export const MASTRA_SERVICE_NAME = 'slippery-sweden';

export type CreateAppMastraOptions<
  TScorers extends MastraConfig['scorers'] = MastraConfig['scorers'],
> = {
  agent: Agent;
  nodeEnv?: string;
  storageUrl?: string;
  /** Keep traces in process memory (unit tests / live evals). */
  inMemory?: boolean;
  scorers?: TScorers;
  logger?: false;
};

export function resolveMastraStorageUrl(url?: string): string {
  const trimmed = url?.trim();
  return trimmed ? trimmed : DEFAULT_MASTRA_STORAGE_URL;
}

/**
 * Shared Mastra instance for Nest assess() and live evals.
 * Local traces persist through MastraStorageExporter; Langfuse is not configured.
 */
export function createAppMastra<
  TScorers extends MastraConfig['scorers'] = MastraConfig['scorers'],
>(options: CreateAppMastraOptions<TScorers>) {
  const storage =
    options.inMemory || options.nodeEnv === 'test'
      ? new InMemoryStore({ id: 'mastra-storage' })
      : new LibSQLStore({
          id: 'mastra-storage',
          url: resolveMastraStorageUrl(options.storageUrl),
        });

  return new Mastra({
    agents: { [MASTRA_AGENT_KEY]: options.agent },
    storage,
    observability: new Observability({
      configs: {
        default: {
          serviceName: MASTRA_SERVICE_NAME,
          exporters: [new MastraStorageExporter()],
          spanOutputProcessors: [new SensitiveDataFilter()],
        },
      },
    }),
    ...(options.scorers ? { scorers: options.scorers } : {}),
    ...(options.logger === false ? { logger: false } : {}),
  });
}
