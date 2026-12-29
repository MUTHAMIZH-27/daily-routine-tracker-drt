import type { HistoryDayView, TaskItem, UserProfile } from '../../types/drt';
import { formatDisplayNumber } from './calculations';

export interface DrtJsonExport {
  exportedAt: string;
  application: 'Daily Routine Tracker (DRT)';
  profile: {
    username: string;
    bio: string;
    firstLoginDate: string;
    timezone: string;
  };
  tasks: Array<{
    id: string;
    name: string;
    taskType: string;
    targetValue: number;
    sortOrder: number;
    createdDate: string;
    deletedDate: string | null;
    subtasks: Array<{
      id: string;
      title: string;
      sortOrder: number;
      createdDate: string;
      deletedDate: string | null;
    }>;
  }>;
  history: HistoryDayView[];
}

export function buildJsonExport(
  profile: UserProfile,
  tasks: TaskItem[],
  history: HistoryDayView[]
): string {
  const payload: DrtJsonExport = {
    exportedAt: new Date().toISOString(),
    application: 'Daily Routine Tracker (DRT)',
    profile: {
      username: profile.username,
      bio: profile.bio,
      firstLoginDate: profile.firstLoginDate,
      timezone: profile.timezone
    },
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.name,
      taskType: t.taskType,
      targetValue: t.targetValue,
      sortOrder: t.sortOrder,
      createdDate: t.createdDate,
      deletedDate: t.deletedDate,
      subtasks: t.subtasks.map((s) => ({
        id: s.id,
        title: s.title,
        sortOrder: s.sortOrder,
        createdDate: s.createdDate,
        deletedDate: s.deletedDate
      }))
    })),
    history
  };
  return JSON.stringify(payload, null, 2);
}

function escapeCsvCell(value: string | number | boolean): string {
  let str = String(value);
  // Neutralize CSV formula injection (CWE-1236) while keeping numeric values untouched
  if (
    typeof value === 'string' &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^-?\d+(\.\d+)?$/.test(str.trim())
  ) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(tasks: TaskItem[], history: HistoryDayView[]): string {
  const header = [
    'record_type',
    'date',
    'overall_percentage',
    'average_marks',
    'task_id',
    'task_name',
    'task_type',
    'target_value',
    'own_value',
    'own_percentage',
    'final_percentage',
    'marks',
    'subtasks_summary',
    'created_date',
    'deleted_date'
  ].join(',');

  const rows: string[] = [header];

  for (const task of tasks) {
    const subSummary = task.subtasks
      .map((s) => `${s.title}${s.deletedDate ? ` (deleted ${s.deletedDate})` : ''}`)
      .join(' | ');
    rows.push(
      [
        'task_definition',
        '',
        '',
        '',
        task.id,
        task.name,
        task.taskType,
        task.targetValue,
        '',
        '',
        '',
        '',
        subSummary,
        task.createdDate,
        task.deletedDate ?? ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const day of history) {
    if (day.items.length === 0) {
      rows.push(
        [
          'history_empty_day',
          day.date,
          formatDisplayNumber(day.overallPercentage),
          formatDisplayNumber(day.averageMarks),
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          'No tasks were added on this date.',
          '',
          ''
        ]
          .map(escapeCsvCell)
          .join(',')
      );
      continue;
    }

    for (const item of day.items) {
      const subSummary = item.subtasks
        .map((s) => `${s.title}: ${s.completed ? 'Done (100%)' : 'Not done (0%)'}`)
        .join(' | ');
      rows.push(
        [
          'history_task',
          day.date,
          formatDisplayNumber(day.overallPercentage),
          formatDisplayNumber(day.averageMarks),
          item.taskId,
          item.name,
          item.taskType,
          item.targetValue,
          item.ownValue,
          formatDisplayNumber(item.ownPercentage),
          formatDisplayNumber(item.finalPercentage),
          formatDisplayNumber(item.marks),
          subSummary,
          '',
          ''
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return rows.join('\r\n');
}
