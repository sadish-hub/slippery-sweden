import { describe, expect, it } from 'vitest';
import {
  MAX_LOCATION_NAME_LENGTH,
  normalizeAssessLocationInput,
} from './input-limits';

describe('normalizeAssessLocationInput', () => {
  it('trims whitespace and returns a usable location name', () => {
    expect(normalizeAssessLocationInput('  Nacka, Stockholm  ')).toBe(
      'Nacka, Stockholm',
    );
  });

  it('rejects empty or whitespace-only input', () => {
    expect(() => normalizeAssessLocationInput('')).toThrow(/empty|required/i);
    expect(() => normalizeAssessLocationInput('   ')).toThrow(/empty|required/i);
  });

  it(`rejects location names longer than ${MAX_LOCATION_NAME_LENGTH} characters`, () => {
    const tooLong = 'A'.repeat(MAX_LOCATION_NAME_LENGTH + 1);
    expect(() => normalizeAssessLocationInput(tooLong)).toThrow(/too long|max/i);
  });

  it('accepts a location name at the maximum length', () => {
    const atLimit = 'B'.repeat(MAX_LOCATION_NAME_LENGTH);
    expect(normalizeAssessLocationInput(atLimit)).toBe(atLimit);
  });

  it('rejects control characters / null bytes in location names', () => {
    expect(() => normalizeAssessLocationInput('Stockholm\0hack')).toThrow(
      /invalid|control|unsafe/i,
    );
    expect(() => normalizeAssessLocationInput('Stockholm\nDROP TABLE')).toThrow(
      /invalid|control|unsafe/i,
    );
  });
});
