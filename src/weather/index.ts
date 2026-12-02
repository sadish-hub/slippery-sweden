/**
 * Weather tools. Nest DI: WeatherModule exports Injectable
 * WeatherHistoryTool and WeatherForecastTool.
 *
 * AppModule / Mastra agent registration is deferred to the agent-wire WP:
 * register fetchWeatherHistory / fetchWeatherForecast the same way as
 * geocodeLocation (see AgentService).
 */
export { WeatherModule } from './weather.module';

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
