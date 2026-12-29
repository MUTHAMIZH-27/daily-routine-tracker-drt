interface DrtLogoProps {
  size?: number;
  className?: string;
  decorative?: boolean;
}

/**
 * Pure static official DRT logo using the exact artwork and colors from
 * public/icons/icon.svg. Completely independent of LogoLoader animation CSS.
 */
export function DrtLogo({
  size = 64,
  className = '',
  decorative = false
}: DrtLogoProps) {
  const radius = Math.round((size * 112) / 512);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'block',
        flexShrink: 0,
        opacity: 1,
        visibility: 'visible',
        borderRadius: `${radius}px`
      }}
      className={`shadow-md ${className}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'DRT logo'}
      aria-hidden={decorative ? true : undefined}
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
      />
      <path
        d="M196 260l42 42 86-96"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
