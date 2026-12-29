import { Save, Settings2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import {
  calculateOverallPerformance,
  formatDisplayNumber,
  getActiveSubtasksForDate,
  isTaskActiveOnDate,
  requiresLargeEntryConfirmation
} from '../../lib/rules/calculations';
import { formatDateLong } from '../../lib/rules/dates';
import { validateProgressEntry } from '../../lib/rules/validation';
import type { NavSection, SubtaskStateMap, TaskItem, TaskProgressRecord } from '../../types/drt';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SortableTaskList, type TaskDraft } from './SortableTaskList';

interface TasksPageProps {
  onNavigateSection: (section: NavSection) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function buildSavedDraft(
  task: TaskItem,
  currentTrackingDate: string,
  savedRecord?: TaskProgressRecord
): TaskDraft {
  const activeSubtasks = getActiveSubtasksForDate(task, currentTrackingDate);
  const subtaskStates: SubtaskStateMap = {};
  for (const sub of activeSubtasks) {
    subtaskStates[sub.id] = Boolean(savedRecord?.subtaskStates[sub.id]);
  }
  return {
    ownInput: String(savedRecord?.ownValue ?? 0),
    subtaskStates
  };
}

function parseOwnValue(task: TaskItem, ownInput: string): { parsedOwn: number; safeOwn: number } {
  const parsedOwn =
    task.taskType === 'checkbox'
      ? Number(ownInput) >= 1
        ? 1
        : 0
      : ownInput.trim() === ''
        ? 0
        : Number(ownInput);
  const safeOwn = Number.isFinite(parsedOwn) && parsedOwn >= 0 ? parsedOwn : 0;
  return { parsedOwn, safeOwn };
}

export function TasksPage({ onNavigateSection, onNotify }: TasksPageProps) {
  const {
    tasks,
    todayProgress,
    currentTrackingDate,
    saveTaskProgress,
    reorderTasks
  } = useDrtStore();

  const [drafts, setDrafts] = useState<Record<string, TaskDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [largeEntryConfirm, setLargeEntryConfirm] = useState<{
    message: string;
    taskIdsRequiringConfirm: string[];
  } | null>(null);

  const activeTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.deletedDate === null &&
            isTaskActiveOnDate(t, currentTrackingDate)
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks, currentTrackingDate]
  );

  const overall = calculateOverallPerformance(
    activeTasks.map((t) => todayProgress[t.id]?.finalPercentage ?? 0)
  );

  const getDraft = useCallback(
    (task: TaskItem): TaskDraft =>
      drafts[task.id] ?? buildSavedDraft(task, currentTrackingDate, todayProgress[task.id]),
    [drafts, currentTrackingDate, todayProgress]
  );

  const dirtyEntries = useMemo(() => {
    return activeTasks
      .map((task) => {
        const savedRecord = todayProgress[task.id];
        const draft = getDraft(task);
        const activeSubtasks = getActiveSubtasksForDate(task, currentTrackingDate);
        const { parsedOwn, safeOwn } = parseOwnValue(task, draft.ownInput);

        let isDirty = false;
        if (!savedRecord) {
          const anySubChecked = activeSubtasks.some((s) => draft.subtaskStates[s.id]);
          isDirty = safeOwn !== 0 || anySubChecked;
        } else if (safeOwn !== savedRecord.ownValue) {
          isDirty = true;
        } else {
          isDirty = activeSubtasks.some(
            (s) => Boolean(draft.subtaskStates[s.id]) !== Boolean(savedRecord.subtaskStates[s.id])
          );
        }

        return { task, draft, parsedOwn, isDirty };
      })
      .filter((entry) => entry.isDirty);
  }, [activeTasks, todayProgress, currentTrackingDate, getDraft]);

  const handleOwnInputChange = useCallback(
    (taskId: string, nextValue: string) => {
      const task = activeTasks.find((t) => t.id === taskId);
      if (!task) return;
      setDrafts((prev) => {
        const current =
          prev[taskId] ?? buildSavedDraft(task, currentTrackingDate, todayProgress[taskId]);
        return {
          ...prev,
          [taskId]: { ...current, ownInput: nextValue }
        };
      });
      setErrors((prev) => {
        if (!prev[taskId]) return prev;
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    },
    [activeTasks, currentTrackingDate, todayProgress]
  );

  const handleSubtaskToggle = useCallback(
    (taskId: string, subtaskId: string, checked: boolean) => {
      const task = activeTasks.find((t) => t.id === taskId);
      if (!task) return;
      setDrafts((prev) => {
        const current =
          prev[taskId] ?? buildSavedDraft(task, currentTrackingDate, todayProgress[taskId]);
        return {
          ...prev,
          [taskId]: {
            ...current,
            subtaskStates: {
              ...current.subtaskStates,
              [subtaskId]: checked
            }
          }
        };
      });
      setErrors((prev) => {
        if (!prev[taskId]) return prev;
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    },
    [activeTasks, currentTrackingDate, todayProgress]
  );

  async function handleSaveAll(confirmedLarge: boolean) {
    if (saving) return;
    if (dirtyEntries.length === 0) {
      onNotify('No unsaved progress changes to save.', 'info');
      return;
    }

    // Validate every changed task using existing DRT rules
    const nextErrors: Record<string, string> = {};
    for (const entry of dirtyEntries) {
      const vErr = validateProgressEntry(entry.parsedOwn);
      if (vErr) {
        nextErrors[entry.task.id] = vErr;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...nextErrors }));
      onNotify('Please fix the highlighted task input errors before saving.', 'error');
      return;
    }

    // Check large-entry confirmations (>300% or >24 hours)
    const confirmItems: Array<{ taskId: string; name: string; reason: string }> = [];
    for (const entry of dirtyEntries) {
      const check = requiresLargeEntryConfirmation(
        entry.task.taskType,
        entry.task.targetValue,
        entry.parsedOwn
      );
      if (check.required && check.reason) {
        confirmItems.push({
          taskId: entry.task.id,
          name: entry.task.name,
          reason: check.reason
        });
      }
    }

    if (!confirmedLarge && confirmItems.length > 0) {
      const message =
        confirmItems.length === 1
          ? `${confirmItems[0].name}: ${confirmItems[0].reason}`
          : `Please confirm the following large entries:\n\n${confirmItems
              .map((c) => `• ${c.name}: ${c.reason}`)
              .join('\n')}`;
      setLargeEntryConfirm({
        message,
        taskIdsRequiringConfirm: confirmItems.map((c) => c.taskId)
      });
      return;
    }

    const confirmSet = new Set(confirmItems.map((c) => c.taskId));
    setSaving(true);
    const succeededIds: string[] = [];
    const failedErrors: Record<string, string> = {};

    try {
      for (const entry of dirtyEntries) {
        try {
          await saveTaskProgress({
            taskId: entry.task.id,
            ownValue: entry.parsedOwn,
            subtaskStates: entry.draft.subtaskStates,
            confirmLargeEntry: confirmedLarge && confirmSet.has(entry.task.id)
          });
          succeededIds.push(entry.task.id);
        } catch (err) {
          failedErrors[entry.task.id] =
            (err as Error).message || `Could not save progress for "${entry.task.name}".`;
        }
      }

      if (succeededIds.length > 0) {
        setDrafts((prev) => {
          const next = { ...prev };
          for (const id of succeededIds) delete next[id];
          return next;
        });
        setErrors((prev) => {
          const next = { ...prev };
          for (const id of succeededIds) delete next[id];
          return next;
        });
      }

      const failedIds = Object.keys(failedErrors);
      if (failedIds.length > 0) {
        setErrors((prev) => ({ ...prev, ...failedErrors }));
        const summary =
          succeededIds.length > 0
            ? `Saved ${succeededIds.length} task${succeededIds.length === 1 ? '' : 's'}, but ${failedIds.length} failed. Unsaved changes were kept.`
            : failedErrors[failedIds[0]];
        onNotify(summary, 'error');
      } else {
        onNotify(
          succeededIds.length === 1
            ? 'Progress saved for today.'
            : `Progress saved for ${succeededIds.length} tasks.`,
          'success'
        );
      }

      setLargeEntryConfirm(null);
    } finally {
      setSaving(false);
    }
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
        <>
          <SortableTaskList
            tasks={activeTasks}
            currentTrackingDate={currentTrackingDate}
            todayProgress={todayProgress}
            getDraft={getDraft}
            errors={errors}
            saving={saving}
            onOwnInputChange={handleOwnInputChange}
            onSubtaskToggle={handleSubtaskToggle}
            onReorder={handleReorder}
          />

          <div className="flex flex-col items-center justify-center gap-2 pt-2">
            <Button
              onClick={() => void handleSaveAll(false)}
              loading={saving}
              loadingLabel="Saving..."
              disabled={dirtyEntries.length === 0}
              variant={dirtyEntries.length > 0 ? 'primary' : 'outline'}
              className="w-full sm:w-auto sm:min-w-[220px]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Progress
            </Button>
            <p className="text-xs text-muted text-center">
              {dirtyEntries.length > 0
                ? `${dirtyEntries.length} unsaved ${
                    dirtyEntries.length === 1 ? 'task change' : 'task changes'
                  } ready to save.`
                : 'All task progress changes are saved.'}
            </p>
          </div>
        </>
      )}

      <ConfirmDialog
        open={largeEntryConfirm !== null}
        title="Confirm Large Entry"
        message={largeEntryConfirm?.message || ''}
        confirmLabel="Save Anyway"
        cancelLabel="Cancel"
        loadingLabel="Saving..."
        loading={saving}
        onConfirm={() => void handleSaveAll(true)}
        onCancel={() => {
          if (!saving) setLargeEntryConfirm(null);
        }}
      />
    </div>
  );
}
