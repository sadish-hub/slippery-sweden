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

export class GeocodingTool {
  private lastRequestTime = 0;
  private readonly MIN_INTERVAL_MS = 1000; // Nominatim: max 1 req/sec

  async execute(input: GeocodingInput): Promise<GeocodingOutput> {
    // Rate limiting
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    if (timeSinceLastRequest < this.MIN_INTERVAL_MS) {
      await this.sleep(this.MIN_INTERVAL_MS - timeSinceLastRequest);
    }
    this.lastRequestTime = Date.now();

    // Validate input
    const validated = geocodingInputSchema.parse(input);

    // Call Nominatim API
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', validated.locationName);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');
    url.searchParams.set('countrycodes', 'se'); // Restrict to Sweden

    const response = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'Swedish-Slipperiness-Predictor/0.1 (learning project)',
      },
    });

    if (!response.ok) {
      throw new Error(`Nominatim API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    if (data.length === 0) {
      throw new Error(`Location not found: ${validated.locationName}`);
    }

    const result = data[0];
    return {
      lat: parseFloat(result.lat),
      lon: parseFloat(result.lon),
      canonicalName: result.display_name,
      country: result.address?.country || 'Sweden',
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
