import { createScorer } from '@mastra/core/evals';
import type { ToolResultInfo } from '@mastra/evals/scorers/utils';
import {
  assessmentResponseSchema,
  geocodingInputSchema,
  geocodingOutputSchema,
  weatherForecastInputSchema,
  weatherForecastOutputSchema,
  weatherHistoryInputSchema,
  weatherHistoryOutputSchema,
  type AssessmentDataContext,
  type WeatherObservation,
} from '../../common/schemas';
import { orderedWeatherCalls } from '../checks/tool.checks';
import {
  checkDailyMeasurements,
  checkRoadTemperature,
  latestTemperature,
  samePoint,
  sameTemperature,
  type Point,
  type WeatherCall,
} from '../checks/weather-measurements';
import { weatherLimits } from '../eval.config';

export function weatherEvidence(calls: ToolResultInfo[]) {
  return createScorer({
    id: 'weather-evidence',
    description: 'Check location, current and daily SMHI readings and road surface temperature.',
  })
    .analyze(({ run }) => {
      const required = orderedWeatherCalls(calls);
      if (!required) return 'Missing, repeated or out-of-order required tools';

      const [geocode, history, forecast] = required;
      const city = String(run.input);
      const location = resolveCity(city, geocode);
      if (!location) return 'Geocoding did not resolve the requested city';

      const answer = assessmentResponseSchema.parse(run.output);
      if (!samePoint(location, answer.location) || !matchesCity(city, answer.location.name)) {
        return 'Reported location does not match the geocoded city';
      }
      const roadCalls = calls.filter((call) => call.toolName === 'fetchRoadWeather');
      return (
        checkWeatherEvidence(location, history, forecast, answer.dataContext) ??
        checkRoadTemperature(location, roadCalls, answer.dataContext.roadSurfaceTemp)
      );
    })
    .generateScore(({ results }) => (results.analyzeStepResult === null ? 1 : 0))
    .generateReason(({ results }) => results.analyzeStepResult ?? 'Weather evidence matches');
}

function resolveCity(city: string, geocode: WeatherCall) {
  const query = geocodingInputSchema.safeParse(geocode.args);
  const location = geocodingOutputSchema.safeParse(geocode.result);
  if (!query.success || !matchesCity(city, query.data.locationName)) return;
  if (!location.success || !matchesCity(city, location.data.canonicalName)) return;
  return location.data;
}

export function matchesCity(city: string, name: string): boolean {
  return name.split(',')[0].trim().toLowerCase() === city.toLowerCase();
}

// Return the first mismatch, or null when the reported reading is supported.
export function checkWeatherEvidence(
  location: Point,
  history: WeatherCall | undefined,
  forecast: WeatherCall | undefined,
  reported: AssessmentDataContext,
  now = Date.now(),
): string | null {
  const historyPoint = weatherHistoryInputSchema.safeParse(history?.args);
  const forecastPoint = weatherForecastInputSchema.safeParse(forecast?.args);
  if (!historyPoint.success || !samePoint(location, historyPoint.data)) {
    return 'Wrong or missing history coordinates';
  }
  if (!forecastPoint.success || !samePoint(location, forecastPoint.data)) {
    return 'Wrong or missing forecast coordinates';
  }

  const past = weatherHistoryOutputSchema.safeParse(history?.result);
  if (!past.success) return 'Missing or invalid SMHI history';
  if (!hasUpcomingTemperature(forecast?.result, now)) {
    return 'Missing SMHI temperature forecast for the next 24 hours';
  }
  const { observations } = past.data;
  return (
    checkLatestReading(observations, reported, now) ??
    checkDailyMeasurements(observations, reported)
  );
}

function hasUpcomingTemperature(result: unknown, now: number) {
  const forecast = weatherForecastOutputSchema.safeParse(result);
  if (!forecast.success) return false;
  return forecast.data.hours.some(({ time, airTemp }) => {
    const ahead = Date.parse(time) - now;
    return airTemp != null && ahead > 0 && ahead <= weatherLimits.forecastHorizonMs;
  });
}

function checkLatestReading(
  observations: WeatherObservation[],
  reported: AssessmentDataContext,
  now: number,
): string | null {
  const latest = latestTemperature(observations);
  if (latest?.airTemp == null) return 'Missing observed temperature';

  const observed = Date.parse(latest.time);
  const age = now - observed;
  if (!Number.isFinite(age) || age < 0 || age > weatherLimits.maxObservationAgeMs) {
    return 'Invalid or stale SMHI observation';
  }
  if (observed !== Date.parse(reported.observationTime)) {
    return 'Observation time differs from latest SMHI reading';
  }
  if (!sameTemperature(latest.airTemp, reported.currentTemp)) {
    return 'Current temperature differs from latest SMHI reading';
  }
  return null;
}
