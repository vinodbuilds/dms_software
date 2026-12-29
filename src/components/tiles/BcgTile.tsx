import React from 'react';
import { Wind } from 'lucide-react';
import type { BcgTelemetry, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';
import { CircularGauge } from '../CircularGauge';
import { WaveformCanvas } from '../WaveformCanvas';

interface BcgTileProps {
  data: BcgTelemetry;
  status: TileStatus;
  bufferRef: React.MutableRefObject<Float32Array>;
  writeIdxRef: React.MutableRefObject<number>;
  isDark: boolean;
}

export const BcgTile: React.FC<BcgTileProps> = ({
  data,
  status,
  bufferRef,
  writeIdxRef,
  isDark,
}) => {
  const theme = TILE_STYLE_MAP[status];
  const badgeText =
    status === 'critical'
      ? data.respirationRate > 25
        ? 'HYPERVENT'
        : 'BRADYPNEA'
      : status === 'warning'
      ? 'IRREGULAR'
      : 'STEADY';

  const artifactBadge =
    data.motionArtifact === 'High'
      ? 'text-[#b22828] dark:text-[#fc8181]'
      : data.motionArtifact === 'Moderate'
      ? 'text-[#975a16] dark:text-[#ecc94b]'
      : 'text-[#1f8a5b] dark:text-[#48bb78]';

  return (
    <TileShell
      status={status}
      icon={<Wind className="w-4 h-4" strokeWidth={2.2} />}
      title="BCG · Respiration"
      subtitle="Seat Micro-Vibration · 12–20 RPM"
      badgeText={badgeText}
    >
      <div className="flex items-center justify-between gap-3 shrink-0 mb-2">
        <CircularGauge
          value={data.respirationRate}
          min={4}
          max={36}
          strokeColor={theme.stroke}
          trackColor={theme.track}
          displayValue={String(data.respirationRate)}
          unit="RPM"
          subLabel="RESP"
          size={92}
          strokeWidth={8.5}
          arcAngle={270}
          showTicks={false}
        />

        <div className="flex-1 grid grid-cols-1 gap-1.5 min-w-0">
          <div className={`px-2.5 py-1.5 rounded-md border flex items-baseline justify-between gap-2 ${theme.subtleBg}`}>
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-300 truncate">
              Seat Heart Rate
            </span>
            <span className="font-mono tabular-nums text-[15px] font-bold text-slate-800 dark:text-white leading-none">
              {data.bpm}
              <span className="text-[9.5px] font-medium text-slate-400 ml-1">BPM</span>
            </span>
          </div>

          <div className={`px-2.5 py-1.5 rounded-md border flex items-center justify-between gap-2 ${theme.subtleBg}`}>
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-300 truncate">
              Motion Artifact
            </span>
            <span className={`font-mono text-[11px] font-bold uppercase tracking-wider ${artifactBadge}`}>
              {data.motionArtifact}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-[60px]">
        <WaveformCanvas
          bufferRef={bufferRef}
          writeIdxRef={writeIdxRef}
          strokeColor={theme.waveform}
          isDark={isDark}
          gain={0.76}
          baselineOffset={0.02}
          labelLeft="PIEZO CH1 · BCG"
          labelRight="0.1–20 Hz"
        />
      </div>
    </TileShell>
  );
};
