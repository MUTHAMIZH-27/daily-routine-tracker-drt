// Shared calculation & tracking-date rules for Supabase Edge Functions.
// Mirrors src/lib/rules/calculations.ts and src/lib/rules/dates.ts.

export type TaskType = 'target_time' | 'target_count' | 'checkbox';

export interface SubtaskStateMap {
  [subtaskId: string]: boolean;
}

export interface RefreshTimePreference {
  currentMinutes: number;
  pendingMinutes: number | null;
  effectiveFromDate: string | null;
}

export function calculateOwnPercentage(
  taskType: TaskType,
  targetValue: number,
  ownValue: number
): number {
  if (!Number.isFinite(ownValue) || ownValue <= 0) return 0;
  if (taskType === 'checkbox') return ownValue >= 1 ? 100 : 0;
  if (!Number.isFinite(targetValue) || targetValue <= 0) return 0;
  return (ownValue / targetValue) * 100;
}

export function calculateTaskResult(
  taskType: TaskType,
  targetValue: number,
  ownValue: number,
  activeSubtasks: Array<{ id: string }>,
  subtaskStates: SubtaskStateMap
): { ownPercentage: number; finalPercentage: number; marks: number } {
  const ownPercentage = calculateOwnPercentage(taskType, targetValue, ownValue);
  if (activeSubtasks.length === 0) {
    return {
      ownPercentage,
      finalPercentage: ownPercentage,
      marks: ownPercentage / 10
    };
  }
  let subtaskSum = 0;
  for (const sub of activeSubtasks) {
    subtaskSum += subtaskStates[sub.id] ? 100 : 0;
  }
  const finalPercentage = (ownPercentage + subtaskSum) / (1 + activeSubtasks.length);
  return {
    ownPercentage,
    finalPercentage,
    marks: finalPercentage / 10
  };
}

export function calculateOverallPerformance(
  taskFinalPercentages: number[]
): { overallPercentage: number; averageMarks: number; taskCount: number } {
  const taskCount = taskFinalPercentages.length;
  if (taskCount === 0) {
    return { overallPercentage: 0, averageMarks: 0, taskCount: 0 };
  }
  const total = taskFinalPercentages.reduce((sum, p) => sum + p, 0);
  const overallPercentage = total / taskCount;
  return {
    overallPercentage,
    averageMarks: overallPercentage / 10,
    taskCount
  };
}

export function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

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
  const hour = Number(lookup.hour);
  const minute = Number(lookup.minute);
  return {
    date: `${lookup.year}-${lookup.month}-${lookup.day}`,
    minutesOfDay: (hour === 24 ? 0 : hour) * 60 + minute
  };
}

export function getCurrentTrackingDate(
  instant: Date,
  timezone: string,
  pref: RefreshTimePreference
): string {
  const { date: wallDate, minutesOfDay } = getWallClockInTimezone(instant, timezone);
  const refreshMinutes =
    pref.pendingMinutes !== null &&
    pref.effectiveFromDate !== null &&
    wallDate >= pref.effectiveFromDate
      ? pref.pendingMinutes
      : pref.currentMinutes;

  if (minutesOfDay < refreshMinutes) {
    return addDays(wallDate, -1);
  }
  return wallDate;
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  if (startDate > endDate) return [];
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}
