import type { ToolResultInfo } from '@mastra/evals/scorers/utils';
import {
  roadWeatherInputSchema,
  roadWeatherOutputSchema,
  type AssessmentDataContext,
  type WeatherObservation,
} from '../../common/schemas';
import { hourMs, weatherLimits } from '../eval.config';

export type Point = { lat: number; lon: number };
export type WeatherCall = Pick<ToolResultInfo, 'args' | 'result'>;

export function samePoint(a: Point, b: Point): boolean {
  const tolerance = weatherLimits.coordinateToleranceDegrees;
  return Math.abs(a.lat - b.lat) <= tolerance && Math.abs(a.lon - b.lon) <= tolerance;
}

export function sameTemperature(a: number, b: number): boolean {
  // Decimal differences such as 2.1 - 2 can be just above 0.1 in binary.
  return Math.abs(a - b) <= weatherLimits.temperatureToleranceC + 1e-9;
}

export function latestTemperature(observations: WeatherObservation[]) {
  // The history tool returns oldest first; wind-only rows may follow.
  return observations
    .slice()
    .reverse()
    .find((row) => row.airTemp != null);
}

// Both evaluators use the same observation-only window, never the agent's numbers.
export function dailySummary(observations: WeatherObservation[]) {
  const latest = latestTemperature(observations);
  if (!latest) return 'Missing observed temperature';
  const end = Date.parse(latest.time);
  const byTime = new Map(observations.map((row) => [Date.parse(row.time), row]));
  const temperatures: number[] = [];
  let precipitation = 0;
  for (let offset = 0; offset < 24; offset++) {
    const row = byTime.get(end - offset * hourMs);
    if (row?.airTemp == null) return 'Incomplete 24-hour SMHI temperature history';
    if (row.precipitation == null) return 'Incomplete 24-hour SMHI precipitation history';
    temperatures.push(row.airTemp);
    precipitation += row.precipitation;
  }

  return {
    observationTime: latest.time,
    currentTemp: latest.airTemp,
    tempRange24h: { min: Math.min(...temperatures), max: Math.max(...temperatures) },
    precipitation24h: Number(precipitation.toFixed(6)),
  };
}

export function checkDailyMeasurements(
  observations: WeatherObservation[],
  reported: AssessmentDataContext,
): string | null {
  const summary = dailySummary(observations);
  if (typeof summary === 'string') return summary;
  const { min, max } = summary.tempRange24h;
  const precipitation = summary.precipitation24h;
  const range = reported.tempRange24h;
  if (
    range.min > range.max ||
    !sameTemperature(min, range.min) ||
    !sameTemperature(max, range.max)
  ) {
    return `24-hour temperature range: SMHI ${min} to ${max} °C, reported ${range.min} to ${range.max} °C`;
  }
  if (
    Math.abs(precipitation - reported.precipitation24h) >
    weatherLimits.precipitationToleranceMm + 1e-9
  ) {
    return `24-hour precipitation: SMHI ${precipitation.toFixed(2)} mm, reported ${reported.precipitation24h} mm`;
  }
  return null;
}

export function checkRoadTemperature(
  location: Point,
  calls: WeatherCall[],
  reported: number | undefined,
  now = Date.now(),
): string | null {
  const readings: number[] = [];
  for (const call of calls) {
    const query = roadWeatherInputSchema.safeParse(call.args);
    if (!query.success || !samePoint(location, query.data)) return 'Wrong road weather coordinates';
    const road = roadWeatherOutputSchema.safeParse(call.result);
    if (!road.success) return 'Invalid road weather result';
    if (road.data.status !== 'ok') continue;
    for (const station of road.data.stations) {
      if (station.observedAt) {
        const age = now - Date.parse(station.observedAt);
        if (!Number.isFinite(age) || age < 0 || age > weatherLimits.maxObservationAgeMs) continue;
      }
      if (station.roadTemp != null) readings.push(station.roadTemp);
    }
  }
  if (reported == null) return readings.length ? 'Missing road surface temperature' : null;
  if (!readings.some((value) => sameTemperature(value, reported))) {
    return `No returned road station supports the reported surface temperature of ${reported} °C`;
  }
  return null;
}
