import { describe, expect, it } from 'vitest';
import {
  geocodingInputSchema,
  geocodingOutputSchema,
} from './geocoding.schemas';

describe('geocoding schemas (shared export)', () => {
  it('exports input schema that requires locationName', () => {
    expect(() => geocodingInputSchema.parse({ locationName: '' })).toThrow();
    expect(geocodingInputSchema.parse({ locationName: 'Nacka' })).toEqual({
      locationName: 'Nacka',
    });
  });

  it('exports output schema with lat, lon, canonicalName, optional country', () => {
    const parsed = geocodingOutputSchema.parse({
      lat: 59.3094,
      lon: 18.1631,
      canonicalName: 'Nacka, Stockholm, Sweden',
      country: 'Sweden',
    });

    expect(parsed.canonicalName).toContain('Nacka');
    expect(
      geocodingOutputSchema.parse({
        lat: 59.3,
        lon: 18.1,
        canonicalName: 'Stockholm',
      }).country,
    ).toBeUndefined();
  });
});
