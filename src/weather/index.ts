/**
 * Weather tools. Nest DI: `WeatherModule` exports Injectable weather tools.
 *
 * Mastra agent registration (AgentService):
 * - `fetchWeatherHistory` — wired
 * - `fetchWeatherForecast` — wired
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

export { WeatherModule } from './weather.module';
