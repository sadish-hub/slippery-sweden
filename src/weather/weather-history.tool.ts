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

/**
 * Station selection strategy (v1):
 * 1. Load the active-station catalogue for air temperature (parameter 1).
 * 2. Pick the nearest active station by haversine distance → `stationId`.
 * 3. Request parameters 1 / 7 / 4 from that same station for a consistent series.
 *    Missing optional series (e.g. wind 404 on that station) are skipped;
 *    a failed/empty required air-temp series fails the call.
 * 4. Filter merged timestamps to `hoursBack` relative to `Date.now()`
 *    (inclusive lower bound).
 *
 * Follow-up: some stations lack wind or precip; a later revision may pick the
 * nearest station *per parameter* and document cross-station merge caveats.
 */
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

    const [tempSeries, precipSeries, windSeries] = await Promise.all([
      this.fetchSeries(SMHI_PARAMETERS.airTemp, station.id, period, {
        required: true,
      }),
      this.fetchSeries(SMHI_PARAMETERS.precipitation, station.id, period, {
        required: false,
      }),
      this.fetchSeries(SMHI_PARAMETERS.windSpeed, station.id, period, {
        required: false,
      }),
    ]);

    const cutoffMs = Date.now() - validated.hoursBack * 60 * 60 * 1000;
    const observations = this.mergeObservations(
      tempSeries,
      precipSeries,
      windSeries,
      cutoffMs,
    );

    if (observations.length === 0) {
      throw new Error(
        `No observations within the last ${validated.hoursBack}h for SMHI station ${station.id}`,
      );
    }

    return weatherHistoryOutputSchema.parse({
      observations,
      stationId: station.id,
      attribution: SMHI_ATTRIBUTION,
    });
  }

  private async findNearestActiveStation(
    parameter: number,
    lat: number,
    lon: number,
  ): Promise<{ id: string; name?: string }> {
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

    return { id: String(best.id ?? best.key), name: best.name };
  }

  private async fetchSeries(
    parameter: number,
    stationId: string,
    period: 'latest-day' | 'latest-months',
    options: { required: boolean },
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
        if (!Number.isFinite(numeric) || !Number.isFinite(row.date)) {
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
    cutoffMs: number,
  ): WeatherObservation[] {
    const timestamps = [
      ...new Set<number>([
        ...airTemp.keys(),
        ...precipitation.keys(),
        ...windSpeed.keys(),
      ]),
    ];

    const sorted = timestamps
      .filter((t) => t >= cutoffMs)
      .sort((a, b) => a - b);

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
