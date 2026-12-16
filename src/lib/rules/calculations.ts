import type { Subtask, SubtaskStateMap, TaskItem, TaskType } from '../../types/drt';

export interface TaskCalculationResult {
  ownPercentage: number;
  finalPercentage: number;
  marks: number;
}

/**
 * Formats a numeric value for display, rounding to 2 decimal places
 * without unnecessary trailing zeros (e.g., 66.6667 -> "66.67", 100 -> "100").
 * All internal calculations remain unrounded.
 */
export function formatDisplayNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(2)));
}

/**
 * Computes the parent task's own completion percentage based on its type and target.
 * Percentages are never capped at 100%.
 */
export function calculateOwnPercentage(
  taskType: TaskType,
  targetValue: number,
  ownValue: number
): number {
  if (!Number.isFinite(ownValue) || ownValue <= 0) return 0;

  if (taskType === 'checkbox') {
    return ownValue >= 1 ? 100 : 0;
  }

  if (!Number.isFinite(targetValue) || targetValue <= 0) return 0;
  return (ownValue / targetValue) * 100;
}

/**
 * Computes final completion % and marks for a task, including any active subtasks.
 * Rule (Spec 6.6):
 * - No subtasks: final% = own%, marks = final% / 10
 * - With subtasks: final% = (own% + sum(subtask%)) / (1 + number of subtasks), marks = final% / 10
 * Each subtask is 100% when checked, 0% when unchecked. Nothing is capped.
 */
export function calculateTaskResult(
  taskType: TaskType,
  targetValue: number,
  ownValue: number,
  activeSubtasks: Array<Pick<Subtask, 'id'>>,
  subtaskStates: SubtaskStateMap
): TaskCalculationResult {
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

/**
 * Computes overall daily performance % and average marks across all active tasks.
 * Empty task lists safely return 0 without division by zero.
 */
export function calculateOverallPerformance(
  taskFinalPercentages: number[]
): { overallPercentage: number; averageMarks: number; taskCount: number } {
  const taskCount = taskFinalPercentages.length;
  if (taskCount === 0) {
    return { overallPercentage: 0, averageMarks: 0, taskCount: 0 };
  }

  const totalPercentage = taskFinalPercentages.reduce((sum, pct) => sum + pct, 0);
  const overallPercentage = totalPercentage / taskCount;
  const averageMarks = overallPercentage / 10;

  return { overallPercentage, averageMarks, taskCount };
}

/**
 * Spec 6.5: Entries above 300% of target, or more than 24 hours (1440 minutes) of time,
 * require explicit user confirmation before saving.
 */
export function requiresLargeEntryConfirmation(
  taskType: TaskType,
  targetValue: number,
  ownValue: number
): { required: boolean; reason: string | null } {
  if (!Number.isFinite(ownValue) || ownValue <= 0) {
    return { required: false, reason: null };
  }

  if (taskType === 'target_time' && ownValue > 24 * 60) {
    return {
      required: true,
      reason: `You entered ${formatDisplayNumber(ownValue)} minutes (more than 24 hours). Confirm this entry?`
    };
  }

  if (taskType !== 'checkbox' && targetValue > 0 && ownValue > targetValue * 3) {
    const pct = formatDisplayNumber((ownValue / targetValue) * 100);
    return {
      required: true,
      reason: `You entered ${pct}% of your target (above 300%). Confirm this entry?`
    };
  }

  return { required: false, reason: null };
}

/**
 * Filters a task's subtasks to those active on a specific date.
 */
export function getActiveSubtasksForDate(task: TaskItem, date: string): Subtask[] {
  return task.subtasks
    .filter((sub) => sub.createdDate <= date && (sub.deletedDate === null || sub.deletedDate >= date))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Checks whether a task is active on a specific calendar date.
 * Spec 9.5: Task is active from creation date through deletion date inclusive.
 */
export function isTaskActiveOnDate(task: Pick<TaskItem, 'createdDate' | 'deletedDate'>, date: string): boolean {
  if (task.createdDate > date) return false;
  if (task.deletedDate !== null && task.deletedDate < date) return false;
  return true;
}
