import React from 'react';

interface CircularGaugeProps {
  value: number;
  min: number;
  max: number;
  strokeColor: string;
  trackColor: string;
  unit?: string;
  displayValue: string;
  subLabel?: string;
  size?: number;
  strokeWidth?: number;
  arcAngle?: number; // 270 for open gauge, 360 for closed donut
  showTicks?: boolean;
}

export const CircularGauge: React.FC<CircularGaugeProps> = ({
  value,
  min,
  max,
  strokeColor,
  trackColor,
  unit,
  displayValue,
  subLabel,
  size = 94,
  strokeWidth = 7.5,
  arcAngle = 270,
  showTicks = false,
}) => {
  const clamped = Math.max(min, Math.min(max, value));
  const pct = (clamped - min) / (max - min || 1);

  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth) / 2 - 2;
  const circumference = 2 * Math.PI * r;
  const arcLength = circumference * (arcAngle / 360);
  const dashOffset = arcLength * (1 - pct);
  const rotation = arcAngle === 360 ? -90 : -90 - arcAngle / 2 + 180;

  const tickCount = 12;
  const ticks = showTicks
    ? Array.from({ length: tickCount + 1 }).map((_, idx) => {
        const frac = idx / tickCount;
        const deg = rotation + frac * arcAngle;
        const rad = (deg * Math.PI) / 180;
        const innerR = r - strokeWidth * 0.8;
        const outerR = r - strokeWidth * 0.54;
        return (
          <line
            key={idx}
            x1={cx + Math.cos(rad) * innerR}
            y1={cy + Math.sin(rad) * innerR}
            x2={cx + Math.cos(rad) * outerR}
            y2={cy + Math.sin(rad) * outerR}
            stroke="currentColor"
            strokeOpacity={idx % 3 === 0 ? 0.25 : 0.12}
            strokeWidth={1}
          />
        );
      })
    : null;

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible text-slate-500 dark:text-slate-400"
      >
        <g transform={`rotate(${rotation} ${cx} ${cy})`}>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={trackColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="butt"
          />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="butt"
            style={{
              transition:
                'stroke-dashoffset 280ms ease-out, stroke 300ms ease',
            }}
          />
        </g>
        {ticks}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="font-mono tabular-nums font-bold leading-none text-slate-900 dark:text-white text-[18px] tracking-tight">
          {displayValue}
        </span>
        {unit && (
          <span className="font-mono text-[8.5px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
            {unit}
          </span>
        )}
        {subLabel && (
          <span className="font-mono tabular-nums text-[8px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 leading-none">
            {subLabel}
          </span>
        )}
      </div>
    </div>
  );
};
