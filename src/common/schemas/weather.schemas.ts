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

export type WeatherHistoryInput = z.infer<typeof weatherHistoryInputSchema>;
export type WeatherObservation = z.infer<typeof weatherObservationSchema>;
export type WeatherHistoryOutput = z.infer<typeof weatherHistoryOutputSchema>;
export type WeatherForecastInput = z.infer<typeof weatherForecastInputSchema>;
export type WeatherForecastHour = z.infer<typeof weatherForecastHourSchema>;
export type WeatherForecastOutput = z.infer<typeof weatherForecastOutputSchema>;
