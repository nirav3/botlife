import { describe, it, expect } from 'vitest';
import { formatProgressionReason, formatCardioProgressionReason, isCardioProgressionSuggestion } from '@/lib/progressionReason';
import type { ProgressionReasonParams, CardioProgressionReasonParams, AnyProgressionSuggestion } from '@/types';
import { useUnits } from '@/hooks/useUnits';

// formatProgressionReason takes `units` (the return value of useUnits) as a
// plain argument rather than calling the hook itself, so it can be exercised
// directly with hand-built kg/lb helpers instead of rendering a component.
function unitsFor(isImperial: boolean): ReturnType<typeof useUnits> {
  const KG_TO_LB = 2.20462;
  const METERS_TO_MILES = 1 / 1609.344;
  return {
    weightUnit: isImperial ? 'lb' : 'kg',
    isImperial,
    kgToDisplay: (kg: number) => (isImperial ? kg * KG_TO_LB : kg),
    displayToKg: (v: number) => (isImperial ? v / KG_TO_LB : v),
    formatWeight: (kg: number, opts?: { decimals?: number }) => {
      const d = opts?.decimals ?? (isImperial ? 0 : 1);
      const val = isImperial ? kg * KG_TO_LB : kg;
      return `${val.toFixed(d)} ${isImperial ? 'lb' : 'kg'}`;
    },
    formatDisplayWeight: (value: number, opts?: { decimals?: number }) => {
      const d = opts?.decimals ?? (isImperial ? 0 : 1);
      return `${value.toFixed(d)} ${isImperial ? 'lb' : 'kg'}`;
    },
    roundToIncrement: (v: number) => v,
    weightPlaceholder: isImperial ? '185' : '83.5',
    weightInputStep: isImperial ? '2.5' : '0.5',
    roundSuggestedWeightKg: (kg: number) => kg,
    parseWeightInput: () => null,
    heightUnit: 'cm',
    cmToDisplay: (cm: number) => cm,
    displayToCm: (v: number) => v,
    distanceUnit: isImperial ? 'mi' : 'km',
    metersToDisplay: (m: number) => (isImperial ? m * METERS_TO_MILES : m / 1000),
    displayToMeters: (v: number) => (isImperial ? v / METERS_TO_MILES : v * 1000),
    formatDistance: (m: number, opts?: { decimals?: number }) => {
      const d = opts?.decimals ?? 2;
      const val = isImperial ? m * METERS_TO_MILES : m / 1000;
      return `${val.toFixed(d)} ${isImperial ? 'mi' : 'km'}`;
    },
    parseDistanceInput: () => null,
  } as unknown as ReturnType<typeof useUnits>;
}

const baseParams: ProgressionReasonParams = {
  currentWeightKg: 100,
  currentReps: 10,
  incrementKg: 2.5,
  consecutiveSessions: 3,
  sessionsNeeded: 2,
  repsThreshold: 10,
  nextRepTarget: 12,
};

describe('formatProgressionReason', () => {
  it('positive: renders weight_ready in kg for a metric user', () => {
    const text = formatProgressionReason('weight_ready', baseParams, unitsFor(false));
    expect(text).toContain('100.0 kg');
    expect(text).toContain('2.5 kg');
    expect(text).not.toMatch(/\blb\b/);
  });

  it('positive: renders weight_ready in lb (not kg) for an imperial user', () => {
    const text = formatProgressionReason('weight_ready', baseParams, unitsFor(true));
    // 100kg ≈ 220lb, 2.5kg ≈ 6lb — the point is it must be converted, not left as kg.
    expect(text).toContain('lb');
    expect(text).not.toContain('100 kg');
    expect(text).not.toContain('2.5 kg');
  });

  it('positive: reps_ready_bodyweight never mentions a weight (no unit to get wrong)', () => {
    const kgText = formatProgressionReason('reps_ready_bodyweight', baseParams, unitsFor(false));
    const lbText = formatProgressionReason('reps_ready_bodyweight', baseParams, unitsFor(true));
    expect(kgText).toBe(lbText);
    expect(kgText).toContain('bodyweight');
  });

  it('negative: every reasonKey produces unit-converted, non-empty text for an imperial user', () => {
    const keys: Array<Parameters<typeof formatProgressionReason>[0]> = [
      'weight_ready', 'weight_hold', 'weight_working',
      'reps_ready', 'reps_ready_bodyweight', 'reps_hold', 'reps_working',
    ];
    const imperial = unitsFor(true);
    for (const key of keys) {
      const text = formatProgressionReason(key, baseParams, imperial);
      expect(text.length).toBeGreaterThan(0);
      if (key !== 'reps_ready_bodyweight') {
        expect(text).not.toMatch(/\d+(\.\d+)?\s*kg\b/); // no leftover kg text for an lb user
      }
    }
  });
});

const cardioParams: CardioProgressionReasonParams = {
  currentDistanceMeters: 5000,
  currentDurationSecs: 1800,
  incrementMeters: 500,
  incrementSecs: 30,
  consecutiveSessions: 3,
  sessionsNeeded: 2,
};

describe('formatCardioProgressionReason', () => {
  it('positive: renders distance_ready in km for a metric user', () => {
    const text = formatCardioProgressionReason('distance_ready', cardioParams, unitsFor(false));
    expect(text).toContain('5.00 km');
    expect(text).toContain('5.50 km'); // 5000m + 500m increment
    expect(text).not.toMatch(/\bmi\b/);
  });

  it('positive: renders distance_ready in mi (not km) for an imperial user', () => {
    const text = formatCardioProgressionReason('distance_ready', cardioParams, unitsFor(true));
    expect(text).toContain('mi');
    expect(text).not.toContain('km');
  });

  it('positive: pace_ready mentions a faster time than the current duration', () => {
    const text = formatCardioProgressionReason('pace_ready', cardioParams, unitsFor(false));
    // currentDurationSecs 1800 (30:00) minus incrementSecs 30 = 1770 (29:30)
    expect(text).toContain('29:30');
  });

  it('positive: pace_working never mentions a specific distance/time target (not enough data yet)', () => {
    const kmText = formatCardioProgressionReason('pace_working', cardioParams, unitsFor(false));
    const miText = formatCardioProgressionReason('pace_working', cardioParams, unitsFor(true));
    expect(kmText).toBe(miText);
  });

  it('negative: every reasonKey produces unit-converted, non-empty text for an imperial user', () => {
    const keys: Array<Parameters<typeof formatCardioProgressionReason>[0]> = [
      'distance_ready', 'distance_hold', 'distance_working',
      'pace_ready', 'pace_hold', 'pace_working',
    ];
    const imperial = unitsFor(true);
    for (const key of keys) {
      const text = formatCardioProgressionReason(key, cardioParams, imperial);
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\bkm\b/); // no leftover km text for a mi user
    }
  });
});

describe('isCardioProgressionSuggestion', () => {
  it('positive: distinguishes cardio from strength suggestions by progressionType', () => {
    const strength = { progressionType: 'weight' } as AnyProgressionSuggestion;
    const reps = { progressionType: 'reps' } as AnyProgressionSuggestion;
    const distance = { progressionType: 'distance' } as AnyProgressionSuggestion;
    const pace = { progressionType: 'pace' } as AnyProgressionSuggestion;

    expect(isCardioProgressionSuggestion(strength)).toBe(false);
    expect(isCardioProgressionSuggestion(reps)).toBe(false);
    expect(isCardioProgressionSuggestion(distance)).toBe(true);
    expect(isCardioProgressionSuggestion(pace)).toBe(true);
  });
});
