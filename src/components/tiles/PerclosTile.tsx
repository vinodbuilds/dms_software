import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import type { PerclosTelemetry, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';

interface PerclosTileProps {
  data: PerclosTelemetry;
  status: TileStatus;
}

export const PerclosTile: React.FC<PerclosTileProps> = ({ data, status }) => {
  const theme = TILE_STYLE_MAP[status];
  const [audioEnabled, setAudioEnabled] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const toggleAudio = () => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next && !audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      if (next && audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      return next;
    });
  };

  // Optional Web Audio API drowsiness alert beep
  useEffect(() => {
    if (!audioEnabled || status === 'safe') return;

    const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = status === 'critical' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    };

    const emitAlert = () => {
      if (status === 'critical') {
        playTone(980, 0, 0.14, 0.05);
        playTone(980, 0.2, 0.14, 0.05);
        playTone(1180, 0.4, 0.2, 0.06);
      } else {
        playTone(640, 0, 0.16, 0.035);
        playTone(520, 0.22, 0.18, 0.03);
      }
    };

    emitAlert();
    const period = status === 'critical' ? 1800 : 3600;
    const id = window.setInterval(emitAlert, period);
    return () => window.clearInterval(id);
  }, [audioEnabled, status]);

  // Semicircle arc math (180 degrees)
  const clamped = Math.max(0, Math.min(100, data.percentage));
  const w = 224;
  const h = 126;
  const cx = w / 2;
  const cy = 110;
  const r = 80;
  const halfCirc = Math.PI * r;
  const dashOffset = halfCirc * (1 - clamped / 100);

  const badgeText =
    status === 'critical' ? 'SLEEP RISK' : status === 'warning' ? 'DROWSY' : 'ALERT';

  const eyeColor =
    data.eyeState === 'Closed'
      ? 'text-[#b22828] dark:text-[#fc8181]'
      : data.eyeState === 'Closing'
      ? 'text-[#975a16] dark:text-[#ecc94b]'
      : 'text-[#1f8a5b] dark:text-[#48bb78]';

  return (
    <TileShell
      status={status}
      icon={<Eye className="w-4 h-4" strokeWidth={2.2} />}
      title="PERCLOS · Drowsiness"
      subtitle="Eyelid Closure Index · <30% Safe"
      badgeText={badgeText}
      headerRight={
        <button
          type="button"
          onClick={toggleAudio}
          title={audioEnabled ? 'Mute drowsiness audio alert' : 'Enable drowsiness audio alert'}
          aria-label="Toggle audio alert"
          className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            audioEnabled
              ? 'bg-[#d4b64c]/20 border-[#d4b64c]/55 text-[#8f6e10] dark:text-[#f0da84]'
              : 'bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-700 dark:bg-white/[0.06] dark:border-white/10 dark:text-slate-400'
          }`}
        >
          {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
      }
    >
      <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5">
        {/* Clean Rounded Semicircle Arc Gauge */}
        <div className="relative flex flex-col items-center justify-center shrink-0">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="w-full max-w-[196px] h-auto overflow-visible text-slate-500 dark:text-slate-300"
          >
            {/* Threshold marker ticks (30% and 60%) */}
            {[30, 60].map((mark) => {
              const angle = Math.PI - (mark / 100) * Math.PI;
              const x1 = cx + Math.cos(angle) * (r - 13);
              const y1 = cy - Math.sin(angle) * (r - 13);
              const x2 = cx + Math.cos(angle) * (r + 9);
              const y2 = cy - Math.sin(angle) * (r + 9);
              return (
                <line
                  key={mark}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="currentColor"
                  strokeOpacity={0.35}
                  strokeDasharray="2 2"
                  strokeWidth={1.2}
                />
              );
            })}

            {/* Track arc */}
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke={theme.track}
              strokeWidth={12}
              strokeLinecap="butt"
            />
            {/* Value arc */}
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke={theme.stroke}
              strokeWidth={12}
              strokeLinecap="butt"
              strokeDasharray={halfCirc}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 280ms ease-out, stroke 300ms ease',
              }}
            />
            {/* Endpoint labels */}
            <text x={cx - r} y={cy + 14} textAnchor="middle" className="fill-current opacity-60 font-mono text-[9px]">
              0%
            </text>
            <text x={cx} y={13} textAnchor="middle" className="fill-current opacity-60 font-mono text-[9px]">
              50%
            </text>
            <text x={cx + r} y={cy + 14} textAnchor="middle" className="fill-current opacity-60 font-mono text-[9px]">
              100%
            </text>
          </svg>

          <div className="absolute bottom-1.5 flex flex-col items-center pointer-events-none">
            <span className="font-mono tabular-nums text-[25px] font-bold leading-none text-slate-800 dark:text-white tracking-tight">
              {data.percentage}
              <span className="text-sm font-semibold text-slate-400 ml-0.5">%</span>
            </span>
            <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-slate-400 mt-0.5">
              Sleep Risk Index
            </span>
          </div>
        </div>

        {/* Side-by-side compact stat readouts */}
        <div className="grid grid-cols-3 gap-1.5 shrink-0">
          <div className={`px-2 py-1 rounded-md border text-center ${theme.subtleBg}`}>
            <p className="font-mono text-[8.5px] uppercase tracking-wider text-slate-400">
              Eye State
            </p>
            <p className={`font-mono text-[12px] font-bold mt-0.5 leading-tight ${eyeColor}`}>
              {data.eyeState}
            </p>
          </div>
          <div className={`px-2 py-1 rounded-md border text-center ${theme.subtleBg}`}>
            <p className="font-mono text-[8.5px] uppercase tracking-wider text-slate-400">
              Blink Rate
            </p>
            <p className="font-mono tabular-nums text-[12px] font-bold text-slate-800 dark:text-white mt-0.5 leading-tight">
              {data.blinkRate}
              <span className="text-[9px] font-medium text-slate-400 ml-0.5">bpm</span>
            </p>
          </div>
          <div className={`px-2 py-1 rounded-md border text-center ${theme.subtleBg}`}>
            <p className="font-mono text-[8.5px] uppercase tracking-wider text-slate-400">
              Microsleeps
            </p>
            <p
              className={`font-mono tabular-nums text-[12px] font-bold mt-0.5 leading-tight ${
                data.microsleeps > 0 ? 'text-[#c4453a] dark:text-[#f08b82]' : 'text-slate-800 dark:text-white'
              }`}
            >
              {data.microsleeps}
            </p>
          </div>
        </div>

        {/* Dynamic Alert Banner */}
        {status === 'critical' ? (
          <div className="shrink-0 flex items-center gap-2 px-2.5 py-1 rounded border border-[#e8b4b4] bg-[#fdf0f0] text-[#9b2222] dark:border-[#c53030]/45 dark:bg-[#c53030]/18 dark:text-[#feb2b2]">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-[#c53030] dark:text-[#fc8181]" />
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider truncate">
              CRITICAL: Prolonged Eye Closure — Pull Over
            </span>
          </div>
        ) : status === 'warning' ? (
          <div className="shrink-0 flex items-center gap-2 px-2.5 py-1 rounded border border-[#ebd08c] bg-[#fef7e6] text-[#8c5a12] dark:border-[#b7791f]/45 dark:bg-[#b7791f]/18 dark:text-[#f6d57a]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#b7791f] dark:text-[#ecc94b]" />
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider truncate">
              Fatigue Warning: Elevated Blink Duration
            </span>
          </div>
        ) : (
          <div className={`shrink-0 flex items-center justify-between px-2.5 py-1 rounded border ${theme.subtleBg}`}>
            <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[#1f8a5b] dark:text-[#68d391]">
              Attentive · Gaze Steady
            </span>
            <span className="font-mono text-[9px] text-slate-400">
              Audio: {audioEnabled ? 'ARMED' : 'MUTED'}
            </span>
          </div>
        )}
      </div>
    </TileShell>
  );
};
