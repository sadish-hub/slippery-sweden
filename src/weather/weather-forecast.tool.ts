import { Inject, Injectable, Optional } from '@nestjs/common';
import { TRACER, tracedFetch } from '../common/observability';
import type { Tracer } from '../common/observability/tracing.stub';
import {
  weatherForecastInputSchema,
  weatherForecastOutputSchema,
  type WeatherForecastHour,
  type WeatherForecastInput,
  type WeatherForecastOutput,
} from '../common/schemas/weather.schemas';

export {
  weatherForecastInputSchema,
  weatherForecastOutputSchema,
  type WeatherForecastHour,
  type WeatherForecastInput,
  type WeatherForecastOutput,
} from '../common/schemas/weather.schemas';

/** SMHI Open Data license requires attribution (CC BY 4.0). */
export const SMHI_FORECAST_ATTRIBUTION =
  'Data from SMHI Open Data (metfcst SNOW1gv1), licensed under CC BY 4.0. https://www.smhi.se/data/oppna-data';

const METFCST_BASE =
  'https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1';

/** SMHI sentinel for missing numeric values in SNOW1gv1. */
const SMHI_MISSING_VALUE = 9999;

/**
 * SMHI Wsymb2 weather symbol codes (1–27) → stable snake_case labels.
 * Ref: parameter `symbol_code` (shortName Wsymb2) on SNOW1gv1.
 */
export const SMHI_WSYMB2_CONDITIONS: Readonly<Record<number, string>> = {
  1: 'clear',
  2: 'nearly_clear',
  3: 'variable_cloudiness',
  4: 'halfclear',
  5: 'cloudy',
  6: 'overcast',
  7: 'fog',
  8: 'light_rain_showers',
  9: 'moderate_rain_showers',
  10: 'heavy_rain_showers',
  11: 'thunderstorm',
  12: 'light_sleet_showers',
  13: 'moderate_sleet_showers',
  14: 'heavy_sleet_showers',
  15: 'light_snow_showers',
  16: 'moderate_snow_showers',
  17: 'heavy_snow_showers',
  18: 'light_rain',
  19: 'moderate_rain',
  20: 'heavy_rain',
  21: 'thunder',
  22: 'light_sleet',
  23: 'moderate_sleet',
  24: 'heavy_sleet',
  25: 'light_snow',
  26: 'moderate_snow',
  27: 'heavy_snow',
};

type SmhiForecastPointData = {
  air_temperature?: number;
  wind_speed?: number;
  precipitation_amount_mean?: number;
  symbol_code?: number;
};

type SmhiForecastTimeSeriesEntry = {
  time: string;
  data?: SmhiForecastPointData;
};

type SmhiForecastResponse = {
  timeSeries?: SmhiForecastTimeSeriesEntry[];
};

/**
 * SMHI meteorological forecast (SNOW1gv1) for a lon/lat point.
 * Returns the next 24 hours of hourly points (inclusive of "now").
 */
@Injectable()
export class WeatherForecastTool {
  constructor(@Optional() @Inject(TRACER) private readonly tracer?: Tracer) {}

  async execute(input: WeatherForecastInput): Promise<WeatherForecastOutput> {
    const validated = weatherForecastInputSchema.parse(input);
    // SNOW1gv1 rejects points with more than six decimal places (HTTP 404).
    const lon = Number(validated.lon.toFixed(6));
    const lat = Number(validated.lat.toFixed(6));
    const url = `${METFCST_BASE}/geotype/point/lon/${lon}/lat/${lat}/data.json`;
    const payload = await this.fetchJson<SmhiForecastResponse>(
      url,
      'point forecast',
    );

    const horizonMs = Date.now() + 24 * 60 * 60 * 1000;
    const hours = (payload.timeSeries ?? [])
      .map((entry) => this.mapHour(entry))
      .filter((hour): hour is WeatherForecastHour => hour != null)
      .filter((hour) => {
        const timeMs = Date.parse(hour.time);
        return Number.isFinite(timeMs) && timeMs <= horizonMs;
      });

    if (hours.length === 0) {
      throw new Error(
        `No forecast hours within the next 24h for lon=${validated.lon} lat=${validated.lat}`,
      );
    }

    return weatherForecastOutputSchema.parse({
      hours,
      attribution: SMHI_FORECAST_ATTRIBUTION,
    });
  }

  private mapHour(
    entry: SmhiForecastTimeSeriesEntry,
  ): WeatherForecastHour | null {
    if (!entry.time || typeof entry.time !== 'string') {
      return null;
    }

    const data = entry.data ?? {};
    const hour: WeatherForecastHour = { time: entry.time };

    const airTemp = this.readNumber(data.air_temperature);
    if (airTemp !== undefined) {
      hour.airTemp = airTemp;
    }

    const precipitation = this.readNumber(data.precipitation_amount_mean);
    if (precipitation !== undefined) {
      hour.precipitation = precipitation;
    }

    const windSpeed = this.readNumber(data.wind_speed);
    if (windSpeed !== undefined) {
      hour.windSpeed = windSpeed;
    }

    const symbol = this.readNumber(data.symbol_code);
    if (symbol !== undefined) {
      const condition = SMHI_WSYMB2_CONDITIONS[symbol];
      if (condition) {
        hour.condition = condition;
      }
    }

    return hour;
  }

  private readNumber(value: number | undefined): number | undefined {
    if (value == null || !Number.isFinite(value) || value === SMHI_MISSING_VALUE) {
      return undefined;
    }
    return value;
  }

  private async fetchJson<T>(url: string, label: string): Promise<T> {
    let response: Response;
    const request = () => tracedFetch(url, undefined, {
      tracer: this.tracer,
      tool: 'fetchWeatherForecast',
      label,
    });
    try {
      response = await request();
      // Retry a transient outage once. Don't retry early if SMHI requested a longer pause.
      if (response.status === 503 && !response.headers?.has('retry-after')) {
        await response.body?.cancel();
        await new Promise(resolve => setTimeout(resolve, 1000));
        response = await request();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `SMHI metfcst network error while fetching ${label}: ${message}`,
      );
    }

    if (!response.ok) {
      throw new Error(
        `SMHI metfcst API error (${response.status} ${response.statusText}) while fetching ${label}`,
      );
    }

    return (await response.json()) as T;
  }
}
