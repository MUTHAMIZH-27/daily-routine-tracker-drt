import { describe, expect, it } from 'vitest';
import {
  enumerateDates,
  formatMinutesAsClock,
  generateMonthlyPeriods,
  getCurrentTrackingDate
} from '../../src/lib/rules/dates';

describe('DRT Date, Monthly Period, Refresh Time & Timezone Rules (Spec §9.4, §11.5)', () => {
  it('generates standard monthly periods anchored to first login day (07 Dec -> 06 Jan)', () => {
    const periods = generateMonthlyPeriods('2026-12-07', '2027-02-10');
    expect(periods).toEqual([
      { index: 1, label: 'Graph 1', startDate: '2026-12-07', endDate: '2027-01-06' },
      { index: 2, label: 'Graph 2', startDate: '2027-01-07', endDate: '2027-02-06' },
      { index: 3, label: 'Graph 3', startDate: '2027-02-07', endDate: '2027-03-06' }
    ]);
  });

  it('clamps short months and returns to anchor day without skipped/repeated dates (31 Jan 2027)', () => {
    const periods = generateMonthlyPeriods('2027-01-31', '2027-05-05');
    expect(periods).toEqual([
      { index: 1, label: 'Graph 1', startDate: '2027-01-31', endDate: '2027-02-27' },
      { index: 2, label: 'Graph 2', startDate: '2027-02-28', endDate: '2027-03-30' },
      { index: 3, label: 'Graph 3', startDate: '2027-03-31', endDate: '2027-04-29' },
      { index: 4, label: 'Graph 4', startDate: '2027-04-30', endDate: '2027-05-30' }
    ]);

    // Verify contiguous coverage with zero gaps or overlaps
    const combined = periods.flatMap((p) => enumerateDates(p.startDate, p.endDate));
    const fullSpan = enumerateDates('2027-01-31', '2027-05-30');
    expect(combined).toEqual(fullSpan);
  });

  it('handles leap year February 29 properly for Jan 31 anchor', () => {
    const periods = generateMonthlyPeriods('2028-01-31', '2028-04-01');
    expect(periods[0]).toEqual({
      index: 1,
      label: 'Graph 1',
      startDate: '2028-01-31',
      endDate: '2028-02-28'
    });
    expect(periods[1]).toEqual({
      index: 2,
      label: 'Graph 2',
      startDate: '2028-02-29',
      endDate: '2028-03-30'
    });
    expect(periods[2]).toEqual({
      index: 3,
      label: 'Graph 3',
      startDate: '2028-03-31',
      endDate: '2028-04-29'
    });
  });

  it('applies refresh time and delays refresh-time changes until the following day', () => {
    // Locked timezone: Asia/Kolkata (+05:30). Instant: 2026-12-08T21:00:00Z = 2026-12-09 02:30 IST
    const instant = new Date('2026-12-08T21:00:00Z');
    const pref = {
      currentMinutes: 0, // 12:00 AM today
      pendingMinutes: 240, // 4:00 AM starting 2026-12-09
      effectiveFromDate: '2026-12-09'
    };

    // At 02:30 AM on 2026-12-09, pending 4:00 AM has taken effect -> belongs to 2026-12-08
    expect(getCurrentTrackingDate(instant, 'Asia/Kolkata', pref)).toBe('2026-12-08');

    // At 04:00 AM on 2026-12-09 (2026-12-08T22:30:00Z) -> belongs to 2026-12-09
    expect(
      getCurrentTrackingDate(new Date('2026-12-08T22:30:00Z'), 'Asia/Kolkata', pref)
    ).toBe('2026-12-09');

    // On 2026-12-08 at 02:30 AM (before effectiveFromDate), currentMinutes=0 applies -> 2026-12-08
    expect(
      getCurrentTrackingDate(new Date('2026-12-07T21:00:00Z'), 'Asia/Kolkata', pref)
    ).toBe('2026-12-08');
  });

  it('formats minutes as 12-hour clock label', () => {
    expect(formatMinutesAsClock(0)).toBe('12:00 AM');
    expect(formatMinutesAsClock(240)).toBe('4:00 AM');
    expect(formatMinutesAsClock(720)).toBe('12:00 PM');
    expect(formatMinutesAsClock(1380)).toBe('11:00 PM');
  });
});
