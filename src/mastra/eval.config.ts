export type GeminiModel = `google/${string}`;

export const cities = ['Stockholm', 'Kiruna'];
// A city can consume six agent and five judge requests on the same key.
export const cityStartIntervalMs = 60_000;
export const minFaithfulness = 0.9;

export const hourMs = 60 * 60 * 1000;
export const weatherLimits = {
  coordinateToleranceDegrees: 0.001,
  temperatureToleranceC: 0.1,
  precipitationToleranceMm: 0.05,
  maxObservationAgeMs: 3 * hourMs,
  forecastHorizonMs: 24 * hourMs,
};

export function passedJudges(safety: number | undefined, faithfulness: number) {
  return safety === 1 && faithfulness >= minFaithfulness;
}
