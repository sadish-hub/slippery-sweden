import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GeocodingTool } from '../src/geocoding/geocoding.tool';

describe('GeocodingTool E2E (mocked)', () => {
  let geocodingTool: GeocodingTool;

  beforeEach(() => {
    geocodingTool = new GeocodingTool();
  });

  it('should geocode Stockholm with realistic mock data', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3293235',
        lon: '18.0685808',
        display_name: 'Stockholm, Stockholms län, Svealand, Sweden',
        address: {
          city: 'Stockholm',
          state: 'Stockholms län',
          country: 'Sweden'
        }
      }]
    }) as any;

    const result = await geocodingTool.execute({ locationName: 'Stockholm' });
    
    expect(result.lat).toBeCloseTo(59.3293, 1);
    expect(result.lon).toBeCloseTo(18.0686, 1);
    expect(result.canonicalName).toContain('Stockholm');
    expect(result.country).toBe('Sweden');
  });

  it('should geocode Nacka with realistic mock data', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3104',
        lon: '18.1636',
        display_name: 'Nacka, Stockholms län, Svealand, Sweden',
        address: {
          municipality: 'Nacka',
          state: 'Stockholms län',
          country: 'Sweden'
        }
      }]
    }) as any;

    const result = await geocodingTool.execute({ locationName: 'Nacka, Stockholm' });
    
    expect(result.lat).toBeCloseTo(59.3104, 1);
    expect(result.lon).toBeCloseTo(18.1636, 1);
    expect(result.canonicalName).toContain('Nacka');
  });

  it('should handle Göteborg correctly', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '57.70887',
        lon: '11.97456',
        display_name: 'Göteborg, Västra Götalands län, Götaland, Sweden',
        address: {
          city: 'Göteborg',
          state: 'Västra Götalands län',
          country: 'Sweden'
        }
      }]
    }) as any;

    const result = await geocodingTool.execute({ locationName: 'Göteborg' });
    
    expect(result.lat).toBeCloseTo(57.7089, 1);
    expect(result.lon).toBeCloseTo(11.9746, 1);
    expect(result.canonicalName).toContain('Göteborg');
  });

  it('should validate Nominatim API request format', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        lat: '59.3293',
        lon: '18.0686',
        display_name: 'Stockholm, Sweden'
      }]
    }) as any;
    
    global.fetch = mockFetch;

    await geocodingTool.execute({ locationName: 'Stockholm' });

    // Verify the API call was made with correct parameters
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('nominatim.openstreetmap.org/search'),
      expect.objectContaining({
        headers: {
          'User-Agent': 'Swedish-Slipperiness-Predictor/0.1 (learning project)'
        }
      })
    );

    const callUrl = mockFetch.mock.calls[0][0];
    expect(callUrl).toContain('format=json');
    expect(callUrl).toContain('limit=1');
    expect(callUrl).toContain('countrycodes=se');
  });
});
