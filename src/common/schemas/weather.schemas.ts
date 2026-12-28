import { z } from 'zod';

const latitudeSchema = z.number().min(-90).max(90);
const longitudeSchema = z.number().min(-180).max(180);

export const weatherHistoryInputSchema = z.object({
  lat: latitudeSchema,
  lon: longitudeSchema,
  hoursBack: z.number().int().positive().max(168),
});

export const weatherObservationSchema = z.object({
  time: z.string().min(1),
  airTemp: z.number().optional(),
  precipitation: z.number().optional(),
  windSpeed: z.number().optional(),
});

export const weatherHistoryOutputSchema = z.object({
  observations: z.array(weatherObservationSchema).min(1),
  stationId: z.string().min(1).optional(),
  observed24h: z.object({
    observationTime: z.string().min(1),
    currentTemp: z.number(),
    tempRange24h: z.object({ min: z.number(), max: z.number() }),
    precipitation24h: z.number(),
  }).optional(),
  precipitationProxy: z.object({
    stationId: z.string().min(1),
    name: z.string().optional(),
    distanceKm: z.number().nonnegative(),
  }).optional(),
  attribution: z.string().min(1),
});

export const weatherForecastInputSchema = z.object({
  lat: latitudeSchema,
  lon: longitudeSchema,
});

export const weatherForecastHourSchema = z.object({
  time: z.string().min(1),
  airTemp: z.number().optional(),
  precipitation: z.number().optional(),
  windSpeed: z.number().optional(),
  condition: z.string().min(1).optional(),
});

export const weatherForecastOutputSchema = z.object({
  hours: z.array(weatherForecastHourSchema).min(1),
  attribution: z.string().min(1),
});

export const roadWeatherInputSchema = z.object({
  lat: latitudeSchema,
  lon: longitudeSchema,
  radiusKm: z.number().positive().max(200),
});

export const roadWeatherStationSchema = z.object({
  stationId: z.string().min(1),
  name: z.string().min(1).optional(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  distanceKm: z.number().nonnegative().optional(),
  observedAt: z.string().min(1).optional(),
  roadTemp: z.number().optional(),
  airTemp: z.number().optional(),
  friction: z.number().optional(),
  surfaceCondition: z.string().min(1).optional(),
});

export const roadWeatherOkSchema = z.object({
  status: z.literal('ok'),
  stations: z.array(roadWeatherStationSchema).min(1),
  attribution: z.string().min(1),
});

export const roadWeatherSkippedSchema = z.object({
  status: z.literal('skipped'),
  reason: z.literal('missing_api_key'),
  message: z.string().min(1),
});

export const roadWeatherUnavailableSchema = z.object({
  status: z.literal('unavailable'),
  reason: z.enum(['no_stations', 'api_error']),
  message: z.string().min(1),
});

export const roadWeatherOutputSchema = z.discriminatedUnion('status', [
  roadWeatherOkSchema,
  roadWeatherSkippedSchema,
  roadWeatherUnavailableSchema,
]);

export type WeatherHistoryInput = z.infer<typeof weatherHistoryInputSchema>;
export type WeatherObservation = z.infer<typeof weatherObservationSchema>;
export type WeatherHistoryOutput = z.infer<typeof weatherHistoryOutputSchema>;
export type WeatherForecastInput = z.infer<typeof weatherForecastInputSchema>;
export type WeatherForecastHour = z.infer<typeof weatherForecastHourSchema>;
export type WeatherForecastOutput = z.infer<typeof weatherForecastOutputSchema>;
export type RoadWeatherInput = z.infer<typeof roadWeatherInputSchema>;
export type RoadWeatherStation = z.infer<typeof roadWeatherStationSchema>;
export type RoadWeatherOutput = z.infer<typeof roadWeatherOutputSchema>;
