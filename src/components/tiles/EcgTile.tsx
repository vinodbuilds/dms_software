import React from 'react';
import { HeartPulse } from 'lucide-react';
import type { EcgTelemetry, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';
import { CircularGauge } from '../CircularGauge';
import { WaveformCanvas } from '../WaveformCanvas';

interface EcgTileProps {
  data: EcgTelemetry;
  status: TileStatus;
  bufferRef: React.MutableRefObject<Float32Array>;
  writeIdxRef: React.MutableRefObject<number>;
  isDark: boolean;
}

export const EcgTile: React.FC<EcgTileProps> = ({
  data,
  status,
  bufferRef,
  writeIdxRef,
  isDark,
}) => {
  const theme = TILE_STYLE_MAP[status];
  const badgeText =
    status === 'critical'
      ? data.bpm > 115
        ? 'TACHYCARDIA'
        : 'BRADYCARDIA'
      : status === 'warning'
      ? data.bpm > 100
        ? 'ELEVATED'
        : 'LOW HR'
      : 'SINUS NORM';

  return (
    <TileShell
      status={status}
      icon={<HeartPulse className="w-4 h-4" strokeWidth={2.2} />}
      title="ECG · Heart Rate"
      subtitle="Lead II Biopotential · 60–100 BPM"
      badgeText={badgeText}
    >
      {/* Top half: Gauge + side readouts */}
      <div className="flex items-center justify-between gap-3 shrink-0 mb-2">
        <CircularGauge
          value={data.bpm}
          min={35}
          max={160}
          strokeColor={theme.stroke}
          trackColor={theme.track}
          displayValue={String(data.bpm)}
          unit="BPM"
          subLabel="ECG"
          size={92}
          strokeWidth={8.5}
          arcAngle={360}
          showTicks={false}
        />

        <div className="flex-1 grid grid-cols-1 gap-1.5 min-w-0">
          <div className={`px-2.5 py-1.5 rounded-md border flex items-baseline justify-between gap-2 ${theme.subtleBg}`}>
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-300 truncate">
              HRV <span className="font-mono text-[9px] opacity-75">(RMSSD)</span>
            </span>
            <span className="font-mono tabular-nums text-[15px] font-bold text-slate-800 dark:text-white leading-none">
              {data.hrv}
              <span className="text-[9.5px] font-medium text-slate-400 ml-1">ms</span>
            </span>
          </div>

          <div className={`px-2.5 py-1.5 rounded-md border ${theme.subtleBg}`}>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-300">
                Signal Quality
              </span>
              <span className="font-mono tabular-nums text-[15px] font-bold text-slate-800 dark:text-white leading-none">
                {data.signalQuality}
                <span className="text-[9.5px] font-medium text-slate-400 ml-0.5">%</span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(0, Math.min(100, data.signalQuality))}%`,
                  backgroundColor: theme.stroke,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom half: 60fps ECG oscilloscope */}
      <div className="flex-1 min-h-[60px]">
        <WaveformCanvas
          bufferRef={bufferRef}
          writeIdxRef={writeIdxRef}
          strokeColor={theme.waveform}
          isDark={isDark}
          gain={0.78}
          baselineOffset={0.14}
          labelLeft="LEAD II · 25 mm/s"
          labelRight="10 mm/mV"
        />
      </div>
    </TileShell>
  );
};
