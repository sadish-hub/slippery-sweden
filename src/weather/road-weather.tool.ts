import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  roadWeatherInputSchema,
  roadWeatherOutputSchema,
  type RoadWeatherInput,
  type RoadWeatherOutput,
  type RoadWeatherStation,
} from '../common/schemas/weather.schemas';

export {
  roadWeatherInputSchema,
  roadWeatherOutputSchema,
  type RoadWeatherInput,
  type RoadWeatherOutput,
  type RoadWeatherStation,
} from '../common/schemas/weather.schemas';

/** Trafikverket Open API license terms apply on registration. */
export const TRAFIKVERKET_ATTRIBUTION =
  'Data from Trafikverket Open API (WeatherMeasurePoint / Road.WeatherInfo). https://data.trafikverket.se/';

const TRAFIKVERKET_DATA_URL =
  'https://api.trafikinfo.trafikverket.se/v2/data.json';

const OBJECT_TYPE = 'WeatherMeasurePoint';
const NAMESPACE = 'Road.WeatherInfo';
const SCHEMA_VERSION = '2.1';

type TrafikverketSurface = {
  Temperature?: { Value?: number } | number;
  Ice?: boolean;
  Snow?: boolean;
  Water?: boolean;
  Friction?: { Value?: number } | number;
};

type TrafikverketObservation = {
  Sample?: string;
  Air?: {
    Temperature?: { Value?: number } | number;
  };
  Surface?: TrafikverketSurface | TrafikverketSurface[];
};

type TrafikverketMeasurePoint = {
  Id?: string;
  Name?: string;
  Geometry?: { WGS84?: string };
  Observation?: TrafikverketObservation;
};

type TrafikverketResponse = {
  RESPONSE?: {
    RESULT?: Array<
      | { WeatherMeasurePoint?: TrafikverketMeasurePoint[] }
      | { WeatherMeasurepoint?: TrafikverketMeasurePoint[] }
      | { ERROR?: unknown }
    >;
  };
};

/**
 * Trafikverket road weather (WeatherMeasurePoint) for nearby stations.
 *
 * Graceful degradation: missing API key → `{ status: 'skipped', reason: 'not_configured' }`
 * (clear not-configured error; no throw). HTTP/network failures → `{ status: 'unavailable' }`.
 *
 * Spatial strategy: WGS84 bounding box from lat/lon/radiusKm, then haversine
 * filter so only stations within `radiusKm` are returned.
 *
 * Auth: `ConfigService` `TRAFIKVERKET_API_KEY` or `process.env.TRAFIKVERKET_API_KEY`.
 */
@Injectable()
export class RoadWeatherTool {
  constructor(
    @Optional() private readonly configService?: ConfigService,
  ) {}

  async execute(input: RoadWeatherInput): Promise<RoadWeatherOutput> {
    const validated = roadWeatherInputSchema.parse(input);
    const apiKey = this.resolveApiKey();

    if (!apiKey) {
      return roadWeatherOutputSchema.parse({
        status: 'skipped',
        reason: 'not_configured',
        stations: [],
      });
    }

    try {
      const payload = await this.fetchMeasurePoints(validated, apiKey);
      const stations = this.mapStations(payload, validated).sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
      );

      return roadWeatherOutputSchema.parse({
        status: 'ok',
        stations,
        attribution: TRAFIKVERKET_ATTRIBUTION,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return roadWeatherOutputSchema.parse({
        status: 'unavailable',
        reason: message,
        stations: [],
      });
    }
  }

  private resolveApiKey(): string | undefined {
    const fromConfig = this.configService?.get<string>('TRAFIKVERKET_API_KEY');
    if (fromConfig && fromConfig.length > 0) {
      return fromConfig;
    }

    const fromEnv = process.env.TRAFIKVERKET_API_KEY;
    return fromEnv && fromEnv.length > 0 ? fromEnv : undefined;
  }

  private async fetchMeasurePoints(
    input: RoadWeatherInput,
    apiKey: string,
  ): Promise<TrafikverketResponse> {
    const body = this.buildRequestXml(input, apiKey);
    let response: Response;

    try {
      response = await fetch(TRAFIKVERKET_DATA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml' },
        body,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`network_error:${message}`);
    }

    if (!response.ok) {
      throw new Error(
        `api_error:${response.status} ${response.statusText}`.trim(),
      );
    }

    const payload = (await response.json()) as TrafikverketResponse;
    if (this.hasErrorResult(payload)) {
      throw new Error('api_error:response_error');
    }
    return payload;
  }

  private buildRequestXml(input: RoadWeatherInput, apiKey: string): string {
    const box = this.boundingBox(input.lat, input.lon, input.radiusKm);
    const boxValue = `${box.minLon} ${box.minLat}, ${box.maxLon} ${box.maxLat}`;

    return [
      '<REQUEST>',
      `  <LOGIN authenticationkey="${this.escapeXml(apiKey)}" />`,
      `  <QUERY objecttype="${OBJECT_TYPE}" namespace="${NAMESPACE}" schemaversion="${SCHEMA_VERSION}" limit="100">`,
      '    <FILTER>',
      `      <WITHIN name="Geometry.WGS84" shape="box" value="${boxValue}" />`,
      '    </FILTER>',
      '    <INCLUDE>Id</INCLUDE>',
      '    <INCLUDE>Name</INCLUDE>',
      '    <INCLUDE>Geometry.WGS84</INCLUDE>',
      '    <INCLUDE>Observation.Sample</INCLUDE>',
      '    <INCLUDE>Observation.Air.Temperature.Value</INCLUDE>',
      '    <INCLUDE>Observation.Surface.Temperature.Value</INCLUDE>',
      '    <INCLUDE>Observation.Surface.Ice</INCLUDE>',
      '    <INCLUDE>Observation.Surface.Snow</INCLUDE>',
      '    <INCLUDE>Observation.Surface.Water</INCLUDE>',
      '  </QUERY>',
      '</REQUEST>',
    ].join('\n');
  }

  private mapStations(
    payload: TrafikverketResponse,
    input: RoadWeatherInput,
  ): RoadWeatherStation[] {
    const points = this.extractPoints(payload);
    const stations: RoadWeatherStation[] = [];

    for (const point of points) {
      if (!point.Id) {
        continue;
      }

      const coords = this.parseWgs84Point(point.Geometry?.WGS84);
      if (!coords) {
        continue;
      }

      const distanceKm = this.haversineKm(
        input.lat,
        input.lon,
        coords.lat,
        coords.lon,
      );
      if (distanceKm > input.radiusKm) {
        continue;
      }

      const surface = this.normalizeSurface(point.Observation?.Surface);
      const station: RoadWeatherStation = {
        stationId: point.Id,
        lat: coords.lat,
        lon: coords.lon,
        distanceKm: Number(distanceKm.toFixed(3)),
      };

      if (point.Name) {
        station.name = point.Name;
      }
      if (point.Observation?.Sample) {
        station.observedAt = point.Observation.Sample;
      }

      const surfaceTemp = this.readNumber(surface?.Temperature);
      if (surfaceTemp !== undefined) {
        station.surfaceTemp = surfaceTemp;
      }

      const friction = this.readNumber(surface?.Friction);
      if (friction !== undefined) {
        station.friction = friction;
      }

      const condition = this.deriveSurfaceCondition(surface);
      if (condition) {
        station.surfaceCondition = condition;
      }

      const airTemp = this.readNumber(point.Observation?.Air?.Temperature);
      if (airTemp !== undefined) {
        station.airTemp = airTemp;
      }

      stations.push(station);
    }

    return stations;
  }

  private extractPoints(
    payload: TrafikverketResponse,
  ): TrafikverketMeasurePoint[] {
    const results = payload.RESPONSE?.RESULT ?? [];
    const points: TrafikverketMeasurePoint[] = [];

    for (const result of results) {
      if (!result || typeof result !== 'object') {
        continue;
      }
      const record = result as Record<string, unknown>;
      const list =
        (record.WeatherMeasurePoint as TrafikverketMeasurePoint[] | undefined) ??
        (record.WeatherMeasurepoint as TrafikverketMeasurePoint[] | undefined);
      if (Array.isArray(list)) {
        points.push(...list);
      }
    }

    return points;
  }

  private hasErrorResult(payload: TrafikverketResponse): boolean {
    return (payload.RESPONSE?.RESULT ?? []).some(
      (result) =>
        result != null &&
        typeof result === 'object' &&
        'ERROR' in (result as object),
    );
  }

  private normalizeSurface(
    surface: TrafikverketObservation['Surface'],
  ): TrafikverketSurface | undefined {
    if (!surface) {
      return undefined;
    }
    if (Array.isArray(surface)) {
      return surface[0];
    }
    return surface;
  }

  private deriveSurfaceCondition(
    surface: TrafikverketSurface | undefined,
  ): string | undefined {
    if (!surface) {
      return undefined;
    }
    if (surface.Ice === true) {
      return 'ice';
    }
    if (surface.Snow === true) {
      return 'snow';
    }
    if (surface.Water === true) {
      return 'wet';
    }
    if (
      surface.Ice === false &&
      surface.Snow === false &&
      surface.Water === false
    ) {
      return 'clear';
    }
    return undefined;
  }

  private readNumber(
    value: { Value?: number } | number | undefined,
  ): number | undefined {
    if (value == null) {
      return undefined;
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined;
    }
    const nested = value.Value;
    return nested != null && Number.isFinite(nested) ? nested : undefined;
  }

  /** Parse WKT `POINT (lon lat)` into WGS84 coordinates. */
  private parseWgs84Point(
    wkt: string | undefined,
  ): { lat: number; lon: number } | null {
    if (!wkt) {
      return null;
    }
    const match =
      /POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i.exec(
        wkt,
      );
    if (!match) {
      return null;
    }
    const lon = Number(match[1]);
    const lat = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return null;
    }
    return { lat, lon };
  }

  private boundingBox(lat: number, lon: number, radiusKm: number) {
    const latDelta = radiusKm / 111;
    const lonScale = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
    const lonDelta = radiusKm / (111 * lonScale);
    return {
      minLat: lat - latDelta,
      maxLat: lat + latDelta,
      minLon: lon - lonDelta,
      maxLon: lon + lonDelta,
    };
  }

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

  private escapeXml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }
}
