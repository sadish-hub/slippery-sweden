export type ToolErrorCode =
  | 'GEOCODE_FAILED'
  | 'WEATHER_HISTORY_FAILED'
  | 'WEATHER_FORECAST_FAILED'
  | 'TOOL_FAILED';

export type ToolErrorEnvelope = {
  ok: false;
  uncertainty: true;
  confidenceHint: 'low';
  /** Tools must never fabricate weather / location readings on failure. */
  inventWeatherForbidden: true;
  error: {
    code: ToolErrorCode;
    tool: string;
    message: string;
  };
};

const TOOL_CODES: Record<string, ToolErrorCode> = {
  geocodeLocation: 'GEOCODE_FAILED',
  fetchWeatherHistory: 'WEATHER_HISTORY_FAILED',
  fetchWeatherForecast: 'WEATHER_FORECAST_FAILED',
};

export function toToolErrorEnvelope(
  tool: string,
  error: unknown,
): ToolErrorEnvelope {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'unknown tool error';

  return {
    ok: false,
    uncertainty: true,
    confidenceHint: 'low',
    inventWeatherForbidden: true,
    error: {
      code: TOOL_CODES[tool] ?? 'TOOL_FAILED',
      tool,
      message,
    },
  };
}

export function isToolErrorEnvelope(value: unknown): value is ToolErrorEnvelope {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<ToolErrorEnvelope>;
  return (
    candidate.ok === false &&
    candidate.uncertainty === true &&
    candidate.inventWeatherForbidden === true &&
    typeof candidate.error?.code === 'string' &&
    typeof candidate.error?.tool === 'string' &&
    typeof candidate.error?.message === 'string'
  );
}
