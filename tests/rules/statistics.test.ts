import { describe, expect, it } from 'vitest';
import {
  computeYAxisTicks,
  computeZeroRuleSeries,
  sliceSeriesToWindow,
  validateCustomDateRange
} from '../../src/lib/rules/statistics';

describe('DRT Consecutive-Zero Rule & Statistics Axes (Spec §9.2, §9.3)', () => {
  it('matches Specification Table 9.3 exactly (10, 5, 0, 0, 0, 8 -> 10, 5, 5, -5, -15, 8)', () => {
    const raw: Record<string, number> = {
      '2026-12-01': 10,
      '2026-12-02': 5,
      '2026-12-03': 0,
      '2026-12-04': 0,
      '2026-12-05': 0,
      '2026-12-06': 8
    };

    const series = computeZeroRuleSeries(
      '2026-12-01',
      '2026-12-06',
      '2026-12-07',
      (d) => raw[d] ?? 0
    );

    expect(series.map((p) => p.plottedValue)).toEqual([10, 5, 5, -5, -15, 8]);
  });

  it('never penalizes the current unfinished day even after consecutive zeros', () => {
    const raw: Record<string, number> = {
      '2026-12-01': 10,
      '2026-12-02': 0, // 1st zero -> 10
      '2026-12-03': 0, // 2nd zero -> 0
      '2026-12-04': 0 // unfinished today -> stays level at 0 instead of dropping to -10
    };

    const series = computeZeroRuleSeries(
      '2026-12-01',
      '2026-12-04',
      '2026-12-04',
      (d) => raw[d] ?? 0
    );

    expect(series.map((p) => p.plottedValue)).toEqual([10, 10, 0, 0]);
    expect(series[3].isUnfinishedDay).toBe(true);
  });

  it('plots zero on day 1 of a series at 0 and drops on subsequent finished zeros', () => {
    const series = computeZeroRuleSeries(
      '2026-12-01',
      '2026-12-04',
      '2026-12-04',
      () => 0
    );
    // Day 1: 0, Day 2: -10, Day 3: -20, Day 4 (today): -20 (level)
    expect(series.map((p) => p.plottedValue)).toEqual([0, -10, -20, -20]);
  });

  it('carries plotted values & streaks cleanly across monthly boundaries and custom ranges', () => {
    const raw: Record<string, number> = {
      '2026-12-01': 12,
      '2026-12-02': 0, // 12
      '2026-12-03': 0, // 2
      '2026-12-04': 0 // -8
    };
    const full = computeZeroRuleSeries(
      '2026-12-01',
      '2026-12-04',
      '2026-12-05',
      (d) => raw[d] ?? 0
    );
    const customSlice = sliceSeriesToWindow(full, '2026-12-03', '2026-12-04');
    expect(customSlice.map((p) => p.plottedValue)).toEqual([2, -8]);
  });

  it('computes dynamic Y-axis ticks in steps of 10 extending below zero with no artificial cap', () => {
    expect(computeYAxisTicks([-15, 5, 16.67])).toEqual({
      minY: -20,
      maxY: 20,
      ticks: [-20, -10, 0, 10, 20]
    });
    expect(computeYAxisTicks([0, 25])).toEqual({
      minY: 0,
      maxY: 30,
      ticks: [0, 10, 20, 30]
    });
  });

  it('validates custom date ranges', () => {
    expect(validateCustomDateRange('2026-12-05', '2026-12-01', '2026-12-01', '2026-12-10')).toContain(
      'cannot be after'
    );
    expect(validateCustomDateRange('2026-11-30', '2026-12-05', '2026-12-01', '2026-12-10')).toContain(
      'cannot be earlier'
    );
    expect(validateCustomDateRange('2026-12-01', '2026-12-05', '2026-12-01', '2026-12-10')).toBeNull();
  });
});
