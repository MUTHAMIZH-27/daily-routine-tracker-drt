import type { RefreshTimePreference } from '../../types/drt';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface MonthlyPeriod {
  index: number; // 1-based (Graph 1, Graph 2, ...)
  label: string; // e.g., "Graph 1"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export function isValidIsoDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseIsoDate(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

export function formatUtcDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addDays(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatUtcDate(dt);
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || startDate > endDate) {
    return [];
  }
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

/**
 * Resolves wall-clock date and minutes-since-midnight inside a fixed IANA timezone.
 */
export function getWallClockInTimezone(
  instant: Date,
  timezone: string
): { date: string; minutesOfDay: number } {
  const tz = timezone || 'UTC';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  const parts = formatter.formatToParts(instant);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    lookup[part.type] = part.value;
  }

  const date = `${lookup.year}-${lookup.month}-${lookup.day}`;
  const hour = Number(lookup.hour);
  const minute = Number(lookup.minute);
  return {
    date,
    minutesOfDay: (hour === 24 ? 0 : hour) * 60 + minute
  };
}

/**
 * Computes the effective refresh minutes for a wall-clock date.
 * Spec 11.5: A refresh-time change takes effect from the following day.
 */
export function getEffectiveRefreshMinutes(
  wallDate: string,
  pref: RefreshTimePreference
): number {
  if (
    pref.pendingMinutes !== null &&
    pref.effectiveFromDate !== null &&
    wallDate >= pref.effectiveFromDate
  ) {
    return pref.pendingMinutes;
  }
  return pref.currentMinutes;
}

/**
 * Computes the active tracking date for an instant given the user's locked timezone
 * and refresh-time preference.
 */
export function getCurrentTrackingDate(
  instant: Date,
  timezone: string,
  pref: RefreshTimePreference
): string {
  const { date: wallDate, minutesOfDay } = getWallClockInTimezone(instant, timezone);
  const refreshMinutes = getEffectiveRefreshMinutes(wallDate, pref);
  if (minutesOfDay < refreshMinutes) {
    return addDays(wallDate, -1);
  }
  return wallDate;
}

/**
 * Computes monthly periods anchored to the first-login day-of-month (Spec 9.4).
 * Example: 2027-01-31 -> Jan 31..Feb 27, Feb 28..Mar 30, Mar 31..Apr 29, Apr 30..May 30.
 */
export function generateMonthlyPeriods(
  firstLoginDate: string,
  currentTrackingDate: string
): MonthlyPeriod[] {
  if (!isValidIsoDate(firstLoginDate) || !isValidIsoDate(currentTrackingDate)) {
    return [];
  }
  const endBound = currentTrackingDate < firstLoginDate ? firstLoginDate : currentTrackingDate;
  const { year: startYear, month: startMonth, day: anchorDay } = parseIsoDate(firstLoginDate);

  function periodStartForOffset(monthOffset: number): string {
    const zeroBasedMonth = startMonth - 1 + monthOffset;
    const targetYear = startYear + Math.floor(zeroBasedMonth / 12);
    const targetMonth = (zeroBasedMonth % 12) + 1;
    const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, targetMonth));
    return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  const periods: MonthlyPeriod[] = [];
  let offset = 0;
  while (true) {
    const startDate = periodStartForOffset(offset);
    if (startDate > endBound) break;
    const nextStart = periodStartForOffset(offset + 1);
    const endDate = addDays(nextStart, -1);
    periods.push({
      index: offset + 1,
      label: `Graph ${offset + 1}`,
      startDate,
      endDate
    });
    offset += 1;
  }

  return periods;
}

/**
 * Formats minutes-of-day (0..1439) as 12-hour clock label e.g. "12:00 AM", "4:00 AM".
 */
export function formatMinutesAsClock(minutesOfDay: number): string {
  const normalized = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatDateShort(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(dt);
}

export function formatDateLong(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return dateStr;
  const { year, month, day } = parseIsoDate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(dt);
}

export function detectDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
