import { formatDisplayNumber } from '../../lib/rules/calculations';

interface CircularProgressProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  subtitle?: string;
}

export function CircularProgress({
  percentage,
  size = 156,
  strokeWidth = 14,
  label,
  subtitle
}: CircularProgressProps) {
  const safePct = Number.isFinite(percentage) ? Math.max(0, percentage) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const baseFillRatio = Math.min(safePct, 100) / 100;
  const baseDashOffset = circumference * (1 - baseFillRatio);

  // When completion exceeds 100%, render an inner secondary overflow arc up to 200%+
  const overflowPct = safePct > 100 ? Math.min(safePct - 100, 100) : 0;
  const innerRadius = Math.max(8, radius - strokeWidth * 0.85);
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerDashOffset = innerCircumference * (1 - overflowPct / 100);

  const formatted = `${formatDisplayNumber(safePct)}%`;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label ? `${label}: ` : ''}${formatted}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--drt-surface-2)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--drt-primary)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={baseDashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
        {overflowPct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={innerRadius}
            fill="none"
            stroke="var(--drt-secondary)"
            strokeWidth={Math.max(4, strokeWidth * 0.45)}
            strokeLinecap="round"
            strokeDasharray={innerCircumference}
            strokeDashoffset={innerDashOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span
          className="font-bold tracking-tight text-text"
          style={{ fontSize: size >= 140 ? '1.5rem' : '0.95rem' }}
        >
          {formatted}
        </span>
        {subtitle && (
          <span className="mt-0.5 text-xs font-medium text-muted leading-tight">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
