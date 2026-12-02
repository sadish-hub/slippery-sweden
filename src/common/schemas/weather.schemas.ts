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
  lat: latitudeSchema.optional(),
  lon: longitudeSchema.optional(),
  distanceKm: z.number().nonnegative().optional(),
  observedAt: z.string().min(1).optional(),
  surfaceTemp: z.number().optional(),
  /** Optional; Trafikverket measure points often omit friction. */
  friction: z.number().min(0).max(1).optional(),
  surfaceCondition: z.string().min(1).optional(),
  airTemp: z.number().optional(),
});

const roadWeatherBaseSchema = z.object({
  stations: z.array(roadWeatherStationSchema).default([]),
  reason: z.string().min(1).optional(),
  attribution: z.string().min(1).optional(),
});

export const roadWeatherOutputSchema = z.discriminatedUnion('status', [
  roadWeatherBaseSchema.extend({
    status: z.literal('ok'),
    attribution: z.string().min(1),
  }),
  roadWeatherBaseSchema.extend({
    status: z.literal('skipped'),
  }),
  roadWeatherBaseSchema.extend({
    status: z.literal('unavailable'),
  }),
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
