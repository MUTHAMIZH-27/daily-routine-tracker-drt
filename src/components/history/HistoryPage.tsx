import { useMemo, useState } from 'react';
import { Calendar, ChevronRight } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { formatDisplayNumber } from '../../lib/rules/calculations';
import { enumerateDates, formatDateLong } from '../../lib/rules/dates';
import { HistoryDetailModal } from './HistoryDetailModal';
import { HistoryGraphModal } from './HistoryGraphModal';

export function HistoryPage() {
  const { profile, currentTrackingDate, historyByDate } = useDrtStore();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [graphDate, setGraphDate] = useState<string | null>(null);

  const orderedDates = useMemo(() => {
    const dates = enumerateDates(profile.firstLoginDate, currentTrackingDate);
    return dates.reverse(); // Newest first while preserving every date since first login
  }, [profile.firstLoginDate, currentTrackingDate]);

  const selectedDay = selectedDate ? historyByDate[selectedDate] ?? {
    date: selectedDate,
    overallPercentage: 0,
    averageMarks: 0,
    taskCount: 0,
    items: []
  } : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">History</h1>
        <p className="mt-0.5 text-xs text-muted">
          Every calendar date from your first login ({formatDateLong(profile.firstLoginDate)}).
          Past dates are read-only snapshots.
        </p>
      </div>

      <div className="space-y-2.5">
        {orderedDates.map((date) => {
          const day = historyByDate[date];
          const taskCount = day?.taskCount ?? 0;
          const pct = day?.overallPercentage ?? 0;
          const marks = day?.averageMarks ?? 0;
          const isToday = date === currentTrackingDate;

          return (
            <button
              key={date}
              type="button"
              onClick={() => setSelectedDate(date)}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 rounded-2xl border border-border bg-surface px-4 py-3 text-left transition hover:border-primary hover:bg-surface-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bg border border-border text-primary">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-text">{formatDateLong(date)}</span>
                    {isToday && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-fg">
                        Today
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted">
                    {taskCount === 0
                      ? 'No tasks were added on this date.'
                      : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'} recorded`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-sm font-bold text-text">{formatDisplayNumber(pct)}%</p>
                  <p className="text-xs font-medium text-primary">
                    {formatDisplayNumber(marks)} marks
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
              </div>
            </button>
          );
        })}
      </div>

      <HistoryDetailModal
        day={selectedDay}
        currentTrackingDate={currentTrackingDate}
        onClose={() => setSelectedDate(null)}
        onViewGraph={(d) => {
          setSelectedDate(null);
          setGraphDate(d);
        }}
      />

      <HistoryGraphModal date={graphDate} onClose={() => setGraphDate(null)} />
    </div>
  );
}
