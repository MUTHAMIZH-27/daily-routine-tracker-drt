export { DrtLogo } from './DrtLogo';

interface LogoLoaderProps {
  message?: string;
}

/**
 * Full-screen startup & auth loader using the exact geometry and colors of
 * public/icons/icon.svg.
 *
 * Exact sequential entrance:
 *   1. Neon-green arc draws smoothly to its exact final logo position (0-850ms)
 *   2. White tick mark draws progressively (850-1270ms)
 *   3. "DRT" title smoothly reveals beneath the logo (1270-1690ms)
 */
export function LogoLoader({
  message = 'Loading your Daily Routine Tracker...'
}: LogoLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-50 flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-text"
    >
      <div className="drt-logo-loader-shell">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          width={96}
          height={96}
          style={{
            width: '96px',
            height: '96px',
            display: 'block',
            flexShrink: 0,
            opacity: 1,
            visibility: 'visible',
            borderRadius: '21px'
          }}
          className="drt-logo-loader-svg h-24 w-24 shadow-lg"
          aria-hidden="true"
        >
          <rect width="512" height="512" rx="112" fill="#047857" />
          <circle
            cx="256"
            cy="256"
            r="154"
            fill="none"
            stroke="#E8F5EC"
            strokeOpacity="0.28"
            strokeWidth="34"
            className="drt-logo-track"
          />
          <circle
            cx="256"
            cy="256"
            r="154"
            fill="none"
            stroke="#39FF88"
            strokeWidth="34"
            strokeLinecap="round"
            strokeDasharray="740 968"
            transform="rotate(-90 256 256)"
            className="drt-logo-arc-seq"
          />
          <path
            d="M196 260l42 42 86-96"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="drt-logo-tick-seq"
          />
        </svg>
      </div>

      <div className="text-center space-y-1.5">
        <p className="drt-logo-title text-lg font-extrabold tracking-[0.28em] text-primary pl-[0.28em]">
          DRT
        </p>
        <p className="text-sm font-medium text-muted">{message}</p>
      </div>
    </div>
  );
}
