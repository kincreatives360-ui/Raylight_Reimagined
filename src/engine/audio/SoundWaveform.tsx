import { useEffect, useRef } from 'react';

export interface SoundWaveformProps {
  seed: string;
  width: number;
  height: number;
  muted?: boolean;
  color?: string;
}

/**
 * Cached Canvas2D waveform renderer for DAW audio clips (Stage S12 F-089).
 */
export function SoundWaveform({
  seed,
  width,
  height,
  muted = false,
  color = '#3b82f6',
}: SoundWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = Math.max(24, Math.round(width));
    const h = Math.max(16, Math.round(height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    let hash = 17;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;

    ctx.fillStyle = muted ? 'rgba(148,163,184,0.35)' : color;
    const barW = 2;
    const gap = 2;
    const count = Math.floor(w / (barW + gap));
    const mid = h / 2;

    for (let i = 0; i < count; i++) {
      const n = Math.sin(i * 0.45 + hash) * 0.5 + 0.5;
      const env = Math.sin(((i + 0.5) / Math.max(1, count)) * Math.PI);
      const amp = Math.max(2, (0.2 + n * 0.75) * env * (h - 6));
      ctx.fillRect(i * (barW + gap), mid - amp / 2, barW, amp);
    }
  }, [seed, width, height, muted, color]);

  return <canvas ref={canvasRef} className="pointer-events-none block h-full w-full" />;
}
