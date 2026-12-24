import { Settings2 } from 'lucide-react';
import { useMemo } from 'react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import {
  calculateOverallPerformance,
  formatDisplayNumber,
  isTaskActiveOnDate
} from '../../lib/rules/calculations';
import { formatDateLong } from '../../lib/rules/dates';
import type { NavSection, SubtaskStateMap } from '../../types/drt';
import { Button } from '../ui/Button';
import { SortableTaskList } from './SortableTaskList';

interface TasksPageProps {
  onNavigateSection: (section: NavSection) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function TasksPage({ onNavigateSection, onNotify }: TasksPageProps) {
  const {
    tasks,
    todayProgress,
    currentTrackingDate,
    saveTaskProgress,
    reorderTasks
  } = useDrtStore();

  const activeTasks = useMemo(
    () =>
      tasks
        .filter(
  (t) =>
    t.deletedDate === null &&
    isTaskActiveOnDate(t, currentTrackingDate)
).sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks, currentTrackingDate]
  );

  const overall = calculateOverallPerformance(
    activeTasks.map((t) => todayProgress[t.id]?.finalPercentage ?? 0)
  );

  async function handleSave(
    taskId: string,
    ownValue: number,
    subtaskStates: SubtaskStateMap,
    confirmLargeEntry: boolean
  ) {
    await saveTaskProgress({ taskId, ownValue, subtaskStates, confirmLargeEntry });
    onNotify('Progress saved for today.', 'success');
  }

  async function handleReorder(orderedIds: string[]) {
    try {
      await reorderTasks(orderedIds);
    } catch (err) {
      onNotify((err as Error).message || 'Could not save task order.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Task</h1>
          <p className="mt-0.5 text-xs text-muted">
            {formatDateLong(currentTrackingDate)} · Saved overall:{' '}
            <strong className="text-text">
              {formatDisplayNumber(overall.overallPercentage)}%
            </strong>{' '}
            ({formatDisplayNumber(overall.averageMarks)} marks) · Drag the grip handle to reorder
          </p>
        </div>
        <Button variant="outline" onClick={() => onNavigateSection('setting')}>
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Manage Tasks in Settings
        </Button>
      </div>

      {activeTasks.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-8 text-center">
          <h2 className="text-lg font-semibold text-text">No active tasks today</h2>
          <p className="mt-1 text-sm text-muted">
            Create tasks in Setting → Task Settings to start tracking your daily routine.
          </p>
          <Button className="mt-4" onClick={() => onNavigateSection('setting')}>
            Open Task Settings
          </Button>
        </section>
      ) : (
        <SortableTaskList
          tasks={activeTasks}
          currentTrackingDate={currentTrackingDate}
          todayProgress={todayProgress}
          onSave={handleSave}
          onReorder={handleReorder}
        />
      )}
    </div>
  );
}
