import React, { useMemo, useState } from 'react';
import { Thermometer } from 'lucide-react';
import type { ThermalTelemetry, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';
import { CircularGauge } from '../CircularGauge';

interface ThermalTileProps {
  data: ThermalTelemetry;
  status: TileStatus;
}

interface ZoneReading {
  key: string;
  label: string;
  fullName: string;
  temp: number;
}

function zoneBarColor(tempC: number): string {
  const t = Math.round(tempC * 10) / 10;
  if (t < 35.5) return '#2b6cb0';
  if (t > 38.0) return '#c53030';
  if (t >= 37.4) return '#b7791f';
  return '#1f8a5b';
}

function avgCells(matrix: number[][], coords: Array<[number, number]>, fallback: number): number {
  let sum = 0;
  let count = 0;
  for (const [r, c] of coords) {
    const v = matrix?.[r]?.[c];
    if (typeof v === 'number' && Number.isFinite(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? Math.round((sum / count) * 10) / 10 : fallback;
}

export const ThermalTile: React.FC<ThermalTileProps> = ({ data, status }) => {
  const theme = TILE_STYLE_MAP[status];
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const badgeText =
    status === 'low'
      ? 'LOW TEMP'
      : status === 'critical'
      ? 'HIGH TEMP'
      : status === 'warning'
      ? 'ELEVATED'
      : 'NORMAL';

  // Derive 7 anatomical facial zone averages from the sensor matrix, normalized to skin temp
  const zones = useMemo<ZoneReading[]>(() => {
    const m = data.matrix;
    const base = data.driverTemp;
    const rawCore = avgCells(m, [[2, 3], [2, 4]], base);
    const shift = base - rawCore; // anchor inner canthus to reported driverTemp

    const norm = (val: number) => Math.round((val + shift) * 10) / 10;

    return [
      { key: 'fh', label: 'FH', fullName: 'Forehead', temp: norm(avgCells(m, [[1, 3], [1, 4]], base - 0.5)) },
      { key: 'cl', label: 'EC-L', fullName: 'Inner Canthus L', temp: norm(avgCells(m, [[2, 2], [2, 3]], base)) },
      { key: 'cr', label: 'EC-R', fullName: 'Inner Canthus R', temp: norm(avgCells(m, [[2, 4], [2, 5]], base)) },
      { key: 'ns', label: 'NS', fullName: 'Nasal Bridge', temp: norm(avgCells(m, [[3, 3], [3, 4]], base - 0.6)) },
      { key: 'ck', label: 'CK', fullName: 'Cheeks Avg', temp: norm(avgCells(m, [[3, 2], [3, 5]], base - 1.1)) },
      { key: 'mt', label: 'MT', fullName: 'Perioral / Mouth', temp: norm(avgCells(m, [[4, 3], [4, 4]], base - 0.9)) },
      { key: 'nk', label: 'NK', fullName: 'Neck Core', temp: norm(avgCells(m, [[5, 3], [5, 4]], base - 0.3)) },
    ];
  }, [data.matrix, data.driverTemp]);

  // Fixed engineering Y-axis range that stays legible across Low / Normal / High scenarios
  const minY = 32.0;
  const maxY = 40.0;
  const yTicks = [32, 34, 36, 38, 40];

  const toPct = (temp: number) =>
    Math.max(4, Math.min(100, ((temp - minY) / (maxY - minY)) * 100));

  const lowLinePct = ((35.5 - minY) / (maxY - minY)) * 100;
  const highLinePct = ((37.3 - minY) / (maxY - minY)) * 100;

  return (
    <TileShell
      status={status}
      icon={<Thermometer className="w-4 h-4" strokeWidth={2} />}
      title="Thermal · Skin Temp"
      subtitle="IR-THERM 7-Zone Profile · 35.5–37.3 °C"
      badgeText={badgeText}
    >
      <div className="flex-1 min-h-0 flex items-stretch gap-3">
        {/* Left column: Gauge + Ambient box */}
        <div className="flex flex-col items-center justify-center shrink-0 gap-2 w-[108px]">
          <CircularGauge
            value={data.driverTemp}
            min={33.0}
            max={40.0}
            strokeColor={theme.stroke}
            trackColor={theme.track}
            displayValue={data.driverTemp.toFixed(1)}
            unit="°C SKIN"
            size={96}
            strokeWidth={7.5}
            arcAngle={270}
            showTicks={false}
          />

          <div className={`w-full px-2 py-1.5 rounded border text-center ${theme.subtleBg}`}>
            <p className="font-mono text-[8.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cabin Ambient
            </p>
            <p className="font-mono tabular-nums text-[13px] font-bold text-slate-900 dark:text-white leading-tight mt-0.5">
              {data.cabinTemp.toFixed(1)} <span className="text-[9.5px] font-medium text-slate-500">°C</span>
            </p>
          </div>
        </div>

        {/* Right column: Clean Engineering Bar Graph */}
        <div className={`flex-1 min-w-0 rounded border px-2.5 pt-2 pb-1.5 flex flex-col ${theme.subtleBg}`}>
          <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
            <span className="font-mono text-[8.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Zone Temp (°C)
            </span>
            <span className="font-mono text-[8.5px] tabular-nums text-slate-500 dark:text-slate-400">
              {hoveredIdx !== null
                ? `${zones[hoveredIdx].fullName}: ${zones[hoveredIdx].temp.toFixed(1)}°C`
                : 'Ref: 35.5 / 37.3°C'}
            </span>
          </div>

          <div className="flex-1 min-h-[100px] flex items-stretch gap-1.5">
            {/* Y-Axis Labels */}
            <div className="flex flex-col justify-between pb-4 pr-0.5 text-right font-mono tabular-nums text-[8px] text-slate-400 dark:text-slate-500 shrink-0 select-none">
              {[...yTicks].reverse().map((tick) => (
                <span key={tick} className="leading-none">
                  {tick}°
                </span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="relative flex-1 border-l border-b border-slate-300 dark:border-slate-600/70">
                {/* Horizontal gridlines */}
                {yTicks.map((tick) => {
                  const pct = ((tick - minY) / (maxY - minY)) * 100;
                  return (
                    <div
                      key={tick}
                      className="pointer-events-none absolute inset-x-0 border-t border-slate-200/80 dark:border-white/[0.06]"
                      style={{ bottom: `${pct}%` }}
                    />
                  );
                })}

                {/* Dashed Low threshold (35.5°C) */}
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#2b6cb0]/55"
                  style={{ bottom: `${lowLinePct}%` }}
                />
                {/* Dashed High normal threshold (37.3°C) */}
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#b7791f]/65"
                  style={{ bottom: `${highLinePct}%` }}
                />

                {/* Vertical Bars */}
                <div className="absolute inset-0 flex items-end justify-around gap-1 px-1">
                  {zones.map((z, idx) => {
                    const heightPct = toPct(z.temp);
                    const color = zoneBarColor(z.temp);
                    const isHovered = hoveredIdx === idx;
                    return (
                      <div
                        key={z.key}
                        className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      >
                        <span
                          className={`font-mono tabular-nums text-[8px] font-semibold mb-0.5 leading-none transition-colors ${
                            isHovered
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {z.temp.toFixed(1)}
                        </span>
                        <div
                          className="w-full max-w-[22px] rounded-t-[2px] transition-all duration-300"
                          style={{
                            height: `${Math.min(88, heightPct)}%`,
                            backgroundColor: color,
                            opacity: hoveredIdx === null || isHovered ? 0.92 : 0.45,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Zone Labels */}
              <div className="flex items-center justify-around gap-1 px-1 pt-1 shrink-0">
                {zones.map((z, idx) => (
                  <span
                    key={z.key}
                    className={`flex-1 text-center font-mono text-[8px] leading-none truncate ${
                      hoveredIdx === idx
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {z.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </TileShell>
  );
};
