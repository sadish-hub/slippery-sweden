import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GeocodingTool } from './geocoding.tool';

describe('GeocodingTool', () => {
  let geocodingTool: GeocodingTool;

  beforeEach(() => {
    geocodingTool = new GeocodingTool();
  });

  describe('input validation', () => {
    it('should throw on empty location name', async () => {
      await expect(
        geocodingTool.execute({ locationName: '' })
      ).rejects.toThrow();
    });

    it('should accept valid location name', async () => {
      // We'll mock the fetch for this test
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm, Sweden',
          address: { country: 'Sweden' }
        }]
      }) as any;

      const result = await geocodingTool.execute({ locationName: 'Stockholm' });
      expect(result.canonicalName).toContain('Stockholm');
    });
  });

  describe('coordinate validation', () => {
    it('should return coordinates within valid Swedish bounds', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm, Sweden',
          address: { country: 'Sweden' }
        }]
      }) as any;

      const result = await geocodingTool.execute({ locationName: 'Stockholm' });
      
      // Swedish latitude range: approximately 55-69 degrees N
      expect(result.lat).toBeGreaterThanOrEqual(55);
      expect(result.lat).toBeLessThanOrEqual(69);
      
      // Swedish longitude range: approximately 11-24 degrees E
      expect(result.lon).toBeGreaterThanOrEqual(11);
      expect(result.lon).toBeLessThanOrEqual(24);
    });

    it('should parse coordinates as numbers', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm, Sweden'
        }]
      }) as any;

      const result = await geocodingTool.execute({ locationName: 'Stockholm' });
      expect(typeof result.lat).toBe('number');
      expect(typeof result.lon).toBe('number');
    });
  });

  describe('error handling', () => {
    it('should throw when location not found', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [] // Empty results
      }) as any;

      await expect(
        geocodingTool.execute({ locationName: 'INVALID_XYZABC_LOCATION' })
      ).rejects.toThrow('Location not found');
    });

    it('should throw on API error', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error'
      }) as any;

      await expect(
        geocodingTool.execute({ locationName: 'Stockholm' })
      ).rejects.toThrow('Nominatim API error');
    });

    it('should throw on network error', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      await expect(
        geocodingTool.execute({ locationName: 'Stockholm' })
      ).rejects.toThrow('Network error');
    });
  });

  describe('output structure', () => {
    it('should return all required fields', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm, Stockholms län, Sweden',
          address: { country: 'Sweden' }
        }]
      }) as any;

      const result = await geocodingTool.execute({ locationName: 'Stockholm' });
      expect(result).toHaveProperty('lat');
      expect(result).toHaveProperty('lon');
      expect(result).toHaveProperty('canonicalName');
      expect(result).toHaveProperty('country');
    });

    it('should use Sweden as default country', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{
          lat: '59.3293',
          lon: '18.0686',
          display_name: 'Stockholm',
          address: {} // No country in address
        }]
      }) as any;

      const result = await geocodingTool.execute({ locationName: 'Stockholm' });
      expect(result.country).toBe('Sweden');
    });
  });
});
