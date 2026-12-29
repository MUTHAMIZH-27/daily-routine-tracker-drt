import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { formatDateShort, generateMonthlyPeriods } from '../../lib/rules/dates';
import {
  computeZeroRuleSeries,
  sliceSeriesToWindow,
  validateCustomDateRange,
  type PlottedSeries
} from '../../lib/rules/statistics';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { PerformanceLineChart } from './PerformanceLineChart';

interface StatisticsPageProps {
  visitKey?: number;
}

export function StatisticsPage({ visitKey = 0 }: StatisticsPageProps) {
  const {
    profile,
    tasks,
    currentTrackingDate,
    dailyPerformance,
    historyByDate
  } = useDrtStore();

  const periods = useMemo(
    () => generateMonthlyPeriods(profile.firstLoginDate, currentTrackingDate),
    [profile.firstLoginDate, currentTrackingDate]
  );

  const [selectedPeriodIdx, setSelectedPeriodIdx] = useState<number>(() =>
    Math.max(0, periods.length - 1)
  );

  // Keep selectedPeriodIdx valid when periods change
  useEffect(() => {
    if (selectedPeriodIdx >= periods.length && periods.length > 0) {
      setSelectedPeriodIdx(periods.length - 1);
    }
  }, [periods.length, selectedPeriodIdx]);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customStartDraft, setCustomStartDraft] = useState(profile.firstLoginDate);
  const [customEndDraft, setCustomEndDraft] = useState(currentTrackingDate);
  const [customRange, setCustomRange] = useState<{ start: string; end: string } | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);

  // Selected task IDs for bottom controls; empty = Main Graph
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  const activePeriod = periods[selectedPeriodIdx] ?? periods[periods.length - 1];

  const windowStart = customRange
    ? customRange.start
    : activePeriod?.startDate ?? profile.firstLoginDate;
  const windowEndRaw = customRange
    ? customRange.end
    : activePeriod?.endDate ?? currentTrackingDate;
  const windowEnd = windowEndRaw < currentTrackingDate ? windowEndRaw : currentTrackingDate;

  // All tasks that existed during the displayed window [windowStart, windowEnd]
  const tasksInWindow = useMemo(
    () =>
      tasks
        .filter((t) => {
          const end = t.deletedDate ?? currentTrackingDate;
          return t.createdDate <= windowEnd && end >= windowStart;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks, windowStart, windowEnd, currentTrackingDate]
  );

  // Build full Main Graph series from firstLoginDate so streaks carry cleanly across boundaries
  const mainFullSeries = useMemo(
    () =>
      computeZeroRuleSeries(
        profile.firstLoginDate,
        currentTrackingDate,
        currentTrackingDate,
        (d) => dailyPerformance[d]?.averageMarks ?? 0
      ),
    [profile.firstLoginDate, currentTrackingDate, dailyPerformance]
  );

  // Build plotted series for either Main Graph or selected individual tasks
  const displayedSeries = useMemo<PlottedSeries[]>(() => {
    if (selectedTaskIds.length === 0) {
      return [
        {
          id: 'main-graph',
          label: 'Main Graph',
          points: sliceSeriesToWindow(mainFullSeries, windowStart, windowEnd)
        }
      ];
    }

    const result: PlottedSeries[] = [];
    for (const taskId of selectedTaskIds) {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) continue;
      const taskEnd =
        task.deletedDate && task.deletedDate < currentTrackingDate
          ? task.deletedDate
          : currentTrackingDate;
      if (task.createdDate > taskEnd) continue;

      const fullTaskSeries = computeZeroRuleSeries(
        task.createdDate,
        taskEnd,
        currentTrackingDate,
        (d) => {
          const item = historyByDate[d]?.items.find((i) => i.taskId === task.id);
          return item ? item.marks : 0;
        }
      );

      result.push({
        id: task.id,
        label: task.deletedDate ? `${task.name} (deleted)` : task.name,
        points: sliceSeriesToWindow(fullTaskSeries, windowStart, windowEnd)
      });
    }

    return result;
  }, [
    selectedTaskIds,
    mainFullSeries,
    windowStart,
    windowEnd,
    tasks,
    currentTrackingDate,
    historyByDate
  ]);

  function toggleTaskSelection(taskId: string) {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  }

  function handleApplyCustom(e: React.FormEvent) {
    e.preventDefault();
    const err = validateCustomDateRange(
      customStartDraft,
      customEndDraft,
      profile.firstLoginDate,
      currentTrackingDate
    );
    if (err) {
      setCustomError(err);
      return;
    }
    setCustomError(null);
    setCustomRange({ start: customStartDraft, end: customEndDraft });
    setCustomModalOpen(false);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Statistic</h1>
        <p className="mt-0.5 text-xs text-muted">
          Showing {formatDateShort(windowStart)} to {formatDateShort(windowEnd)} ·{' '}
          {selectedTaskIds.length === 0
            ? 'Main Graph (average marks across active tasks)'
            : `Task Graph (${selectedTaskIds.length} selected)`}
        </p>
      </div>

      {/* Top Left: Graph 1, Graph 2, ... | Top Right: Custom Date Range */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Monthly graphs">
          {periods.map((period, idx) => {
            const isCurrent = !customRange && idx === selectedPeriodIdx;
            return (
              <button
                key={period.index}
                type="button"
                onClick={() => {
                  setCustomRange(null);
                  setSelectedPeriodIdx(idx);
                }}
                aria-pressed={isCurrent}
                className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  isCurrent
                    ? 'bg-primary text-primary-fg'
                    : 'border border-border bg-bg text-text hover:bg-surface-2'
                }`}
              >
                {period.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {customRange && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCustomRange(null)}
            >
              Clear Custom
            </Button>
          )}
          <Button
            variant={customRange ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => {
              setCustomStartDraft(windowStart);
              setCustomEndDraft(windowEnd);
              setCustomError(null);
              setCustomModalOpen(true);
            }}
          >
            <CalendarRange className="h-4 w-4" aria-hidden="true" />
            Custom
          </Button>
        </div>
      </div>

      {/* Chart Area */}
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-sm">
        <PerformanceLineChart series={displayedSeries} animationKey={visitKey} />
      </section>

      {/* Bottom Controls: All Tasks, individual tasks, and Cancel */}
      <section
        aria-label="Graph task selection"
        className="rounded-2xl border border-border bg-surface p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={
              tasksInWindow.length > 0 && selectedTaskIds.length === tasksInWindow.length
                ? 'primary'
                : 'outline'
            }
            disabled={tasksInWindow.length === 0}
            onClick={() => setSelectedTaskIds(tasksInWindow.map((t) => t.id))}
          >
            All Tasks
          </Button>

          {tasksInWindow.map((task) => {
            const isSelected = selectedTaskIds.includes(task.id);
            return (
              <button
                key={task.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleTaskSelection(task.id)}
                className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-secondary text-secondary-fg'
                    : 'border border-border bg-bg text-text hover:bg-surface-2'
                }`}
              >
                {task.name}
                {task.deletedDate ? ' (deleted)' : ''}
              </button>
            );
          })}

          {selectedTaskIds.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedTaskIds([])}
            >
              Cancel
            </Button>
          )}
        </div>
        {tasksInWindow.length === 0 && (
          <p className="text-xs text-muted">No tasks existed during this period.</p>
        )}
      </section>

      {/* Custom Date Range Dialog */}
      <Modal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title="Custom Date Range"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleApplyCustom} className="space-y-4">
          <div>
            <label htmlFor="custom-start" className="block text-sm font-medium">
              Starting Date
            </label>
            <input
              id="custom-start"
              type="date"
              min={profile.firstLoginDate}
              max={currentTrackingDate}
              value={customStartDraft}
              onChange={(e) => setCustomStartDraft(e.target.value)}
              className="mt-1 w-full"
              required
            />
          </div>
          <div>
            <label htmlFor="custom-end" className="block text-sm font-medium">
              Ending Date
            </label>
            <input
              id="custom-end"
              type="date"
              min={profile.firstLoginDate}
              max={currentTrackingDate}
              value={customEndDraft}
              onChange={(e) => setCustomEndDraft(e.target.value)}
              className="mt-1 w-full"
              required
            />
          </div>
          {customError && (
            <p role="alert" className="text-sm text-danger">
              {customError}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCustomModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
