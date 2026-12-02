/**
 * Weather tools. Nest DI: `WeatherModule` exports Injectable weather tools.
 *
 * Mastra agent registration (AgentService):
 * - `fetchWeatherHistory` — wired
 * - TODO: register `fetchWeatherForecast` beside history (same pattern as
 *   geocodeLocation / fetchWeatherHistory).
 */
export {
  SMHI_ATTRIBUTION,
  SMHI_PARAMETERS,
  WeatherHistoryTool,
  weatherHistoryInputSchema,
  weatherHistoryOutputSchema,
  type WeatherHistoryInput,
  type WeatherHistoryOutput,
  type WeatherObservation,
} from './weather-history.tool';

export {
  SMHI_FORECAST_ATTRIBUTION,
  SMHI_WSYMB2_CONDITIONS,
  WeatherForecastTool,
  weatherForecastInputSchema,
  weatherForecastOutputSchema,
  type WeatherForecastHour,
  type WeatherForecastInput,
  type WeatherForecastOutput,
} from './weather-forecast.tool';

export { WeatherModule } from './weather.module';
