import { weatherHistoryOutputSchema } from '../../common/schemas';
import { isToolErrorEnvelope } from './tool-error-envelope';
import type { UncertaintyFlags } from './flag-uncertainty';

type ToolResultLike = {
  toolName?: string;
  result?: unknown;
};

type PayloadWithToolResults = {
  toolResults?: (ToolResultLike & { payload?: ToolResultLike })[];
  toolCalls?: unknown;
};

/**
 * Derive uncertainty flags from Mastra-style tool result payloads so the
 * response path can force low confidence when tools failed without inventing data.
 */
export function uncertaintyFlagsFromToolResults(
  payload: unknown,
): UncertaintyFlags {
  if (!payload || typeof payload !== 'object') {
    return {};
  }

  const toolResults = (payload as PayloadWithToolResults).toolResults;
  if (!Array.isArray(toolResults) || toolResults.length === 0) {
    return {};
  }

  const flags: UncertaintyFlags = {};
  for (const chunk of toolResults) {
    const entry = chunk?.payload ?? chunk;
    if (entry?.toolName === 'fetchWeatherHistory') {
      const history = weatherHistoryOutputSchema.safeParse(entry.result);
      if (history.success) {
        const { observed24h, precipitationProxy } = history.data;
        if (!observed24h) flags.missingDataFields = ['complete 24-hour weather history'];
        if (precipitationProxy) flags.precipitationProxy = precipitationProxy;
      }
    }
    if (!isToolErrorEnvelope(entry?.result)) {
      continue;
    }
    const tool = entry.result.error.tool || entry.toolName || '';
    if (tool === 'geocodeLocation' || entry.result.error.code === 'GEOCODE_FAILED') {
      flags.geocodeFailed = true;
    }
    if (
      tool === 'fetchWeatherHistory' ||
      tool === 'fetchWeatherForecast' ||
      entry.result.error.code === 'WEATHER_HISTORY_FAILED' ||
      entry.result.error.code === 'WEATHER_FORECAST_FAILED'
    ) {
      flags.weatherFailed = true;
    }
  }
  return flags;
}
