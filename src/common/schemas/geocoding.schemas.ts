import { z } from 'zod';

export const geocodingInputSchema = z.object({
  locationName: z.string().min(1, 'Location name is required'),
});

export const geocodingOutputSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  canonicalName: z.string(),
  country: z.string().optional(),
});

export type GeocodingInput = z.infer<typeof geocodingInputSchema>;
export type GeocodingOutput = z.infer<typeof geocodingOutputSchema>;
