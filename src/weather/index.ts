/**
 * Weather tools. Nest DI: `WeatherModule` exports Injectable weather tools.
 *
 * Mastra agent registration (AgentService):
 * - `fetchWeatherHistory` — wired
 * - `fetchWeatherForecast` — wired
 * - `fetchRoadWeather` — NOT wired yet (Phase 1 optional). On integration,
 *   inject `RoadWeatherTool`, register tool with `roadWeatherInputSchema`,
 *   and call `execute`. Missing TRAFIKVERKET_API_KEY returns status skipped.
 * - TODO(WP-forecast): tighten forecast→assessment prompt/eval coverage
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

export {
  TRAFIKVERKET_ATTRIBUTION,
  RoadWeatherTool,
  roadWeatherInputSchema,
  roadWeatherOutputSchema,
  type RoadWeatherInput,
  type RoadWeatherOutput,
  type RoadWeatherStation,
} from './road-weather.tool';

export { WeatherModule } from './weather.module';
