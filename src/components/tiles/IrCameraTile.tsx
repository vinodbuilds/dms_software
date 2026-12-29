import React, { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import type { DriverHeadState, EyeState, TileStatus } from '../../types/telemetry';
import { TILE_STYLE_MAP } from '../../utils/thresholds';
import { TileShell } from '../TileShell';

interface IrCameraTileProps {
  headState: DriverHeadState;
  status: TileStatus;
  eyeState: EyeState;
  perclosPct: number;
}

function drawCornerBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  corner: number,
  color: string,
  lineWidth = 1.6
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + corner);
  ctx.lineTo(x, y);
  ctx.lineTo(x + corner, y);
  // Top-right
  ctx.moveTo(x + w - corner, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + corner);
  // Bottom-right
  ctx.moveTo(x + w, y + h - corner);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - corner, y + h);
  // Bottom-left
  ctx.moveTo(x + corner, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - corner);
  ctx.stroke();
}

export const IrCameraTile: React.FC<IrCameraTileProps> = ({
  headState,
  status,
  eyeState,
  perclosPct,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [poseReadout, setPoseReadout] = useState({ pitch: 0.4, yaw: -1.1 });

  const stateRef = useRef({ headState, status, eyeState, perclosPct });
  stateRef.current = { headState, status, eyeState, perclosPct };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastPoseUpdate = 0;
    let t = 0;
    let curNod = 0;
    let curTilt = 0;
    let curEyeOpen = 1;
    let curMouthOpen = 0.08;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(rect.width * dpr);
      const th = Math.round(rect.height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
    };

    resize();
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(resize);
    });
    ro.observe(canvas);

    const draw = (now: number) => {
      t += 0.016;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      if (w > 0 && h > 0) {
        const { headState: hs, eyeState: es, perclosPct: pct } = stateRef.current;
        const overlayColor =
          hs === 'CRITICAL' ? '#c53030' : hs === 'DROWSY' || hs === 'STRESSED' ? '#b7791f' : '#1f8a5b';

        // Compute target kinematic pose
        let targetNod = Math.sin(t * 0.7) * 0.03;
        let targetTilt = Math.sin(t * 0.45) * 0.025;
        let targetEyeOpen = es === 'Closed' ? 0.06 : es === 'Closing' ? 0.35 : 1;
        let targetMouth = 0.08;

        // Subtle periodic natural blink when alert
        if (hs === 'ALERT' && es === 'Open') {
          const blinkPhase = t % 4.2;
          if (blinkPhase > 4.02) targetEyeOpen = 0.1;
        }

        if (hs === 'DROWSY') {
          targetNod = 0.16 + Math.sin(t * 1.15) * 0.08;
          targetTilt = 0.08 + Math.sin(t * 0.65) * 0.05;
          targetMouth = 0.24 + Math.max(0, Math.sin(t * 0.9)) * 0.25;
          targetEyeOpen = Math.min(targetEyeOpen, 0.38);
        } else if (hs === 'STRESSED') {
          targetNod = 0.04 + Math.sin(t * 1.9) * 0.03;
          targetTilt = Math.sin(t * 1.3) * 0.06;
          targetMouth = 0.16;
        } else if (hs === 'CRITICAL') {
          targetNod = 0.34 + Math.sin(t * 1.6) * 0.1;
          targetTilt = 0.14 + Math.cos(t * 0.9) * 0.07;
          targetEyeOpen = 0.05;
          targetMouth = 0.48 + Math.sin(t * 0.8) * 0.12;
        }

        curNod += (targetNod - curNod) * 0.08;
        curTilt += (targetTilt - curTilt) * 0.08;
        curEyeOpen += (targetEyeOpen - curEyeOpen) * 0.22;
        curMouthOpen += (targetMouth - curMouthOpen) * 0.08;

        const pitchDeg = Math.round((curNod * -42 + Math.sin(t * 0.5) * 0.6) * 10) / 10;
        const yawDeg = Math.round((curTilt * 38 + Math.cos(t * 0.4) * 1.1) * 10) / 10;
        if (now - lastPoseUpdate > 160) {
          lastPoseUpdate = now;
          setPoseReadout({ pitch: pitchDeg, yaw: yawDeg });
        }

        ctx.save();
        ctx.scale(dpr, dpr);

        // 1. Monochrome 850nm IR cabin background with radial emitter falloff
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.06, w * 0.5, h * 0.5, w * 0.72);
        bgGrad.addColorStop(0, '#2a2e33');
        bgGrad.addColorStop(0.45, '#171a1e');
        bgGrad.addColorStop(1, '#08090b');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle cabin headrest / seatback behind driver
        const seatW = Math.min(w * 0.46, 150);
        const cx = w * 0.5;
        const cy = h * 0.52;
        ctx.fillStyle = 'rgba(18, 20, 24, 0.92)';
        ctx.beginPath();
        ctx.roundRect(cx - seatW * 0.5, h * 0.24, seatW, h * 0.78, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(180, 190, 200, 0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Driver shoulders silhouette (slight breathing motion)
        const breathY = Math.sin(t * 1.5) * 1.6;
        const scale = Math.min(w / 280, h / 185);
        ctx.save();
        ctx.translate(cx, h * 0.94 + breathY);
        const shGrad = ctx.createLinearGradient(0, -h * 0.34, 0, 10);
        shGrad.addColorStop(0, '#4f555c');
        shGrad.addColorStop(0.45, '#2d3238');
        shGrad.addColorStop(1, '#121519');
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, 102 * scale, 52 * scale, 0, Math.PI, 0, false);
        ctx.lineTo(102 * scale, 22);
        ctx.lineTo(-102 * scale, 22);
        ctx.closePath();
        ctx.fill();
        ctx.clip();
        // Subtle diagonal seatbelt strap across driver's chest/shoulder
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(46 * scale, -40 * scale);
        ctx.lineTo(68 * scale, -36 * scale);
        ctx.lineTo(-4 * scale, 18 * scale);
        ctx.lineTo(-28 * scale, 16 * scale);
        ctx.closePath();
        ctx.fillStyle = 'rgba(20, 23, 27, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(190, 200, 210, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // 2. Driver Head + Neck transformed by pitch/roll
        const headX = cx + curTilt * 18 * scale;
        const headY = cy - 6 * scale + curNod * 36 * scale + breathY * 0.5;

        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(curTilt * 0.55);

        // Neck
        const neckGrad = ctx.createLinearGradient(0, 24 * scale, 0, 62 * scale);
        neckGrad.addColorStop(0, '#5a6066');
        neckGrad.addColorStop(1, '#262b30');
        ctx.fillStyle = neckGrad;
        ctx.beginPath();
        ctx.roundRect(-18 * scale, 22 * scale, 36 * scale, 40 * scale, 8 * scale);
        ctx.fill();

        // Hair/Head outer silhouette
        const headRx = 40 * scale;
        const headRy = 50 * scale;
        ctx.fillStyle = '#1b1e22';
        ctx.beginPath();
        ctx.ellipse(0, -6 * scale, headRx * 1.07, headRy * 1.04, 0, 0, Math.PI * 2);
        ctx.fill();

        // Face oval with IR illumination gradient (brighter forehead/cheekbones)
        const faceGrad = ctx.createRadialGradient(
          0,
          -6 * scale - curNod * 12 * scale,
          4 * scale,
          0,
          4 * scale,
          headRy * 1.08
        );
        faceGrad.addColorStop(0, '#c8cfd6');
        faceGrad.addColorStop(0.45, '#8c949c');
        faceGrad.addColorStop(0.82, '#4a5057');
        faceGrad.addColorStop(1, '#22262b');
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, headRx * 0.9, headRy * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.fillStyle = '#5c636b';
        ctx.beginPath();
        ctx.ellipse(-headRx * 0.92, 0, 5.5 * scale, 12 * scale, -0.1, 0, Math.PI * 2);
        ctx.ellipse(headRx * 0.92, 0, 5.5 * scale, 12 * scale, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Subtle brow ridges
        const eyeY = -6 * scale + curNod * 18 * scale;
        const eyeX = 16.5 * scale;
        ctx.strokeStyle = 'rgba(20, 24, 28, 0.55)';
        ctx.lineWidth = 2.6 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-eyeX - 10 * scale, eyeY - 9 * scale);
        ctx.quadraticCurveTo(-eyeX, eyeY - 12 * scale, -eyeX + 9 * scale, eyeY - 8 * scale);
        ctx.moveTo(eyeX - 9 * scale, eyeY - 8 * scale);
        ctx.quadraticCurveTo(eyeX, eyeY - 12 * scale, eyeX + 10 * scale, eyeY - 9 * scale);
        ctx.stroke();

        // Eyes (sockets + retroreflective IR glint when open)
        const eyeH = Math.max(1.2, 6.2 * curEyeOpen) * scale;
        [-eyeX, eyeX].forEach((ex) => {
          ctx.fillStyle = '#181b1f';
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, 8.6 * scale, eyeH, 0, 0, Math.PI * 2);
          ctx.fill();
          if (curEyeOpen > 0.32) {
            ctx.fillStyle = '#d4dbe3';
            ctx.beginPath();
            ctx.arc(ex, eyeY, 2.3 * scale, 0, Math.PI * 2);
            ctx.fill();
            // IR LED specular glint dot
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(ex - 0.9 * scale, eyeY - 0.8 * scale, 0.9 * scale, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Nasal bridge + tip highlight
        const noseY = 8 * scale + curNod * 18 * scale;
        ctx.strokeStyle = 'rgba(225, 232, 240, 0.36)';
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        ctx.moveTo(0, eyeY + 2 * scale);
        ctx.lineTo(0, noseY);
        ctx.stroke();
        ctx.fillStyle = 'rgba(25, 28, 32, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-4.5 * scale, noseY + 2.5 * scale, 2.8 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
        ctx.ellipse(4.5 * scale, noseY + 2.5 * scale, 2.8 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Mouth (opens subtly when drowsy / fatigued / critical)
        const mouthY = 23 * scale + curNod * 18 * scale;
        const mouthH = Math.max(1.5, 6.2 * curMouthOpen) * scale;
        ctx.fillStyle = curMouthOpen > 0.2 ? 'rgba(24, 28, 32, 0.85)' : 'rgba(34, 38, 42, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, mouthY, (10.5 + curMouthOpen * 1.4) * scale, mouthH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(210, 218, 226, 0.22)';
        ctx.lineWidth = 1.2 * scale;
        ctx.beginPath();
        ctx.moveTo(-10 * scale, mouthY - 0.5 * scale);
        ctx.quadraticCurveTo(0, mouthY - mouthH - 1.2 * scale, 10 * scale, mouthY - 0.5 * scale);
        ctx.stroke();

        // 3. Facial Landmark Detection Boxes & Tracking Dots
        // Left eye box
        drawCornerBox(ctx, -eyeX - 11 * scale, eyeY - 8 * scale, 22 * scale, 16 * scale, 4 * scale, overlayColor, 1.2);
        // Right eye box
        drawCornerBox(ctx, eyeX - 11 * scale, eyeY - 8 * scale, 22 * scale, 16 * scale, 4 * scale, overlayColor, 1.2);
        // Nose box
        drawCornerBox(ctx, -9 * scale, noseY - 7 * scale, 18 * scale, 14 * scale, 3.5 * scale, `${overlayColor}cc`, 1.1);
        // Mouth box
        drawCornerBox(ctx, -15 * scale, mouthY - 8 * scale, 30 * scale, 16 * scale, 4 * scale, `${overlayColor}cc`, 1.1);

        // Tracking dots
        const pts: Array<[number, number]> = [
          [-eyeX, eyeY],
          [eyeX, eyeY],
          [0, noseY],
          [-11 * scale, mouthY],
          [11 * scale, mouthY],
          [0, mouthY + 2 * scale],
        ];
        ctx.fillStyle = overlayColor;
        pts.forEach(([px, py]) => {
          ctx.beginPath();
          ctx.arc(px, py, 1.7 * scale, 0, Math.PI * 2);
          ctx.fill();
        });

        // 4. Outer Head-Pose Bounding Rectangle with Label Tag
        const bx = -headRx * 1.18;
        const by = -headRy * 1.12;
        const bw = headRx * 2.36;
        const bh = headRy * 2.24;

        ctx.strokeStyle = `${overlayColor}44`;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);
        drawCornerBox(ctx, bx, by, bw, bh, 12 * scale, overlayColor, 2.2);

        // Label tag mounted above bounding box
        const tagText = `HEAD ${hs}`;
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        const tagW = ctx.measureText(tagText).width + 12;
        const tagH = 15;
        ctx.fillStyle = overlayColor;
        ctx.beginPath();
        ctx.roundRect(bx, by - tagH - 2, tagW, tagH, 3);
        ctx.fill();
        ctx.fillStyle = hs === 'CRITICAL' ? '#ffffff' : '#06110d';
        ctx.fillText(tagText, bx + 6, by - 6.5);

        ctx.restore();

        // Subtle sensor noise grain (very lightweight)
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        for (let i = 0; i < 18; i++) {
          const nx = Math.random() * w;
          const ny = Math.random() * h;
          ctx.fillRect(nx, ny, 2, 1);
        }

        // Crosshair corner marks inside camera feed
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy);
        ctx.lineTo(cx + 8, cy);
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx, cy + 8);
        ctx.stroke();

        // Tiny PERCLOS bar strip along bottom edge of feed
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(8, h - 10, w - 16, 4);
        ctx.fillStyle = overlayColor;
        ctx.fillRect(8, h - 10, ((w - 16) * Math.max(0, Math.min(100, pct))) / 100, 4);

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
  }, []);

  const theme = TILE_STYLE_MAP[status];

  return (
    <TileShell
      status={status}
      icon={<Camera className="w-4 h-4" strokeWidth={2.2} />}
      title="IR Cabin Camera"
      subtitle="850nm Monochrome · 60 FPS Tracking"
      badgeText={`HEAD ${headState}`}
    >
      <div className="relative flex-1 min-h-[140px] w-full rounded-md border border-slate-200 dark:border-white/15 bg-black overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Lightweight CSS scanlines */}
        <div className="pointer-events-none absolute inset-0 dms-ir-scanlines opacity-55" />

        {/* Top-left REC + IR badge */}
        <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 font-mono text-[9.5px] font-bold text-white tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 rec-dot-pulse" />
            REC
          </span>
          <span className="px-1.5 py-0.5 rounded bg-black/65 border border-white/10 font-mono text-[9px] text-slate-300 tracking-wider">
            850nm IR
          </span>
        </div>

        {/* Top-right live pitch/yaw readout */}
        <div className="pointer-events-none absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 font-mono tabular-nums text-[9.5px] text-slate-200 tracking-tight">
          P:{poseReadout.pitch >= 0 ? '+' : ''}
          {poseReadout.pitch.toFixed(1)}° · Y:{poseReadout.yaw >= 0 ? '+' : ''}
          {poseReadout.yaw.toFixed(1)}°
        </div>

        {/* Bottom-right subtle tracking status pill */}
        <div
          className={`pointer-events-none absolute bottom-4 right-2 px-1.5 py-0.5 rounded bg-black/70 border border-white/15 font-mono text-[9px] uppercase tracking-wider ${theme.accentText}`}
        >
          LMK: 68 PTS
        </div>
      </div>
    </TileShell>
  );
};
