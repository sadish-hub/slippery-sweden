import { Inject, Injectable, Optional } from '@nestjs/common';
import { TRACER, tracedFetch } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  weatherHistoryInputSchema,
  weatherHistoryOutputSchema,
  type WeatherHistoryInput,
  type WeatherHistoryOutput,
  type WeatherObservation,
} from '../common/schemas/weather.schemas';

export {
  weatherHistoryInputSchema,
  weatherHistoryOutputSchema,
  type WeatherHistoryInput,
  type WeatherHistoryOutput,
  type WeatherObservation,
} from '../common/schemas/weather.schemas';

/** SMHI Open Data license requires attribution (CC BY 4.0). */
export const SMHI_ATTRIBUTION =
  'Data from SMHI Open Data (metobs), licensed under CC BY 4.0. https://www.smhi.se/data/oppna-data';

const METOBS_BASE = 'https://opendata-download-metobs.smhi.se/api/version/1.0';

/**
 * SMHI metobs parameter IDs used for Sweden slipperiness signals.
 * - 1: air temperature (°C), hourly
 * - 4: wind speed (m/s), hourly
 * - 7: precipitation sum (mm), hourly — preferred over parameter 5 (daily sum)
 *   so `hoursBack` can filter a true time series.
 */
export const SMHI_PARAMETERS = {
  airTemp: 1,
  windSpeed: 4,
  precipitation: 7,
} as const;

type SmhiStation = {
  key?: string;
  id?: number;
  name?: string;
  latitude: number;
  longitude: number;
  active?: boolean;
};

type SmhiValue = {
  date: number;
  value: string;
  quality?: string;
};

type SmhiDataResponse = {
  station?: { key?: string; name?: string };
  value?: SmhiValue[];
};

const HOUR_MS = 3_600_000;
const MAX_PRECIPITATION_PROXY_KM = 50;

// The tool emits sorted, unique timestamps. Skip wind-only rows, but never
// fill a missing hour or missing precipitation with a forecast or a zero.
function observedDay(observations: WeatherObservation[]): WeatherHistoryOutput['observed24h'] {
  const day = observations.filter(row => row.airTemp != null).slice(-24);
  if (day.length !== 24) return;
  const start = Date.parse(day[0].time);
  const temperatures: number[] = [];
  let total = 0;
  for (const [i, row] of day.entries()) {
    if (Date.parse(row.time) !== start + i * HOUR_MS || row.precipitation == null) return;
    temperatures.push(row.airTemp!);
    total += row.precipitation;
  }
  return {
    observationTime: day[23].time,
    currentTemp: temperatures[23],
    tempRange24h: { min: Math.min(...temperatures), max: Math.max(...temperatures) },
    precipitation24h: Number(total.toFixed(6)),
  };
}

@Injectable()
export class WeatherHistoryTool {
  constructor(@Optional() @Inject(TRACER) private readonly tracer?: Tracer) {}

  async execute(input: WeatherHistoryInput): Promise<WeatherHistoryOutput> {
    const validated = weatherHistoryInputSchema.parse(input);
    const period = validated.hoursBack <= 24 ? 'latest-day' : 'latest-months';

    const station = await this.findNearestActiveStation(
      SMHI_PARAMETERS.airTemp,
      validated.lat,
      validated.lon,
    );

    const cutoffMs = Date.now() - validated.hoursBack * HOUR_MS;
    const [tempSeries, precipitation, windSeries] = await Promise.all([
      this.fetchSeries(SMHI_PARAMETERS.airTemp, station.id, period, {
        required: true, cutoffMs,
      }),
      this.fetchPrecipitation(station.id, validated, period, cutoffMs),
      this.fetchSeries(SMHI_PARAMETERS.windSpeed, station.id, period, {
        required: false, cutoffMs,
      }),
    ]);

    const observations = this.mergeObservations(
      tempSeries,
      precipitation.series,
      windSeries,
    );

    if (!tempSeries.size) {
      throw new Error(
        `No observations within the last ${validated.hoursBack}h for SMHI station ${station.id}`,
      );
    }

    return weatherHistoryOutputSchema.parse({
      observed24h: observedDay(observations),
      precipitationProxy: precipitation.proxy,
      observations,
      stationId: station.id,
      attribution: SMHI_ATTRIBUTION,
    });
  }

  // Prefer a single station. If it has no precipitation series, use one
  // explicitly identified nearby gauge, never a mixture of the two series.
  private async fetchPrecipitation(
    stationId: string,
    { lat, lon }: WeatherHistoryInput,
    period: 'latest-day' | 'latest-months',
    cutoffMs: number,
  ): Promise<{ series: Map<number, number>; proxy?: WeatherHistoryOutput['precipitationProxy'] }> {
    const parameter = SMHI_PARAMETERS.precipitation;
    const options = { required: false, cutoffMs };
    const local = await this.fetchSeries(parameter, stationId, period, options);
    if (local.size) return { series: local };

    const gauge = await this.findNearestActiveStation(parameter, lat, lon).catch(() => undefined);
    if (!gauge || gauge.id === stationId || gauge.distanceKm > MAX_PRECIPITATION_PROXY_KM) {
      return { series: local };
    }
    const series = await this.fetchSeries(parameter, gauge.id, period, options);
    if (!series.size) return { series };
    return {
      series,
      proxy: {
        stationId: gauge.id,
        name: gauge.name,
        distanceKm: Number(gauge.distanceKm.toFixed(1)),
      },
    };
  }

  private async findNearestActiveStation(
    parameter: number,
    lat: number,
    lon: number,
  ): Promise<{ id: string; name?: string; distanceKm: number }> {
    const catalogue = await this.fetchJson<{ station?: SmhiStation[] }>(
      `${METOBS_BASE}/parameter/${parameter}.json`,
      `station catalogue for parameter ${parameter}`,
    );

    const active = (catalogue.station ?? []).filter(
      (s) =>
        s.active === true &&
        Number.isFinite(s.latitude) &&
        Number.isFinite(s.longitude) &&
        (s.id != null || s.key != null),
    );

    if (active.length === 0) {
      throw new Error(
        `SMHI metobs has no active stations for parameter ${parameter}`,
      );
    }

    let best = active[0]!;
    let bestDistance = this.haversineKm(lat, lon, best.latitude, best.longitude);

    for (let i = 1; i < active.length; i++) {
      const candidate = active[i]!;
      const distance = this.haversineKm(
        lat,
        lon,
        candidate.latitude,
        candidate.longitude,
      );
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }

    return { id: String(best.id ?? best.key), name: best.name, distanceKm: bestDistance };
  }

  private async fetchSeries(
    parameter: number,
    stationId: string,
    period: 'latest-day' | 'latest-months',
    options: { required: boolean; cutoffMs: number },
  ): Promise<Map<number, number>> {
    const url = `${METOBS_BASE}/parameter/${parameter}/station/${stationId}/period/${period}/data.json`;
    try {
      const data = await this.fetchJson<SmhiDataResponse>(
        url,
        `observations parameter ${parameter} station ${stationId}`,
      );

      const series = new Map<number, number>();
      for (const row of data.value ?? []) {
        const numeric = Number(row.value);
        if (!Number.isFinite(numeric) || !Number.isFinite(row.date) || row.date < options.cutoffMs) {
          continue;
        }
        series.set(row.date, numeric);
      }
      return series;
    } catch (error) {
      if (!options.required) {
        return new Map();
      }
      throw error;
    }
  }

  private mergeObservations(
    airTemp: Map<number, number>,
    precipitation: Map<number, number>,
    windSpeed: Map<number, number>,
  ): WeatherObservation[] {
    const timestamps = [
      ...new Set<number>([
        ...airTemp.keys(),
        ...precipitation.keys(),
        ...windSpeed.keys(),
      ]),
    ];

    const sorted = timestamps.sort((a, b) => a - b);

    return sorted.map((timeMs) => {
      const observation: WeatherObservation = {
        time: new Date(timeMs).toISOString(),
      };
      if (airTemp.has(timeMs)) {
        observation.airTemp = airTemp.get(timeMs);
      }
      if (precipitation.has(timeMs)) {
        observation.precipitation = precipitation.get(timeMs);
      }
      if (windSpeed.has(timeMs)) {
        observation.windSpeed = windSpeed.get(timeMs);
      }
      return observation;
    });
  }

  private async fetchJson<T>(url: string, label: string): Promise<T> {
    let response: Response;
    try {
      response = await tracedFetch(url, undefined, {
        tracer: this.tracer,
        tool: 'fetchWeatherHistory',
        label,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`SMHI metobs network error while fetching ${label}: ${message}`);
    }

    if (!response.ok) {
      throw new Error(
        `SMHI metobs API error (${response.status} ${response.statusText}) while fetching ${label}`,
      );
    }

    return (await response.json()) as T;
  }

  /** Great-circle distance in kilometres. */
  private haversineKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const earthRadiusKm = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * earthRadiusKm * Math.asin(Math.sqrt(a));
  }
}
