/**
 * Weather tools. Nest DI: `WeatherModule` exports Injectable `WeatherHistoryTool`.
 *
 * Mastra agent registration (AgentService):
 * - `fetchWeatherHistory` — wired
 * - TODO(WP-forecast): when `WeatherForecastTool` exists on integration,
 *   register `fetchWeatherForecast` beside history (same pattern as geocodeLocation).
 *   Hook: import from `./weather-forecast.tool`; add to WeatherModule providers/exports;
 *   inject into AgentService and add tools.fetchWeatherForecast.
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
export { WeatherModule } from './weather.module';
