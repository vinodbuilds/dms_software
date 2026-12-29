import React from 'react';
import type { TileStatus } from '../types/telemetry';
import { TILE_STYLE_MAP } from '../utils/thresholds';

interface TileShellProps {
  status: TileStatus;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badgeText?: string;
  headerRight?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const TileShell: React.FC<TileShellProps> = ({
  status,
  icon,
  title,
  subtitle,
  badgeText,
  headerRight,
  className = '',
  children,
}) => {
  const theme = TILE_STYLE_MAP[status];
  const label = badgeText ?? theme.label;

  return (
    <section
      className={`relative flex flex-col min-h-[245px] lg:min-h-0 h-full rounded-md border overflow-hidden transition-colors duration-300 ${theme.container} ${className}`}
    >
      {/* Clean 2px top status line */}
      <div className={`h-[2px] w-full shrink-0 ${theme.topAccent}`} />

      <div className="flex-1 min-h-0 flex flex-col px-3 pt-2 pb-2.5">
        <div className={`flex items-center justify-between gap-2 pb-1.5 mb-2 border-b shrink-0 ${theme.divider}`}>
          <div className="flex items-center gap-2 min-w-0">
            <div className={`shrink-0 ${theme.accentText}`}>{icon}</div>
            <div className="min-w-0 leading-tight">
              <h2 className="text-[12px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {title}
              </h2>
              <p className="font-mono text-[9px] text-slate-400 dark:text-slate-500 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerRight}
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[8.5px] font-semibold uppercase tracking-wider whitespace-nowrap ${theme.badge}`}
            >
              {label}
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col">{children}</div>
      </div>
    </section>
  );
};
