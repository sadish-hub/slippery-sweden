import { expect, it } from 'vitest';
import { orderedWeatherCalls } from '../checks/tool.checks';
import { checkRoadTemperature } from '../checks/weather-measurements';
import { checkWeatherEvidence, matchesCity } from '../scorers/weather-evidence.scorer';

// Unit tests for the grading rules only. No agent, model or live eval verdict.
it('does not accept a county name in place of the city', () => {
  expect(matchesCity('Stockholm', 'Stockholm, Sverige')).toBe(true);
  expect(matchesCity('Stockholm', 'Nacka, Stockholms län, Sverige')).toBe(false);
});

it('rejects premature or duplicate calls but allows optional tools after geocoding', () => {
  const geocode = { toolName: 'geocodeLocation' };
  const history = { toolName: 'fetchWeatherHistory' };
  const forecast = { toolName: 'fetchWeatherForecast' };
  const calls = [geocode, history, forecast];
  expect(orderedWeatherCalls([forecast, ...calls])).toBeUndefined();
  expect(orderedWeatherCalls([...calls, history])).toBeUndefined();
  expect(
    orderedWeatherCalls([geocode, { toolName: 'fetchRoadWeather' }, history, forecast]),
  ).toEqual(calls);
});

const city = { lat: 59.33, lon: 18.07 };
const now = Date.parse('2026-12-01T14:30:00Z');
const reported = {
  currentTemp: -1,
  observationTime: '2026-12-01T15:00:00+01:00',
  tempRange24h: { min: -1, max: 2 },
  precipitation24h: 0.3,
};
const hourly = Array.from({ length: 24 }, (_, index) => ({
  time: new Date(Date.parse(reported.observationTime) - (23 - index) * 3_600_000).toISOString(),
  airTemp: index === 23 ? -1 : 2,
  precipitation: [0.1, 0.2][index] ?? 0,
}));
const observations = [...hourly, { time: '2026-12-01T14:15:00Z', windSpeed: 5 }];
const history = {
  args: { ...city, hoursBack: 24 },
  result: { observations, attribution: 'SMHI' },
};
const forecast = {
  args: city,
  result: { hours: [{ time: '2026-12-01T15:00:00Z', airTemp: -2 }], attribution: 'SMHI' },
};

it('checks the last 24 observed hours, excluding older history and forecast values', () => {
  const old = { time: '2026-11-30T14:00:00Z', airTemp: 20, precipitation: 12 };
  const longer = {
    args: { ...city, hoursBack: 48 },
    result: { ...history.result, observations: [old, ...observations] },
  };
  expect(checkWeatherEvidence(city, longer, forecast, reported, now)).toBeNull();
  for (const tempRange24h of [
    { min: -2, max: 2 },
    { min: -1, max: 20 },
  ]) {
    const wrong = { ...reported, tempRange24h };
    expect(checkWeatherEvidence(city, longer, forecast, wrong, now)).toMatch(/range/);
  }
  const dry = { ...reported, precipitation24h: 0 };
  expect(checkWeatherEvidence(city, longer, forecast, dry, now)).toMatch(/precipitation/);
});

it('distinguishes a dry day from missing precipitation or a missing hour', () => {
  const dry = { ...reported, precipitation24h: 0 };
  const rows = hourly.map((row) => ({ ...row, precipitation: 0 }));
  const check = (observations: { time: string; airTemp: number; precipitation?: number }[]) =>
    checkWeatherEvidence(
      city,
      { ...history, result: { ...history.result, observations } },
      forecast,
      dry,
      now,
    );
  expect(check(rows)).toBeNull();
  expect(check(rows.slice(1))).toMatch(/incomplete/i);
  expect(check(rows.map((row) => ({ ...row, precipitation: undefined })))).toMatch(/precipitation/);
});

it('requires a reported road temperature to match a station at the queried location', () => {
  const road = {
    args: { ...city, radiusKm: 10 },
    result: {
      status: 'ok',
      attribution: 'Trafikverket',
      stations: [
        { stationId: 'A', airTemp: 3 },
        { stationId: 'B', roadTemp: -2 },
      ],
    },
  };
  expect(checkRoadTemperature(city, [road], -2)).toBeNull();
  expect(checkRoadTemperature(city, [road], 3)).toMatch(/road/i);
  expect(checkRoadTemperature(city, [road], undefined)).toMatch(/missing/i);
  expect(checkRoadTemperature(city, [{ ...road, args: { ...road.args, lat: 55 } }], -2)).toMatch(
    /coordinates/,
  );
  expect(checkRoadTemperature(city, [], undefined)).toBeNull();
  expect(checkRoadTemperature(city, [], 0)).toMatch(/road/i);
});

it('does not require or accept stale, future or invalid road readings', () => {
  for (const observedAt of ['2026-12-01T11:00:00Z', '2026-12-01T15:00:00Z', 'invalid']) {
    const road = {
      args: { ...city, radiusKm: 10 },
      result: {
        status: 'ok',
        attribution: 'Trafikverket',
        stations: [{ stationId: 'A', roadTemp: -1, observedAt }],
      },
    };
    expect(checkRoadTemperature(city, [road], undefined, now)).toBeNull();
    expect(checkRoadTemperature(city, [road], -1, now)).toMatch(/road/i);
  }
});

it('compares the latest temperature and timestamp, ignoring later wind-only rows', () => {
  const wrongTemp = { ...reported, currentTemp: 2 };
  const wrongTime = { ...reported, observationTime: observations[0].time };
  expect(checkWeatherEvidence(city, history, forecast, reported, now)).toBeNull();
  expect(checkWeatherEvidence(city, history, forecast, wrongTemp, now)).toMatch(/temperature/);
  expect(checkWeatherEvidence(city, history, forecast, wrongTime, now)).toMatch(/time/);
});

it('rejects missing, failed or misplaced tool results', () => {
  const failed = { ...history, result: { ok: false } };
  const elsewhere = { ...forecast, args: { ...city, lat: 55 } };
  expect(checkWeatherEvidence(city, history, undefined, reported, now)).toMatch(/forecast/);
  expect(checkWeatherEvidence(city, failed, forecast, reported, now)).toMatch(/history/);
  expect(checkWeatherEvidence(city, history, elsewhere, reported, now)).toMatch(/coordinates/);
});

it('rejects stale readings and forecasts outside the next 24 hours', () => {
  const stale = {
    ...history.result,
    observations: [{ time: '2026-12-01T08:00:00Z', airTemp: -1 }],
  };
  const late = { ...forecast.result, hours: [{ time: '2026-12-02T15:00:00Z', airTemp: -2 }] };
  expect(
    checkWeatherEvidence(city, { ...history, result: stale }, forecast, reported, now),
  ).toMatch(/stale/);
  expect(checkWeatherEvidence(city, history, { ...forecast, result: late }, reported, now)).toMatch(
    /forecast/,
  );
});
