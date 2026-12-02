import { Inject, Injectable, Optional } from '@nestjs/common';
import { TRACER, tracedFetch } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  geocodingInputSchema,
  type GeocodingInput,
  type GeocodingOutput,
} from '../common/schemas/geocoding.schemas';

export {
  geocodingInputSchema,
  geocodingOutputSchema,
  type GeocodingInput,
  type GeocodingOutput,
} from '../common/schemas/geocoding.schemas';

@Injectable()
export class GeocodingTool {
  constructor(@Optional() @Inject(TRACER) private readonly tracer?: Tracer) {}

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

    const response = await tracedFetch(
      url.toString(),
      {
        headers: {
          'User-Agent': 'Swedish-Slipperiness-Predictor/0.1 (learning project)',
        },
      },
      { tracer: this.tracer, tool: 'geocodeLocation', label: 'nominatim.search' },
    );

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
