import { BarChart3, Lock } from 'lucide-react';
import { formatDisplayNumber } from '../../lib/rules/calculations';
import { formatDateLong } from '../../lib/rules/dates';
import type { HistoryDayView } from '../../types/drt';
import { Button } from '../ui/Button';
import { CircularProgress } from '../ui/CircularProgress';
import { Modal } from '../ui/Modal';

interface HistoryDetailModalProps {
  day: HistoryDayView | null;
  currentTrackingDate: string;
  onClose: () => void;
  onViewGraph: (date: string) => void;
}

function formatOwnCompletion(
  taskType: HistoryDayView['items'][number]['taskType'],
  targetValue: number,
  ownValue: number
): string {
  if (taskType === 'target_time') {
    return `${formatDisplayNumber(ownValue)} / ${formatDisplayNumber(targetValue)} min`;
  }
  if (taskType === 'target_count') {
    return `${formatDisplayNumber(ownValue)} / ${formatDisplayNumber(targetValue)} count`;
  }
  return ownValue >= 1 ? 'Checked (100%)' : 'Unchecked (0%)';
}

export function HistoryDetailModal({
  day,
  currentTrackingDate,
  onClose,
  onViewGraph
}: HistoryDetailModalProps) {
  if (!day) return null;

  const isPast = day.date < currentTrackingDate;

  return (
    <Modal
      open={Boolean(day)}
      onClose={onClose}
      title={formatDateLong(day.date)}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-bg p-4">
          <div className="flex items-center gap-4">
            <CircularProgress
              percentage={day.overallPercentage}
              size={96}
              strokeWidth={10}
              label={`Overall performance on ${day.date}`}
              animationKey={day.date}
            />
            <div>
              <p className="text-xs uppercase tracking-wider text-muted">Daily Summary</p>
              <p className="text-lg font-bold text-text">
                {formatDisplayNumber(day.overallPercentage)}% overall
              </p>
              <p className="text-sm font-semibold text-primary">
                {formatDisplayNumber(day.averageMarks)} average marks
              </p>
              {isPast && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Read-only historical snapshot
                </p>
              )}
            </div>
          </div>

          <Button onClick={() => onViewGraph(day.date)}>
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            View Graph
          </Button>
        </div>

        {day.items.length === 0 ? (
          <div className="rounded-xl border border-border bg-bg p-6 text-center">
            <p className="text-sm font-medium text-text">No tasks were added on this date.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {day.items.map((item) => (
              <article
                key={item.taskId}
                className="rounded-xl border border-border bg-bg p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-text">{item.name}</h2>
                    <p className="text-xs text-muted">
                      Own completion:{' '}
                      <strong className="text-text">
                        {formatOwnCompletion(item.taskType, item.targetValue, item.ownValue)}
                      </strong>{' '}
                      ({formatDisplayNumber(item.ownPercentage)}%)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-text">
                      {formatDisplayNumber(item.finalPercentage)}%
                    </p>
                    <p className="text-xs font-semibold text-primary">
                      {formatDisplayNumber(item.marks)} marks
                    </p>
                  </div>
                </div>

                {item.subtasks.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-border pt-2.5 text-xs">
                    {item.subtasks.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center justify-between rounded-lg bg-surface px-2.5 py-1.5 border border-border"
                      >
                        <span className="truncate text-text">{sub.title}</span>
                        <span
                          className={
                            sub.completed ? 'font-semibold text-success' : 'text-muted'
                          }
                        >
                          {sub.completed ? 'Done (100%)' : 'Not done (0%)'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
