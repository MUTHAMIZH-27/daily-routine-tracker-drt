import { memo, useMemo, useState } from 'react';
import { formatDisplayNumber } from '../../lib/rules/calculations';
import { formatDateShort } from '../../lib/rules/dates';
import { computeYAxisTicks, type PlottedSeries } from '../../lib/rules/statistics';

interface PerformanceLineChartProps {
  series: PlottedSeries[];
  highlightDate?: string | null;
  animationKey?: string | number;
}

// Accessible, theme-safe series styles (non-blue, non-violet, non-purple + distinct dash patterns)
const SERIES_STYLES = [
  { color: 'var(--drt-primary)', dash: undefined, shape: 'circle', dashLabel: 'Solid' },
  { color: 'var(--drt-secondary)', dash: '8 4', shape: 'square', dashLabel: 'Dashed' },
  { color: '#B91C1C', dash: '2 4', shape: 'diamond', dashLabel: 'Dotted' },
  { color: '#65A30D', dash: '10 4 2 4', shape: 'triangle', dashLabel: 'Dash-dot' },
  { color: '#C2410C', dash: '14 4', shape: 'circle', dashLabel: 'Long dash' },
  { color: '#57534E', dash: '5 3', shape: 'square', dashLabel: 'Short dash' }
] as const;

export const PerformanceLineChart = memo(function PerformanceLineChart({
  series,
  highlightDate = null,
  animationKey
}: PerformanceLineChartProps) {
  const [hoveredDate, setHoveredDate] = useState<string | null>(highlightDate);
  const [focusedPoint, setFocusedPoint] = useState<string | null>(null);

  const allDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of series) {
      for (const pt of s.points) set.add(pt.date);
    }
    return Array.from(set).sort();
  }, [series]);

  const { minY, maxY, ticks } = useMemo(() => {
    const vals: number[] = [];
    for (const s of series) {
      for (const pt of s.points) vals.push(pt.plottedValue);
    }
    return computeYAxisTicks(vals);
  }, [series]);

  const dateIndexMap = useMemo(
    () => new Map(allDates.map((d, idx) => [d, idx])),
    [allDates]
  );

  // Replay left-to-right entrance animation on visit, date-range, series, or data changes
  // (hovering/inspecting a point never restarts the animation).
  const seriesSignature = useMemo(
    () =>
      series
        .map((s) => {
          const first = s.points[0];
          const last = s.points[s.points.length - 1];
          return `${s.id}:${s.points.length}:${first?.date ?? ''}:${last?.date ?? ''}:${last?.plottedValue ?? ''}`;
        })
        .join('|'),
    [series]
  );

  if (allDates.length === 0 || series.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-bg p-8 text-center text-sm text-muted">
        No data points in this date range.
      </div>
    );
  }

  const width = Math.max(620, allDates.length * 26);
  const height = 320;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForDate = (date: string) => {
    if (allDates.length <= 1) return padLeft + plotW / 2;
    const idx = dateIndexMap.get(date) ?? 0;
    return padLeft + (idx / (allDates.length - 1)) * plotW;
  };

  const yForValue = (val: number) => {
    const span = maxY - minY || 10;
    return padTop + ((maxY - val) / span) * plotH;
  };

  const xLabelStep = Math.max(1, Math.ceil(allDates.length / 8));
  const activeInspectDate =
    hoveredDate && allDates.includes(hoveredDate)
      ? hoveredDate
      : highlightDate && allDates.includes(highlightDate)
        ? highlightDate
        : allDates[allDates.length - 1];

  const chartAnimKey = `${animationKey ?? 'mount'}-${highlightDate ?? ''}-${seriesSignature}`;

  return (
    <div className="space-y-3">
      {/* Series Legend showing both color AND line style */}
      <div className="flex flex-wrap items-center gap-3">
        {series.map((s, idx) => {
          const st = SERIES_STYLES[idx % SERIES_STYLES.length];
          return (
            <div
              key={s.id}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs"
            >
              <svg width="28" height="10" viewBox="0 0 28 10" aria-hidden="true">
                <line
                  x1="1"
                  y1="5"
                  x2="27"
                  y2="5"
                  stroke={st.color}
                  strokeWidth="2.5"
                  strokeDasharray={st.dash}
                />
              </svg>
              <span className="font-semibold text-text">{s.label}</span>
              <span className="text-muted">({st.dashLabel})</span>
            </div>
          );
        })}
      </div>

      {/* Scrollable Responsive SVG Chart */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-bg p-3">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="DRT performance line chart"
          className="block max-w-none"
        >
          {/* Horizontal gridlines at Y ticks */}
          {ticks.map((tick) => {
            const y = yForValue(tick);
            const isZeroLine = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isZeroLine ? 'var(--drt-chart-zero)' : 'var(--drt-chart-grid)'}
                  strokeWidth={isZeroLine ? 1.5 : 1}
                  strokeDasharray={isZeroLine ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--drt-muted)"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X-axis ticks */}
          {allDates.map((d, idx) => {
            if (idx % xLabelStep !== 0 && idx !== allDates.length - 1 && d !== highlightDate) {
              return null;
            }
            const x = xForDate(d);
            return (
              <text
                key={d}
                x={x}
                y={height - 14}
                textAnchor="middle"
                fontSize="10.5"
                fill={d === highlightDate ? 'var(--drt-primary)' : 'var(--drt-muted)'}
                fontWeight={d === highlightDate ? '700' : '400'}
              >
                {formatDateShort(d)}
              </text>
            );
          })}

          {/* Highlighted / inspected vertical cursor */}
          {activeInspectDate && (
            <line
              x1={xForDate(activeInspectDate)}
              y1={padTop}
              x2={xForDate(activeInspectDate)}
              y2={height - padBottom}
              stroke="var(--drt-border)"
              strokeDasharray="4 4"
            />
          )}

          {/* Plotted series polylines & accessible point markers */}
          <g key={chartAnimKey} className="drt-line-reveal">
            {series.map((s, sIdx) => {
              const st = SERIES_STYLES[sIdx % SERIES_STYLES.length];
              const pathD = s.points
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xForDate(pt.date)} ${yForValue(pt.plottedValue)}`)
                .join(' ');
              const maxPtIdx = Math.max(1, s.points.length - 1);

              return (
                <g key={s.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={st.color}
                    strokeWidth="2.5"
                    strokeDasharray={st.dash}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {s.points.map((pt, ptIdx) => {
                    const cx = xForDate(pt.date);
                    const cy = yForValue(pt.plottedValue);
                    const isFocused = pt.date === activeInspectDate;
                    const pointKey = `${s.id}-${pt.date}`;
                    const isKeyboardFocused = focusedPoint === pointKey;
                    const r = isFocused ? 5.5 : 3.5;
                    const pointDelay = Math.round((ptIdx / maxPtIdx) * 1050);
                    const pointAriaLabel = `${s.label} on ${formatDateShort(pt.date)}: plotted ${formatDisplayNumber(pt.plottedValue)}, raw ${formatDisplayNumber(pt.rawValue)} marks${pt.isUnfinishedDay ? ', today unfinished' : ''}`;

                    return (
                      <g
                        key={pointKey}
                        role="button"
                        tabIndex={0}
                        aria-label={pointAriaLabel}
                        onMouseEnter={() => setHoveredDate(pt.date)}
                        onClick={() => setHoveredDate(pt.date)}
                        onFocus={() => {
                          setHoveredDate(pt.date);
                          setFocusedPoint(pointKey);
                        }}
                        onBlur={() => setFocusedPoint((prev) => (prev === pointKey ? null : prev))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setHoveredDate(pt.date);
                          }
                        }}
                        style={{ animationDelay: `${pointDelay}ms` }}
                        className="drt-point-reveal cursor-pointer focus:outline-none"
                      >
                        {isKeyboardFocused && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r + 5}
                            fill="none"
                            stroke="var(--drt-primary)"
                            strokeWidth="2"
                            opacity="0.9"
                          />
                        )}
                        {st.shape === 'square' ? (
                          <rect
                            x={cx - r}
                            y={cy - r}
                            width={r * 2}
                            height={r * 2}
                            fill={st.color}
                            stroke="var(--drt-bg)"
                            strokeWidth="1.5"
                          />
                        ) : st.shape === 'diamond' ? (
                          <polygon
                            points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`}
                            fill={st.color}
                            stroke="var(--drt-bg)"
                            strokeWidth="1.5"
                          />
                        ) : st.shape === 'triangle' ? (
                          <polygon
                            points={`${cx},${cy - r - 1} ${cx + r + 1},${cy + r} ${cx - r - 1},${cy + r}`}
                            fill={st.color}
                            stroke="var(--drt-bg)"
                            strokeWidth="1.5"
                          />
                        ) : (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r}
                            fill={st.color}
                            stroke="var(--drt-bg)"
                            strokeWidth="1.5"
                          />
                        )}
                        {/* Invisible generous hit target for touch & click */}
                        <circle cx={cx} cy={cy} r={12} fill="transparent" />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Selected / Hovered Date Readout */}
      {activeInspectDate && (
        <div
          aria-live="polite"
          className="rounded-xl border border-border bg-surface px-4 py-3 text-xs flex flex-wrap items-center gap-4"
        >
          <span className="font-bold text-text">{formatDateShort(activeInspectDate)}</span>
          {series.map((s, idx) => {
            const pt = s.points.find((p) => p.date === activeInspectDate);
            if (!pt) return null;
            const st = SERIES_STYLES[idx % SERIES_STYLES.length];
            return (
              <span key={s.id} className="inline-flex items-center gap-1.5 text-text">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: st.color }}
                />
                <strong>{s.label}:</strong> Plotted {formatDisplayNumber(pt.plottedValue)} (Raw{' '}
                {formatDisplayNumber(pt.rawValue)} marks
                {pt.isUnfinishedDay ? ', today unfinished' : ''})
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
});
