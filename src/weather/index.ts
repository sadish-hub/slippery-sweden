/**
 * Weather tools (plain classes). Nest DI / AppModule wiring is deferred to WP-4:
 * that work package owns `WeatherModule` + `@Injectable` providers.
 * Register `fetchWeatherHistory` / `fetchWeatherForecast` on the Mastra agent
 * the same way as `geocodeLocation` (see AgentService).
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
