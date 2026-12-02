import { describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { WeatherHistoryTool } from './weather-history.tool';
import { WeatherModule } from './weather.module';

describe('WeatherModule', () => {
  it('provides and exports WeatherHistoryTool', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [WeatherModule],
    }).compile();

    const tool = moduleRef.get(WeatherHistoryTool);
    expect(tool).toBeInstanceOf(WeatherHistoryTool);
    expect(typeof tool.execute).toBe('function');
  });
});
