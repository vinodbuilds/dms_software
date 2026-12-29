import React, { useEffect, useRef } from 'react';

interface WaveformCanvasProps {
  bufferRef: React.MutableRefObject<Float32Array>;
  writeIdxRef: React.MutableRefObject<number>;
  strokeColor: string;
  isDark: boolean;
  gain?: number; // vertical amplitude scale factor (0..1 of half-height)
  baselineOffset?: number; // vertical center shift (-0.2..0.2)
  labelLeft: string;
  labelRight: string;
}

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  bufferRef,
  writeIdxRef,
  strokeColor,
  isDark,
  gain = 0.72,
  baselineOffset = 0.08,
  labelLeft,
  labelRight,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeRef = useRef(strokeColor);
  strokeRef.current = strokeColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resize();
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    });
    ro.observe(canvas);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      if (w > 0 && h > 0) {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const buf = bufferRef.current;
        const len = buf.length;
        const head = writeIdxRef.current;
        const midY = h * (0.5 + baselineOffset);
        const amp = h * 0.5 * gain;

        // Subtle baseline rule
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.1)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Draw scrolling waveform with crisp vector stroke and slight phosphor glow
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
          const sampleIdx = (head + 1 + i) % len;
          const v = buf[sampleIdx];
          const x = (i / (len - 1)) * w;
          const y = Math.max(4, Math.min(h - 4, midY - v * amp));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const color = strokeRef.current;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.9;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = color;
        ctx.shadowBlur = isDark ? 4 : 0;
        ctx.stroke();

        // Leading-edge dot on the right side
        const lastY = Math.max(4, Math.min(h - 4, midY - buf[head] * amp));
        ctx.beginPath();
        ctx.arc(w - 3, lastY, 3, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.shadowBlur = isDark ? 8 : 0;
        ctx.fill();

        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
    };
  }, [bufferRef, writeIdxRef, isDark, gain, baselineOffset]);

  return (
    <div
      className={`relative w-full h-full min-h-[60px] rounded-md border overflow-hidden ${
        isDark
          ? 'bg-black/40 border-white/10 dms-osc-grid-dark'
          : 'bg-[#f8fafd] border-slate-200/90 dms-osc-grid-light'
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <span className="pointer-events-none absolute top-1 left-2 font-mono text-[8.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400">
        {labelLeft}
      </span>
      <span className="pointer-events-none absolute top-1 right-2 font-mono text-[8.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 tabular-nums">
        {labelRight}
      </span>
    </div>
  );
};
