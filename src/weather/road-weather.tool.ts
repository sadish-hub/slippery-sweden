import { Inject, Injectable, Optional } from '@nestjs/common';
import { TRACER, tracedFetch } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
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

/** Trafikverket Open API attribution (custom license; registration required). */
export const TRAFIKVERKET_ATTRIBUTION =
  'Data from Trafikverket Open API (WeatherMeasurePoint / Road.WeatherInfo). https://data.trafikverket.se';

const TRAFIKVERKET_DATA_URL =
  'https://api.trafikinfo.trafikverket.se/v2/data.json';

const OBJECT_TYPE = 'WeatherMeasurePoint';
const NAMESPACE = 'Road.WeatherInfo';
const SCHEMA_VERSION = '2.1';

type SurfaceReading = {
  Temperature?: { Value?: number } | number;
  Ice?: boolean;
  Snow?: boolean;
  Water?: boolean;
  Friction?: { Value?: number } | number;
};

type TrafikverketMeasurePoint = {
  Id?: string | number;
  Name?: string;
  Geometry?: { WGS84?: string };
  Observation?: {
    Sample?: string;
    Air?: { Temperature?: { Value?: number } | number };
    Surface?: SurfaceReading | SurfaceReading[];
  };
};

type TrafikverketJsonResponse = {
  RESPONSE?: {
    RESULT?: Array<Record<string, TrafikverketMeasurePoint[] | undefined>>;
  };
};

/**
 * Road weather via Trafikverket WeatherMeasurePoint (latest reading per station).
 *
 * When `TRAFIKVERKET_API_KEY` is unset, returns `{ status: 'skipped' }` so the
 * agent can continue with SMHI meteorological data only.
 */
@Injectable()
export class RoadWeatherTool {
  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() @Inject(TRACER) private readonly tracer?: Tracer,
  ) {}

  async execute(input: RoadWeatherInput): Promise<RoadWeatherOutput> {
    const validated = roadWeatherInputSchema.parse(input);
    const apiKey = this.resolveApiKey();

    if (!apiKey) {
      return roadWeatherOutputSchema.parse({
        status: 'skipped',
        reason: 'missing_api_key',
        message:
          'TRAFIKVERKET_API_KEY is not set; road weather skipped. Proceed with meteorological data only.',
      });
    }

    const bbox = this.boundingBox(
      validated.lat,
      validated.lon,
      validated.radiusKm,
    );
    const requestXml = this.buildRequestXml(apiKey, bbox);

    let payload: TrafikverketJsonResponse;
    try {
      payload = await this.postXml(requestXml);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return roadWeatherOutputSchema.parse({
        status: 'unavailable',
        reason: 'api_error',
        message,
      });
    }

    const rawPoints = this.extractMeasurePoints(payload);
    const stations = rawPoints
      .map((point) => this.mapStation(point, validated.lat, validated.lon))
      .filter((station): station is RoadWeatherStation => station != null)
      .filter(
        (station) =>
          station.distanceKm == null ||
          station.distanceKm <= validated.radiusKm,
      )
      .sort(
        (a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) -
          (b.distanceKm ?? Number.POSITIVE_INFINITY),
      );

    if (stations.length === 0) {
      return roadWeatherOutputSchema.parse({
        status: 'unavailable',
        reason: 'no_stations',
        message: `No road weather stations within ${validated.radiusKm} km of (${validated.lat}, ${validated.lon}).`,
      });
    }

    return roadWeatherOutputSchema.parse({
      status: 'ok',
      stations,
      attribution: TRAFIKVERKET_ATTRIBUTION,
    });
  }

  private resolveApiKey(): string | undefined {
    const fromConfig = this.configService?.get<string>('TRAFIKVERKET_API_KEY');
    if (typeof fromConfig === 'string' && fromConfig.trim().length > 0) {
      return fromConfig.trim();
    }
    const fromEnv = process.env.TRAFIKVERKET_API_KEY;
    if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
      return fromEnv.trim();
    }
    return undefined;
  }

  /**
   * Approximate WGS84 bounding box for `radiusKm` around a point.
   * Trafikverket `WITHIN` box value: `"minLon minLat, maxLon maxLat"`.
   */
  private boundingBox(
    lat: number,
    lon: number,
    radiusKm: number,
  ): { minLon: number; minLat: number; maxLon: number; maxLat: number } {
    const latDelta = radiusKm / 111;
    const lonDelta =
      radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    return {
      minLon: lon - lonDelta,
      minLat: lat - latDelta,
      maxLon: lon + lonDelta,
      maxLat: lat + latDelta,
    };
  }

  private buildRequestXml(
    apiKey: string,
    bbox: { minLon: number; minLat: number; maxLon: number; maxLat: number },
  ): string {
    const escapedKey = this.escapeXml(apiKey);
    const boxValue = `${bbox.minLon} ${bbox.minLat}, ${bbox.maxLon} ${bbox.maxLat}`;
    return [
      '<REQUEST>',
      `  <LOGIN authenticationkey="${escapedKey}" />`,
      `  <QUERY objecttype="${OBJECT_TYPE}" namespace="${NAMESPACE}" schemaversion="${SCHEMA_VERSION}" limit="50">`,
      '    <FILTER>',
      '      <AND>',
      '        <EQ name="Deleted" value="false" />',
      `        <WITHIN name="Geometry.WGS84" shape="box" value="${boxValue}" />`,
      '      </AND>',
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
      '    <INCLUDE>Observation.Surface.Friction.Value</INCLUDE>',
      '  </QUERY>',
      '</REQUEST>',
    ].join('\n');
  }

  private escapeXml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  private async postXml(body: string): Promise<TrafikverketJsonResponse> {
    let response: Response;
    try {
      response = await tracedFetch(
        TRAFIKVERKET_DATA_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'text/xml' },
          body,
        },
        {
          tracer: this.tracer,
          tool: 'fetchRoadWeather',
          label: 'WeatherMeasurePoint',
        },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Trafikverket network error while fetching WeatherMeasurePoint: ${message}`,
      );
    }

    if (!response.ok) {
      throw new Error(
        `Trafikverket API error (${response.status} ${response.statusText}) while fetching WeatherMeasurePoint`,
      );
    }

    return (await response.json()) as TrafikverketJsonResponse;
  }

  private extractMeasurePoints(
    payload: TrafikverketJsonResponse,
  ): TrafikverketMeasurePoint[] {
    const results = payload.RESPONSE?.RESULT ?? [];
    const points: TrafikverketMeasurePoint[] = [];
    for (const result of results) {
      const candidates =
        result.WeatherMeasurePoint ??
        result.WeatherMeasurepoint ??
        result.WeatherMeasurePoints;
      if (Array.isArray(candidates)) {
        points.push(...candidates);
      }
    }
    return points;
  }

  private mapStation(
    point: TrafikverketMeasurePoint,
    originLat: number,
    originLon: number,
  ): RoadWeatherStation | null {
    const stationId =
      point.Id != null && String(point.Id).trim().length > 0
        ? String(point.Id)
        : undefined;
    if (!stationId) {
      return null;
    }

    const coords = this.parseWgs84Point(point.Geometry?.WGS84);
    const surface = this.normalizeSurface(point.Observation?.Surface);
    const station: RoadWeatherStation = { stationId };

    if (point.Name) {
      station.name = point.Name;
    }
    if (coords) {
      station.lat = coords.lat;
      station.lon = coords.lon;
      station.distanceKm = this.haversineKm(
        originLat,
        originLon,
        coords.lat,
        coords.lon,
      );
    }

    const observedAt = point.Observation?.Sample;
    if (observedAt) {
      station.observedAt = observedAt;
    }

    const airTemp = this.readNumeric(point.Observation?.Air?.Temperature);
    if (airTemp !== undefined) {
      station.airTemp = airTemp;
    }

    const roadTemp = this.readNumeric(surface?.Temperature);
    if (roadTemp !== undefined) {
      station.roadTemp = roadTemp;
    }

    const friction = this.readNumeric(surface?.Friction);
    if (friction !== undefined) {
      station.friction = friction;
    }

    const surfaceCondition = this.deriveSurfaceCondition(surface);
    if (surfaceCondition) {
      station.surfaceCondition = surfaceCondition;
    }

    return station;
  }

  private normalizeSurface(
    surface: SurfaceReading | SurfaceReading[] | undefined,
  ): SurfaceReading | undefined {
    if (!surface) {
      return undefined;
    }
    if (Array.isArray(surface)) {
      return surface[0];
    }
    return surface;
  }

  private deriveSurfaceCondition(surface: {
    Ice?: boolean;
    Snow?: boolean;
    Water?: boolean;
  } | undefined): string | undefined {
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
      return 'dry';
    }
    return undefined;
  }

  private readNumeric(
    value: { Value?: number } | number | undefined,
  ): number | undefined {
    if (value == null) {
      return undefined;
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value.Value === 'number' && Number.isFinite(value.Value)) {
      return value.Value;
    }
    return undefined;
  }

  /** Parse `POINT (lon lat)` WGS84 strings from Trafikverket Geometry.WGS84. */
  private parseWgs84Point(
    wgs84: string | undefined,
  ): { lat: number; lon: number } | undefined {
    if (!wgs84) {
      return undefined;
    }
    const match = /POINT\s*\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i.exec(
      wgs84,
    );
    if (!match) {
      return undefined;
    }
    const lon = Number(match[1]);
    const lat = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return undefined;
    }
    return { lat, lon };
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
}
