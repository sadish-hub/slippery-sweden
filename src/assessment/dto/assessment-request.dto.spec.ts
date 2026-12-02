import { describe, expect, it } from 'vitest';
import { assessmentRequestSchema } from './assessment-request.dto';

describe('assessmentRequestSchema', () => {
  it('accepts a non-empty locationName', () => {
    expect(assessmentRequestSchema.parse({ locationName: 'Nacka' })).toEqual({
      locationName: 'Nacka',
    });
  });

  it('trims whitespace', () => {
    expect(
      assessmentRequestSchema.parse({ locationName: '  Stockholm  ' }),
    ).toEqual({ locationName: 'Stockholm' });
  });

  it('rejects empty / whitespace-only locationName', () => {
    expect(assessmentRequestSchema.safeParse({ locationName: '' }).success).toBe(
      false,
    );
    expect(
      assessmentRequestSchema.safeParse({ locationName: '   ' }).success,
    ).toBe(false);
  });

  it('rejects missing locationName', () => {
    expect(assessmentRequestSchema.safeParse({}).success).toBe(false);
  });
});
