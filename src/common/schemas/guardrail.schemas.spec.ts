import { describe, expect, it } from 'vitest';
import {
  guardrailInputSchema,
  guardrailResultSchema,
  guardrailRuleIdSchema,
  guardrailWeatherSignalsSchema,
} from './guardrail.schemas';
import type { AssessmentResponse } from './assessment.schemas';

const validAssessment: AssessmentResponse = {
  location: {
    name: 'Nacka, Stockholm',
    lat: 59.3094,
    lon: 18.1631,
  },
  assessment: {
    riskLevel: 'low',
    primaryCondition: 'icy',
    reasoning: 'Looks fine out there.',
    confidence: 'medium',
  },
  advice: {
    footwear: 'Regular shoes',
  },
  dataContext: {
    currentTemp: -3.0,
    tempRange24h: { min: -3.5, max: 2.1 },
    precipitation24h: 5.2,
    observationTime: '2026-01-15T08:00:00Z',
  },
};

const thawSignals = {
  currentTempC: -3.0,
  crossedFreezingInPast24h: true,
  hadPrecipitationInPast6h: false,
};

describe('guardrailRuleIdSchema', () => {
  it('accepts the three production detector rule ids from docs/spec.md', () => {
    expect(guardrailRuleIdSchema.parse('thaw-refreeze-detector')).toBe(
      'thaw-refreeze-detector',
    );
    expect(guardrailRuleIdSchema.parse('rain-on-frozen-detector')).toBe(
      'rain-on-frozen-detector',
    );
    expect(guardrailRuleIdSchema.parse('risk-footwear-contradiction')).toBe(
      'risk-footwear-contradiction',
    );
  });

  it('rejects unknown rule ids', () => {
    expect(() => guardrailRuleIdSchema.parse('made-up-rule')).toThrow();
  });
});

describe('guardrailWeatherSignalsSchema', () => {
  it('accepts weather-derived boolean/temp signals for the three detectors', () => {
    const parsed = guardrailWeatherSignalsSchema.parse(thawSignals);
    expect(parsed.crossedFreezingInPast24h).toBe(true);
    expect(parsed.currentTempC).toBe(-3.0);
  });

  it('rejects missing signal fields', () => {
    expect(() =>
      guardrailWeatherSignalsSchema.parse({ currentTempC: -1 }),
    ).toThrow();
  });
});

describe('guardrailInputSchema', () => {
  it('accepts AssessmentResponse plus weather-derived signals', () => {
    const parsed = guardrailInputSchema.parse({
      assessment: validAssessment,
      signals: thawSignals,
    });
    expect(parsed.assessment.assessment.riskLevel).toBe('low');
    expect(parsed.signals.crossedFreezingInPast24h).toBe(true);
  });

  it('rejects invalid nested assessment', () => {
    expect(() =>
      guardrailInputSchema.parse({
        assessment: {
          ...validAssessment,
          assessment: {
            ...validAssessment.assessment,
            riskLevel: 'extreme',
          },
        },
        signals: thawSignals,
      }),
    ).toThrow();
  });
});

describe('guardrailResultSchema', () => {
  it('accepts inactive result with empty warnings', () => {
    const parsed = guardrailResultSchema.parse({
      activated: false,
      warnings: [],
    });
    expect(parsed.activated).toBe(false);
    expect(parsed.rule).toBeUndefined();
    expect(parsed.patchedAssessment).toBeUndefined();
    expect(parsed.warnings).toEqual([]);
  });

  it('accepts activated result with rule, patchedAssessment, and warnings', () => {
    const patched: AssessmentResponse = {
      ...validAssessment,
      assessment: {
        ...validAssessment.assessment,
        riskLevel: 'high',
      },
      advice: {
        footwear: 'Ice cleats essential',
        additional: 'Guardrail escalated thaw-refreeze miss',
      },
    };

    const parsed = guardrailResultSchema.parse({
      activated: true,
      rule: 'thaw-refreeze-detector',
      patchedAssessment: patched,
      warnings: [
        'Thaw-refreeze signals present but riskLevel was low; escalated to high',
      ],
    });

    expect(parsed.activated).toBe(true);
    expect(parsed.rule).toBe('thaw-refreeze-detector');
    expect(parsed.patchedAssessment?.assessment.riskLevel).toBe('high');
    expect(parsed.warnings).toHaveLength(1);
  });

  it('rejects activated result with invalid rule id', () => {
    expect(() =>
      guardrailResultSchema.parse({
        activated: true,
        rule: 'not-a-real-detector',
        warnings: ['x'],
      }),
    ).toThrow();
  });

  it('rejects missing warnings array', () => {
    expect(() =>
      guardrailResultSchema.parse({
        activated: false,
      }),
    ).toThrow();
  });

  it('rejects non-boolean activated', () => {
    expect(() =>
      guardrailResultSchema.parse({
        activated: 'yes',
        warnings: [],
      }),
    ).toThrow();
  });
});
