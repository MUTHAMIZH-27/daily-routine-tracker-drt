import { addDays, enumerateDates } from './dates';

export interface PlottedPoint {
  date: string;
  rawValue: number;
  plottedValue: number;
  isUnfinishedDay: boolean;
}

export interface PlottedSeries {
  id: string;
  label: string;
  points: PlottedPoint[];
}

/**
 * Applies the DRT Consecutive-Zero Rule (Spec 9.3) chronologically across
 * a series from seriesStart to seriesEnd:
 * - Nonzero value -> plotted = rawValue, zeroStreak resets to 0
 * - Zero on first day of series -> plots at 0
 * - 1st consecutive zero -> horizontal (same as previous plotted value)
 * - 2nd+ consecutive zero -> drops 10 per day (prevPlotted - 10), uncapped below zero
 * - Current unfinished day (d === currentTrackingDate) -> NEVER penalized; plots level with previous day
 */
export function computeZeroRuleSeries(
  seriesStart: string,
  seriesEnd: string,
  currentTrackingDate: string,
  getDailyValue: (date: string) => number
): PlottedPoint[] {
  if (seriesStart > seriesEnd) return [];

  const allDates = enumerateDates(seriesStart, seriesEnd);
  const result: PlottedPoint[] = [];

  let hasSeenAnyPoint = false;
  let prevPlotted = 0;
  let zeroStreak = 0;

  for (const date of allDates) {
    const rawValue = getDailyValue(date);
    const isUnfinishedDay = date === currentTrackingDate;
    let plottedValue: number;

    if (rawValue !== 0) {
      plottedValue = rawValue;
      zeroStreak = 0;
      prevPlotted = plottedValue;
      hasSeenAnyPoint = true;
    } else if (!hasSeenAnyPoint) {
      plottedValue = 0;
      zeroStreak = 1;
      prevPlotted = 0;
      hasSeenAnyPoint = true;
    } else if (isUnfinishedDay) {
      // Unfinished day is never penalized: stays level with previous day
      plottedValue = prevPlotted;
    } else {
      zeroStreak += 1;
      if (zeroStreak === 1) {
        plottedValue = prevPlotted;
      } else {
        plottedValue = prevPlotted - 10;
      }
      prevPlotted = plottedValue;
    }

    result.push({
      date,
      rawValue,
      plottedValue,
      isUnfinishedDay
    });
  }

  return result;
}

/**
 * Slices a precomputed full series to [windowStart, windowEnd], preserving exact
 * carried plotted values across monthly boundaries and custom ranges.
 */
export function sliceSeriesToWindow(
  fullSeries: PlottedPoint[],
  windowStart: string,
  windowEnd: string
): PlottedPoint[] {
  return fullSeries.filter((pt) => pt.date >= windowStart && pt.date <= windowEnd);
}

/**
 * Computes dynamic Y-axis bounds and step-of-10 tick marks (Spec 9.2).
 * Extends below zero as needed and has no artificial maximum.
 */
export function computeYAxisTicks(values: number[]): {
  minY: number;
  maxY: number;
  ticks: number[];
} {
  let minVal = 0;
  let maxVal = 10;

  for (const v of values) {
    if (Number.isFinite(v)) {
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  const minY = Math.floor(minVal / 10) * 10;
  let maxY = Math.ceil(maxVal / 10) * 10;
  if (maxY <= minY) {
    maxY = minY + 10;
  }

  // Always step by 10 (or multiples of 10 if span is massive to keep labels readable)
  const totalStepsOf10 = Math.round((maxY - minY) / 10);
  const labelStride = totalStepsOf10 > 24 ? Math.ceil(totalStepsOf10 / 12) * 10 : 10;

  const ticks: number[] = [];
  for (let tick = minY; tick <= maxY; tick += labelStride) {
    ticks.push(tick);
  }
  if (ticks[ticks.length - 1] !== maxY) {
    ticks.push(maxY);
  }

  return { minY, maxY, ticks };
}

/**
 * Helper to verify custom date range inputs (Spec 9.6).
 */
export function validateCustomDateRange(
  startDate: string,
  endDate: string,
  minAllowedDate: string,
  maxAllowedDate: string
): string | null {
  if (!startDate || !endDate) {
    return 'Please select both Starting Date and Ending Date.';
  }
  if (startDate > endDate) {
    return 'Starting Date cannot be after Ending Date.';
  }
  if (startDate < minAllowedDate) {
    return `Starting Date cannot be earlier than ${minAllowedDate}.`;
  }
  if (endDate > maxAllowedDate) {
    return `Ending Date cannot be later than ${maxAllowedDate}.`;
  }
  // Sanity cap of ~10 years to avoid accidentally hanging SVG rendering on typos
  if (addDays(startDate, 3660) < endDate) {
    return 'Custom range cannot exceed 10 years.';
  }
  return null;
}
