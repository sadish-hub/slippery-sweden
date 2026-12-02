import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { RoadWeatherTool } from './road-weather.tool';
import { WeatherForecastTool } from './weather-forecast.tool';
import { WeatherHistoryTool } from './weather-history.tool';
import { WeatherModule } from './weather.module';

/** Nest TestingModule cold-start is slow under parallel load / Console Ninja. */
const NEST_DI_TIMEOUT_MS = 20_000;

describe('WeatherModule', () => {
  it(
    'provides and exports history, forecast, and road weather tools',
    async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [WeatherModule],
      }).compile();

      const history = moduleRef.get(WeatherHistoryTool);
      const forecast = moduleRef.get(WeatherForecastTool);
      const roadWeather = moduleRef.get(RoadWeatherTool);
      expect(history).toBeInstanceOf(WeatherHistoryTool);
      expect(forecast).toBeInstanceOf(WeatherForecastTool);
      expect(roadWeather).toBeInstanceOf(RoadWeatherTool);
      expect(typeof history.execute).toBe('function');
      expect(typeof forecast.execute).toBe('function');
      expect(typeof roadWeather.execute).toBe('function');

      await moduleRef.close();
    },
    NEST_DI_TIMEOUT_MS,
  );
});
