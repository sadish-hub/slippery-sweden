/** Hard cap on assess locationName length (chars after trim). */
export const MAX_LOCATION_NAME_LENGTH = 200;

const CONTROL_OR_UNSAFE = /[\u0000-\u001f\u007f]/;

/**
 * Normalize and enforce assess location input limits.
 * Throws on empty, oversized, or unsafe control characters.
 */
export function normalizeAssessLocationInput(locationName: string): string {
  if (typeof locationName !== 'string') {
    throw new Error('Location name is required');
  }

  const trimmed = locationName.trim();
  if (!trimmed) {
    throw new Error('Location name is required and must not be empty');
  }

  if (trimmed.length > MAX_LOCATION_NAME_LENGTH) {
    throw new Error(
      `Location name is too long (max ${MAX_LOCATION_NAME_LENGTH} characters)`,
    );
  }

  if (CONTROL_OR_UNSAFE.test(trimmed)) {
    throw new Error('Location name contains invalid control characters');
  }

  return trimmed;
}
