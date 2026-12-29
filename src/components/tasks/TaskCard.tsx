import React, { memo, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, GripVertical } from 'lucide-react';
import {
  calculateTaskResult,
  formatDisplayNumber,
  getActiveSubtasksForDate
} from '../../lib/rules/calculations';
import type { SubtaskStateMap, TaskItem, TaskProgressRecord } from '../../types/drt';

interface TaskCardProps {
  task: TaskItem;
  currentTrackingDate: string;
  savedRecord?: TaskProgressRecord;
  ownInput: string;
  subtaskStates: SubtaskStateMap;
  saving?: boolean;
  error?: string | null;
  onOwnInputChange: (taskId: string, nextValue: string) => void;
  onSubtaskToggle: (taskId: string, subtaskId: string, checked: boolean) => void;
  isOverlay?: boolean;
}

function taskTypeLabel(taskType: TaskItem['taskType']): string {
  if (taskType === 'target_time') return 'Target Time';
  if (taskType === 'target_count') return 'Target Count';
  return 'Check Box';
}

function formatTargetLabel(task: TaskItem): string {
  if (task.taskType === 'target_time') return `${formatDisplayNumber(task.targetValue)} min`;
  if (task.taskType === 'target_count') return `${formatDisplayNumber(task.targetValue)} count`;
  return 'Done (100%)';
}

export const TaskCard = memo(function TaskCard({
  task,
  currentTrackingDate,
  savedRecord,
  ownInput,
  subtaskStates,
  saving = false,
  error = null,
  onOwnInputChange,
  onSubtaskToggle,
  isOverlay = false
}: TaskCardProps) {
  const activeSubtasks = useMemo(
    () => getActiveSubtasksForDate(task, currentTrackingDate),
    [task, currentTrackingDate]
  );

  const savedOwnValue = savedRecord?.ownValue ?? 0;
  const savedSubtaskStates = useMemo<SubtaskStateMap>(() => {
    const map: SubtaskStateMap = {};
    for (const sub of activeSubtasks) {
      map[sub.id] = Boolean(savedRecord?.subtaskStates[sub.id]);
    }
    return map;
  }, [activeSubtasks, savedRecord]);

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({
    id: task.id,
    disabled: isOverlay
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1
  };

  const parsedOwn =
    task.taskType === 'checkbox'
      ? Number(ownInput) >= 1
        ? 1
        : 0
      : ownInput.trim() === ''
        ? 0
        : Number(ownInput);

  const safeOwn = Number.isFinite(parsedOwn) && parsedOwn >= 0 ? parsedOwn : 0;

  const preview = useMemo(
    () =>
      calculateTaskResult(
        task.taskType,
        task.targetValue,
        safeOwn,
        activeSubtasks,
        subtaskStates
      ),
    [task.taskType, task.targetValue, safeOwn, activeSubtasks, subtaskStates]
  );

  const isDirty = useMemo(() => {
    if (!savedRecord) {
      const anySubChecked = activeSubtasks.some((s) => subtaskStates[s.id]);
      return safeOwn !== 0 || anySubChecked;
    }
    if (safeOwn !== savedOwnValue) return true;
    return activeSubtasks.some(
      (s) => Boolean(subtaskStates[s.id]) !== Boolean(savedSubtaskStates[s.id])
    );
  }, [savedRecord, safeOwn, savedOwnValue, activeSubtasks, subtaskStates, savedSubtaskStates]);

  return (
    <article
      ref={setNodeRef}
      style={style}
      aria-label={`Task ${task.name}`}
      className={`rounded-2xl border bg-surface p-4 sm:p-5 shadow-sm transition-colors ${
        isDirty
          ? 'border-secondary ring-1 ring-secondary/40'
          : 'border-border'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${task.name}`}
            className="mt-0.5 inline-flex h-11 w-10 shrink-0 cursor-grab active:cursor-grabbing touch-none items-center justify-center rounded-xl border border-border bg-bg text-muted hover:bg-surface-2 hover:text-text"
          >
            <GripVertical className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-text break-words">
                {task.name}
              </h2>
              <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">
                {taskTypeLabel(task.taskType)}
              </span>
              {isDirty ? (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-fg">
                  Unsaved changes
                </span>
              ) : savedRecord ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-success">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Saved
                </span>
              ) : (
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">
                  Not saved yet
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-muted">
              Target: <strong className="text-text">{formatTargetLabel(task)}</strong>
              {activeSubtasks.length > 0 && (
                <>
                  {' · '}Own: <strong className="text-text">{formatDisplayNumber(preview.ownPercentage)}%</strong>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Live Completion % & Marks */}
        <div className="flex items-center gap-4 rounded-xl border border-border bg-bg px-3.5 py-2 text-right">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted">Completion</p>
            <p className="text-lg font-bold text-text">
              {formatDisplayNumber(preview.finalPercentage)}%
            </p>
          </div>
          <div className="h-8 w-px bg-border" aria-hidden="true" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted">Marks</p>
            <p className="text-lg font-bold text-primary">
              {formatDisplayNumber(preview.marks)}
            </p>
          </div>
        </div>
      </div>

      {/* Parent Progress Input */}
      <div className="mt-4">
        {task.taskType === 'checkbox' ? (
          <label
            className={`inline-flex min-h-[44px] items-center gap-3 rounded-xl border border-border bg-bg px-3.5 py-2 ${
              saving ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              disabled={saving}
              checked={safeOwn >= 1}
              onChange={(e) => onOwnInputChange(task.id, e.target.checked ? '1' : '0')}
              className="h-5 w-5"
            />
            <span className="text-sm font-medium text-text">
              {safeOwn >= 1 ? 'Completed (100%)' : 'Not completed (0%)'}
            </span>
          </label>
        ) : (
          <div>
            <label
              htmlFor={`task-input-${task.id}`}
              className="block text-xs font-medium text-muted mb-1"
            >
              {task.taskType === 'target_time'
                ? 'Actual time completed (minutes)'
                : 'Actual count completed'}
            </label>
            <input
              id={`task-input-${task.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              disabled={saving}
              value={ownInput}
              onChange={(e) => onOwnInputChange(task.id, e.target.value)}
              className="w-full sm:max-w-xs disabled:opacity-60"
            />
          </div>
        )}
      </div>

      {/* Subtasks Checklist */}
      {activeSubtasks.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Subtasks ({activeSubtasks.filter((s) => subtaskStates[s.id]).length}/
            {activeSubtasks.length} done)
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeSubtasks.map((sub) => {
              const checked = Boolean(subtaskStates[sub.id]);
              return (
                <li key={sub.id}>
                  <label
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3 py-2 ${
                      saving ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-surface-2'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        disabled={saving}
                        checked={checked}
                        onChange={(e) => onSubtaskToggle(task.id, sub.id, e.target.checked)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="truncate text-sm text-text">{sub.title}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-muted">
                      {checked ? '100%' : '0%'}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </article>
  );
});
