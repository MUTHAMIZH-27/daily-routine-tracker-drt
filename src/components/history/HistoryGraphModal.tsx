import { useMemo } from 'react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { formatDisplayNumber } from '../../lib/rules/calculations';
import { formatDateLong, generateMonthlyPeriods } from '../../lib/rules/dates';
import { computeZeroRuleSeries, sliceSeriesToWindow } from '../../lib/rules/statistics';
import { PerformanceLineChart } from '../statistics/PerformanceLineChart';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface HistoryGraphModalProps {
  date: string | null;
  onClose: () => void;
}

export function HistoryGraphModal({ date, onClose }: HistoryGraphModalProps) {
  const { profile, currentTrackingDate, dailyPerformance, historyByDate } = useDrtStore();

  const viewData = useMemo(() => {
    if (!date) return null;
    const periods = generateMonthlyPeriods(profile.firstLoginDate, currentTrackingDate);
    const matchingPeriod =
      periods.find((p) => date >= p.startDate && date <= p.endDate) ??
      periods[periods.length - 1];

    if (!matchingPeriod) return null;

    const fullSeries = computeZeroRuleSeries(
      profile.firstLoginDate,
      currentTrackingDate,
      currentTrackingDate,
      (d) => dailyPerformance[d]?.averageMarks ?? 0
    );

    const windowPoints = sliceSeriesToWindow(
      fullSeries,
      matchingPeriod.startDate,
      matchingPeriod.endDate < currentTrackingDate
        ? matchingPeriod.endDate
        : currentTrackingDate
    );

    const dayPoint = fullSeries.find((pt) => pt.date === date);
    const dayHistory = historyByDate[date];

    return {
      matchingPeriod,
      windowPoints,
      dayPoint,
      dayHistory
    };
  }, [date, profile.firstLoginDate, currentTrackingDate, dailyPerformance, historyByDate]);

  return (
    <Modal
      open={Boolean(date)}
      onClose={onClose}
      title={date ? `Graph & Performance — ${formatDateLong(date)}` : 'History Graph'}
      maxWidthClass="max-w-3xl"
    >
      {viewData && date && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border border-border bg-bg p-3">
              <p className="text-xs text-muted">Period</p>
              <p className="font-semibold text-text">
                {viewData.matchingPeriod.label} ({viewData.matchingPeriod.startDate} to{' '}
                {viewData.matchingPeriod.endDate})
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bg p-3">
              <p className="text-xs text-muted">Stored Performance</p>
              <p className="font-semibold text-text">
                {formatDisplayNumber(viewData.dayHistory?.overallPercentage ?? 0)}% ·{' '}
                {formatDisplayNumber(viewData.dayHistory?.averageMarks ?? 0)} marks
              </p>
            </div>
            <div className="rounded-xl border border-border bg-bg p-3">
              <p className="text-xs text-muted">Plotted Graph Value</p>
              <p className="font-semibold text-primary">
                {formatDisplayNumber(viewData.dayPoint?.plottedValue ?? 0)}
              </p>
            </div>
          </div>

          <PerformanceLineChart
            series={[
              {
                id: 'main-graph',
                label: 'Main Graph (Average Marks)',
                points: viewData.windowPoints
              }
            ]}
            highlightDate={date}
            animationKey={date}
          />

          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Close & Return to History
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
