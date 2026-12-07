import React, { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  className?: string;
  suffix?: string;
  prefix?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  decimals = 0,
  durationMs = 650,
  className = '',
  suffix = '',
  prefix = '',
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevValueRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevValueRef.current;
    const targetVal = Number.isFinite(value) ? value : 0;
    if (startVal === targetVal) {
      setDisplayValue(targetVal);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      prevValueRef.current = targetVal;
      setDisplayValue(targetVal);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Expo ease-out curve for crisp telemetry settling
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = startVal + (targetVal - startVal) * eased;
      setDisplayValue(current);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevValueRef.current = targetVal;
        setDisplayValue(targetVal);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      prevValueRef.current = targetVal;
    };
  }, [value, durationMs]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface RadarSweepEmblemProps {
  size?: number;
  activeScanning?: boolean;
  className?: string;
}

export const RadarSweepEmblem: React.FC<RadarSweepEmblemProps> = ({
  size = 20,
  activeScanning = false,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeOpacity="0.32"
        strokeWidth="1.5"
      />
      <circle
        cx="12"
        cy="12"
        r="5.25"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.25"
      />
      <g
        style={{ transformOrigin: '12px 12px' }}
        className={activeScanning ? 'mersad-radar-spin-fast' : 'mersad-radar-spin'}
      >
        <path
          d="M12 12L12 2.8A9.2 9.2 0 0 1 20.1 7.6Z"
          fill="currentColor"
          fillOpacity="0.28"
        />
        <line
          x1="12"
          y1="12"
          x2="12"
          y2="2.75"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </g>
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
};

export const AmbientKineticBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
    >
      <div className="absolute -top-40 start-[10%] w-[540px] h-[360px] rounded-full bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06] blur-[110px]" />
    </div>
  );
};
