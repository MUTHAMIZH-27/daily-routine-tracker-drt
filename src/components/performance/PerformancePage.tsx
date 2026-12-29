import { useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import {
  calculateTaskResult,
  formatDisplayNumber,
  getActiveSubtasksForDate,
  isTaskActiveOnDate
} from '../../lib/rules/calculations';
import { formatDateLong } from '../../lib/rules/dates';
import type { TaskItem } from '../../types/drt';
import { CircularProgress } from '../ui/CircularProgress';

function formatTargetAndActual(task: TaskItem, ownValue: number): { target: string; actual: string } {
  if (task.taskType === 'target_time') {
    return {
      target: `${formatDisplayNumber(task.targetValue)} min`,
      actual: `${formatDisplayNumber(ownValue)} min`
    };
  }
  if (task.taskType === 'target_count') {
    return {
      target: `${formatDisplayNumber(task.targetValue)} count`,
      actual: `${formatDisplayNumber(ownValue)} count`
    };
  }
  return {
    target: 'Check Box',
    actual: ownValue >= 1 ? 'Done' : 'Not done'
  };
}

interface PerformancePageProps {
  visitKey?: number;
}

export function PerformancePage({ visitKey = 0 }: PerformancePageProps) {
  const { tasks, todayProgress, currentTrackingDate } = useDrtStore();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeTasks = useMemo(
    () =>
      tasks
        .filter((t) => isTaskActiveOnDate(t, currentTrackingDate))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks, currentTrackingDate]
  );

  function scrollByCards(direction: -1 | 1) {
    scrollRef.current?.scrollBy({ left: direction * 300, behavior: 'smooth' });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overall Performance</h1>
          <p className="mt-0.5 text-xs text-muted">
            {formatDateLong(currentTrackingDate)} · Scroll horizontally to inspect every task
            individually
          </p>
        </div>
        {activeTasks.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollByCards(-1)}
              aria-label="Scroll performance cards left"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-text hover:bg-surface-2"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByCards(1)}
              aria-label="Scroll performance cards right"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-text hover:bg-surface-2"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {activeTasks.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">
            No active tasks for today. Add tasks in Settings to view task performance cards.
          </p>
        </section>
      ) : (
        <div
          ref={scrollRef}
          className="drt-hscroll"
          role="region"
          aria-label="Task performance cards"
          tabIndex={0}
        >
          {activeTasks.map((task, idx) => {
            const prog = todayProgress[task.id];
            const activeSubs = getActiveSubtasksForDate(task, currentTrackingDate);
            const ownValue = prog?.ownValue ?? 0;
            const calc = prog
              ? {
                  finalPercentage: prog.finalPercentage,
                  marks: prog.marks
                }
              : calculateTaskResult(task.taskType, task.targetValue, 0, activeSubs, {});
            const { target, actual } = formatTargetAndActual(task, ownValue);

            return (
              <article
                key={task.id}
                className="w-[272px] sm:w-[290px] rounded-2xl border border-border bg-surface p-5 shadow-sm flex flex-col items-center text-center"
              >
                <h2 className="w-full truncate text-base font-bold text-text" title={task.name}>
                  {task.name}
                </h2>
                {activeSubs.length > 0 && (
                  <p className="mt-0.5 text-[11px] text-muted">
                    Includes {activeSubs.length} {activeSubs.length === 1 ? 'subtask' : 'subtasks'}
                  </p>
                )}

                <div className="my-4">
                  <CircularProgress
                    percentage={calc.finalPercentage}
                    size={136}
                    strokeWidth={12}
                    label={task.name}
                    subtitle={`${formatDisplayNumber(calc.marks)} marks`}
                    animationKey={visitKey}
                    delayMs={Math.min(idx * 70, 420)}
                  />
                </div>

                <dl className="w-full grid grid-cols-2 gap-2 border-t border-border pt-3 text-left text-xs">
                  <div className="rounded-lg bg-bg p-2 border border-border">
                    <dt className="text-muted">Target</dt>
                    <dd className="mt-0.5 font-semibold text-text truncate">{target}</dd>
                  </div>
                  <div className="rounded-lg bg-bg p-2 border border-border">
                    <dt className="text-muted">Actual</dt>
                    <dd className="mt-0.5 font-semibold text-text truncate">{actual}</dd>
                  </div>
                  <div className="rounded-lg bg-bg p-2 border border-border">
                    <dt className="text-muted">Completion</dt>
                    <dd className="mt-0.5 font-semibold text-text">
                      {formatDisplayNumber(calc.finalPercentage)}%
                    </dd>
                  </div>
                  <div className="rounded-lg bg-bg p-2 border border-border">
                    <dt className="text-muted">Marks</dt>
                    <dd className="mt-0.5 font-semibold text-primary">
                      {formatDisplayNumber(calc.marks)}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
