import { describe, expect, it } from 'vitest';
import * as frontendCalc from '../../src/lib/rules/calculations';
import * as frontendDates from '../../src/lib/rules/dates';
import * as edgeRules from '../../supabase/functions/_shared/rules';

describe('Shared Edge Function vs Frontend Rules Parity', () => {
  it('produces identical task and overall calculations', () => {
    const cases: Array<['target_time' | 'target_count' | 'checkbox', number, number, string[], Record<string, boolean>]> = [
      ['target_time', 60, 90, ['a', 'b'], { a: true, b: false }],
      ['target_count', 4, 6, ['a', 'b'], { a: true, b: true }],
      ['checkbox', 1, 1, [], {}],
      ['checkbox', 1, 0, ['a'], { a: true }]
    ];

    for (const [type, target, own, subIds, states] of cases) {
      const subs = subIds.map((id) => ({ id }));
      expect(edgeRules.calculateTaskResult(type, target, own, subs, states)).toEqual(
        frontendCalc.calculateTaskResult(type, target, own, subs, states)
      );
    }

    expect(edgeRules.calculateOverallPerformance([90, 80, 100, 110, 150])).toEqual(
      frontendCalc.calculateOverallPerformance([90, 80, 100, 110, 150])
    );
  });

  it('produces identical tracking dates across timezones and refresh times', () => {
    const instant = new Date('2026-12-08T21:00:00Z');
    const pref = {
      currentMinutes: 0,
      pendingMinutes: 240,
      effectiveFromDate: '2026-12-09'
    };
    expect(edgeRules.getCurrentTrackingDate(instant, 'Asia/Kolkata', pref)).toBe(
      frontendDates.getCurrentTrackingDate(instant, 'Asia/Kolkata', pref)
    );
  });
});
