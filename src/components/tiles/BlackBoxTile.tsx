import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Pause,
  Play,
} from 'lucide-react';
import type { BlackBoxTelemetry, TelemetryEvent, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';
import { CircularGauge } from '../CircularGauge';

interface BlackBoxTileProps {
  data: BlackBoxTelemetry;
  status: TileStatus;
  events: TelemetryEvent[];
  recordedCount: number;
  onToggleRecording: () => void;
  onExportCSV: () => void;
  onExportJSON: () => void;
}

export const BlackBoxTile: React.FC<BlackBoxTileProps> = ({
  data,
  status,
  events,
  recordedCount,
  onToggleRecording,
  onExportCSV,
  onExportJSON,
}) => {
  const theme = TILE_STYLE_MAP[status];
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const usedPct = data.storageTotalGB > 0 ? (data.storageUsedGB / data.storageTotalGB) * 100 : 0;

  const badgeText = !data.connected
    ? 'DISCONNECTED'
    : data.recording
    ? 'ONLINE & LOGGING'
    : 'STANDBY';

  const recentEvents = events.slice(0, 3);

  const sevDot = (sev: TelemetryEvent['severity']) => {
    if (sev === 'critical') return 'bg-[#c53030]';
    if (sev === 'warning') return 'bg-[#b7791f]';
    if (sev === 'safe') return 'bg-[#1f8a5b]';
    return 'bg-[#2b6cb0]';
  };

  return (
    <TileShell
      status={status}
      icon={<HardDrive className="w-4 h-4" strokeWidth={2.2} />}
      title="Automotive Black Box"
      subtitle="Event Data Recorder · Encrypted Loop"
      badgeText={badgeText}
    >
      <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5">
        {/* Top section: Storage ring + connection / write rate */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <CircularGauge
            value={usedPct}
            min={0}
            max={100}
            strokeColor={theme.stroke}
            trackColor={theme.track}
            displayValue={data.storageUsedGB.toFixed(1)}
            unit={`/ ${data.storageTotalGB} GB`}
            subLabel={`${usedPct.toFixed(0)}% USED`}
            size={92}
            strokeWidth={8.5}
            arcAngle={360}
            showTicks={false}
          />

          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className={`px-2.5 py-1.5 rounded-md border flex items-center justify-between gap-2 ${theme.subtleBg}`}>
              <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-500 dark:text-slate-300">
                <span
                  className={`w-2 h-2 rounded-full ${
                    status === 'safe'
                      ? 'bg-[#1f8a5b]'
                      : status === 'warning'
                      ? 'bg-[#b7791f]'
                      : 'bg-[#c53030]'
                  }`}
                />
                Write Speed
              </span>
              <span className="font-mono tabular-nums text-[14px] font-bold text-slate-800 dark:text-white leading-none">
                {data.writeRateKBps}
                <span className="text-[9px] font-medium text-slate-400 ml-1">KB/s</span>
              </span>
            </div>

            <div className={`px-2.5 py-1.5 rounded-md border flex items-center justify-between gap-2 ${theme.subtleBg}`}>
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-300">
                Buffered Frames
              </span>
              <span className="font-mono tabular-nums text-[14px] font-bold text-slate-800 dark:text-white leading-none">
                {recordedCount.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Middle: Compact 3-line Recent Events Log */}
        <div className={`flex-1 min-h-[60px] rounded-md border px-2.5 py-1.5 flex flex-col justify-center ${theme.subtleBg}`}>
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Recent Events
            </span>
            <span className="font-mono text-[8.5px] text-slate-400">
              LIVE LOG
            </span>
          </div>
          <div className="space-y-1">
            {recentEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center gap-1.5 text-[10px] leading-tight min-w-0"
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sevDot(ev.severity)}`} />
                <span className="font-mono tabular-nums text-[9px] text-slate-400 shrink-0">
                  {ev.timestamp}
                </span>
                <span className="font-mono text-[8.5px] font-bold uppercase px-1 rounded bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 shrink-0">
                  {ev.source}
                </span>
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  {ev.message}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom: Action buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleRecording}
            disabled={!data.connected}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              data.recording
                ? 'bg-[#fdf0f0] text-[#9b2222] border-[#e8b4b4] hover:bg-[#fbe3e3] dark:bg-[#c53030]/18 dark:text-[#feb2b2] dark:border-[#c53030]/45'
                : 'bg-[#1f8a5b] text-white border-[#1a734b] hover:bg-[#19754d]'
            }`}
          >
            {data.recording ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Stop Recording
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Start Recording
              </>
            )}
          </button>

          {/* Export CSV/JSON Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-white/20 bg-white dark:bg-white/[0.08] hover:bg-slate-50 dark:hover:bg-white/[0.14] text-[11px] font-semibold text-slate-700 dark:text-white transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#3f5195] dark:text-[#9eaef0]" />
              Export
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 bottom-full mb-1.5 w-40 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#131a24] shadow-xl overflow-hidden z-30">
                <button
                  type="button"
                  onClick={() => {
                    onExportCSV();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[11.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Export CSV (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportJSON();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left text-[11.5px] font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 border-t border-slate-200 dark:border-white/10 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Export JSON (.json)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </TileShell>
  );
};
