/**
 * Weather tools. Nest DI: `WeatherModule` exports Injectable `WeatherHistoryTool`.
 * Mastra `fetchWeatherHistory` agent registration is still deferred (mirror
 * `geocodeLocation` in AgentService when wiring).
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
