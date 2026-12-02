/**
 * Weather tools (plain classes). Nest DI wiring belongs to WP-1:
 *
 *   @Injectable()
 *   export class WeatherHistoryToolProvider extends WeatherHistoryTool {}
 *
 *   // In WeatherModule / AppModule providers + exports:
 *   { provide: WeatherHistoryTool, useClass: WeatherHistoryTool }
 *
 * Then register `fetchWeatherHistory` on the Mastra agent the same way as
 * `geocodeLocation` (see AgentService), using weatherHistoryInputSchema.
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
