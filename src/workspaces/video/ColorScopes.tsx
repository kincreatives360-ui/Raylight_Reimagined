import { useEffect, useRef, useState, type RefObject } from 'react';
import { ResizeHandle } from '@/components/shell/ResizeHandle';
import { subscribeMediaTextureReady } from '@/engine/media/VideoTexturePool';
import { useDocumentStore } from '@/stores/document-store';
import { usePlaybackStore } from '@/stores/playback-store';
import type { ColorGradeState } from '@/stores/video-grade-store';

export interface ColorScopesProps {
  grade: ColorGradeState;
  bypass: boolean;
  visible?: boolean;
  viewportHostRef?: RefObject<HTMLDivElement | null>;
}

const SAMPLE_W = 144;
const SAMPLE_H = 81;

// BT.709 75% saturation target coordinates [label, u(Cb), v(Cr)]
// Plotted with +Cr up, +Cb right (matching standard broadcast & Raylight vectorscope layout)
const VECTORSCOPE_TARGETS: ReadonlyArray<[string, number, number, number, number]> = [
  ['R', -0.08595, 0.375, -10, -6],
  ['Mg', 0.28905, 0.34065, 6, -6],
  ['B', 0.375, -0.03435, 8, 3],
  ['Cy', 0.08595, -0.375, -2, 12],
  ['G', -0.28905, -0.34065, -14, 10],
  ['Yl', -0.375, 0.03435, -18, 3],
];

/**
 * Resizable Real-Time Broadcast Color Scopes (`Parade · Vectorscope · Histogram`) (Stage S13 F-098).
 * Samples the live WebGL viewport canvas (144×81) at ~25fps and renders:
 * - True 2D density-accumulated RGB Parade with 0/25/50/75/100 graticules
 * - True per-pixel RGB colored Vectorscope scatter with concentric rings, skin-tone line, and R/Mg/B/Cy/G/Yl targets
 * - Smooth filled Luma + R/G/B area Histogram
 */
export function ColorScopes({ grade, bypass, visible = true, viewportHostRef }: ColorScopesProps) {
  const [height, setHeight] = useState(196);
  const paradeRef = useRef<HTMLCanvasElement>(null);
  const vectorRef = useRef<HTMLCanvasElement>(null);
  const histRef = useRef<HTMLCanvasElement>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleRedrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    scheduleRedrawRef.current?.();
  }, [grade, bypass]);

  useEffect(() => {
    if (!visible) return;
    const scopeCanvases = [paradeRef.current, vectorRef.current, histRef.current];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resizeScopes = () => {
      for (const canvas of scopeCanvases) {
        if (!canvas) continue;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const cssSize = canvas === vectorRef.current
          ? Math.min(rect.width, rect.height)
          : null;
        const width = Math.max(1, Math.round((cssSize ?? rect.width) * dpr));
        const height = Math.max(1, Math.round((cssSize ?? rect.height) * dpr));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
      }
      scheduleRedrawRef.current?.();
    };
    const scopeResizeObserver = new ResizeObserver(resizeScopes);
    for (const canvas of scopeCanvases) {
      if (canvas?.parentElement) scopeResizeObserver.observe(canvas.parentElement);
    }
    resizeScopes();
    let rafId = 0;
    let lastTick = 0;
    let forceSample = true;
    let paradeBandCanvas: HTMLCanvasElement | null = null;
    let paradeBandCtx: CanvasRenderingContext2D | null = null;
    let paradeBandImg: ImageData | null = null;

    // Reusable buffers to avoid GC churn per frame
    const pBinsW = 96;
    const pBinsH = 128;
    const paradeDensityR = new Float32Array(pBinsW * pBinsH);
    const paradeDensityG = new Float32Array(pBinsW * pBinsH);
    const paradeDensityB = new Float32Array(pBinsW * pBinsH);
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const histY = new Uint32Array(256);

    const renderScopes = (now: number) => {
      rafId = 0;
      const isPlaying = usePlaybackStore.getState().isPlaying;
      if (forceSample || now - lastTick >= 40) {
        forceSample = false;
        lastTick = now;

        let pixels: Uint8ClampedArray | null = null;
        const sourceCanvas = viewportHostRef?.current?.querySelector('canvas');
        if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
          if (!scratchCanvasRef.current) {
            const off = document.createElement('canvas');
            off.width = SAMPLE_W;
            off.height = SAMPLE_H;
            scratchCanvasRef.current = off;
          }
          const sCtx = scratchCanvasRef.current.getContext('2d', { willReadFrequently: true });
          if (sCtx) {
            try {
              sCtx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
              sCtx.drawImage(sourceCanvas, 0, 0, SAMPLE_W, SAMPLE_H);
              pixels = sCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
            } catch {
              pixels = null;
            }
          }
        }

        paradeDensityR.fill(0);
        paradeDensityG.fill(0);
        paradeDensityB.fill(0);
        histR.fill(0);
        histG.fill(0);
        histB.fill(0);
        histY.fill(0);

        if (pixels) {
          for (let y = 0; y < SAMPLE_H; y++) {
            for (let x = 0; x < SAMPLE_W; x++) {
              const off = (y * SAMPLE_W + x) * 4;
              const r = pixels[off];
              const g = pixels[off + 1];
              const b = pixels[off + 2];
              const luma = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));

              histR[r]++;
              histG[g]++;
              histB[b]++;
              histY[luma]++;

              const px = Math.min(pBinsW - 1, Math.floor((x / SAMPLE_W) * pBinsW));
              const ry = pBinsH - 1 - Math.min(pBinsH - 1, Math.floor((r / 255) * (pBinsH - 1)));
              const gy = pBinsH - 1 - Math.min(pBinsH - 1, Math.floor((g / 255) * (pBinsH - 1)));
              const by = pBinsH - 1 - Math.min(pBinsH - 1, Math.floor((b / 255) * (pBinsH - 1)));
              paradeDensityR[ry * pBinsW + px] += 1;
              paradeDensityG[gy * pBinsW + px] += 1;
              paradeDensityB[by * pBinsW + px] += 1;
            }
          }
        }

        // 1. RGB Parade (True 2D Density Waveform)
        const pCanvas = paradeRef.current;
        if (pCanvas) {
          const ctx = pCanvas.getContext('2d');
          if (ctx) {
            const cw = pCanvas.width;
            const ch = pCanvas.height;
            ctx.clearRect(0, 0, cw, ch);

            const leftPad = 26;
            const topPad = 10;
            const botPad = 10;
            const plotW = cw - leftPad - 8;
            const plotH = ch - topPad - botPad;
            const gap = 8;
            const bandW = Math.floor((plotW - gap * 2) / 3);

            // Graticules 100 / 75 / 50 / 25 / 0
            ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = 'rgba(161, 161, 170, 0.72)';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
            ctx.lineWidth = 1;

            for (const ire of [100, 75, 50, 25, 0]) {
              const y = Math.round(topPad + (1 - ire / 100) * plotH) + 0.5;
              ctx.fillText(String(ire), leftPad - 6, y);
              for (let bIdx = 0; bIdx < 3; bIdx++) {
                const bx = leftPad + bIdx * (bandW + gap);
                ctx.beginPath();
                ctx.moveTo(bx, y);
                ctx.lineTo(bx + bandW, y);
                ctx.stroke();
              }
            }

            // Render density heat-map for R, G, B bands using a single reusable offscreen canvas & ImageData
            if (pixels) {
              if (!paradeBandCanvas || paradeBandCanvas.width !== bandW || paradeBandCanvas.height !== plotH) {
                paradeBandCanvas = document.createElement('canvas');
                paradeBandCanvas.width = bandW;
                paradeBandCanvas.height = plotH;
                paradeBandCtx = paradeBandCanvas.getContext('2d');
                paradeBandImg = paradeBandCtx ? paradeBandCtx.createImageData(bandW, plotH) : null;
              }

              const drawDensityBand = (
                density: Float32Array,
                bandIndex: number,
                baseR: number,
                baseG: number,
                baseB: number,
              ) => {
                if (!paradeBandCanvas || !paradeBandCtx || !paradeBandImg) return;
                const bx = leftPad + bandIndex * (bandW + gap);
                const out = paradeBandImg.data;
                out.fill(0);

                for (let py = 0; py < plotH; py++) {
                  const sy = Math.min(pBinsH - 1, Math.floor((py / plotH) * pBinsH));
                  for (let px = 0; px < bandW; px++) {
                    const sx = Math.min(pBinsW - 1, Math.floor((px / bandW) * pBinsW));
                    const count = density[sy * pBinsW + sx];
                    if (count <= 0) continue;
                    // Logarithmic exposure curve so subtle traces remain visible and dense floors glow bright
                    const intensity = Math.min(1, Math.log1p(count * 1.45) / Math.log1p(22));
                    const hot = Math.max(0, (intensity - 0.65) / 0.35);
                    const idx = (py * bandW + px) * 4;
                    out[idx] = Math.min(255, Math.round(baseR + (255 - baseR) * hot * 0.75));
                    out[idx + 1] = Math.min(255, Math.round(baseG + (255 - baseG) * hot * 0.75));
                    out[idx + 2] = Math.min(255, Math.round(baseB + (255 - baseB) * hot * 0.75));
                    out[idx + 3] = Math.min(255, Math.round(intensity * 245));
                  }
                }
                paradeBandCtx.putImageData(paradeBandImg, 0, 0);
                ctx.drawImage(paradeBandCanvas, bx, topPad);
              };

              drawDensityBand(paradeDensityR, 0, 239, 78, 78);
              drawDensityBand(paradeDensityG, 1, 74, 222, 128);
              drawDensityBand(paradeDensityB, 2, 96, 165, 250);
            }
          }
        }

        // 2. Vectorscope (True Per-Pixel RGB Colored Scatter)
        const vCanvas = vectorRef.current;
        if (vCanvas) {
          const ctx = vCanvas.getContext('2d');
          if (ctx) {
            const cw = vCanvas.width;
            const ch = vCanvas.height;
            const cx = cw / 2;
            const cy = ch / 2;
            const rad = Math.min(cx, cy) - 10;
            ctx.clearRect(0, 0, cw, ch);

            // Outer & inner concentric rings + crosshairs
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
            ctx.beginPath();
            ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(cx - rad, cy);
            ctx.lineTo(cx + rad, cy);
            ctx.moveTo(cx, cy - rad);
            ctx.lineTo(cx, cy + rad);
            ctx.stroke();

            // Dashed skin-tone I-line (~123 deg toward upper-left)
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx - rad * 0.54, cy - rad * 0.84);
            ctx.stroke();
            ctx.restore();

            // R / Mg / B / Cy / G / Yl target boxes
            ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            for (const [label, tcb, tcr, ox, oy] of VECTORSCOPE_TARGETS) {
              const tx = cx + tcb * rad * 1.95;
              const ty = cy - tcr * rad * 1.95;
              ctx.strokeStyle = 'rgba(161, 161, 170, 0.55)';
              ctx.strokeRect(tx - 4, ty - 4, 8, 8);
              ctx.fillStyle = 'rgba(161, 161, 170, 0.82)';
              ctx.fillText(label, tx + ox, ty + oy);
            }

            // Live per-pixel RGB scatter with lighter/additive accumulation
            if (pixels) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              const step = 2; // sample ~2,900 pixels for crisp cloud
              for (let i = 0; i < pixels.length; i += 4 * step) {
                const r = pixels[i];
                const g = pixels[i + 1];
                const b = pixels[i + 2];
                const rn = r / 255;
                const gn = g / 255;
                const bn = b / 255;
                const cb = -0.1146 * rn - 0.3854 * gn + 0.5 * bn;
                const cr = 0.5 * rn - 0.4542 * gn - 0.0458 * bn;
                const px = cx + cb * rad * 1.95;
                const py = cy - cr * rad * 1.95;
                // Lift dark pixels slightly so their hue is readable on the dark scope
                const pr = Math.min(255, Math.round(r * 0.85 + 45));
                const pg = Math.min(255, Math.round(g * 0.85 + 45));
                const pb = Math.min(255, Math.round(b * 0.85 + 45));
                ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, 0.22)`;
                ctx.fillRect(px, py, 1.5, 1.5);
              }
              ctx.restore();
            }
          }
        }

        // 3. Smooth Filled Luma + RGB Histogram
        const hCanvas = histRef.current;
        if (hCanvas) {
          const ctx = hCanvas.getContext('2d');
          if (ctx) {
            const cw = hCanvas.width;
            const ch = hCanvas.height;
            ctx.clearRect(0, 0, cw, ch);

            const padX = 6;
            const padY = 6;
            const plotW = cw - padX * 2;
            const plotH = ch - padY * 2;

            // Subtle vertical quartile grid lines
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.lineWidth = 1;
            for (const f of [0.25, 0.5, 0.75]) {
              const gx = Math.round(padX + plotW * f) + 0.5;
              ctx.beginPath();
              ctx.moveTo(gx, padY);
              ctx.lineTo(gx, padY + plotH);
              ctx.stroke();
            }

            let maxBin = 1;
            for (let i = 0; i < 256; i++) {
              maxBin = Math.max(maxBin, histR[i], histG[i], histB[i], histY[i]);
            }
            const logMax = Math.log1p(maxBin);

            const drawCurve = (bins: Uint32Array, fill: string, stroke: string) => {
              ctx.beginPath();
              ctx.moveTo(padX, padY + plotH);
              for (let i = 0; i < 256; i++) {
                const x = padX + (i / 255) * plotW;
                // Blend linear + log so extreme dark/bright spikes don't crush midtones
                const lin = bins[i] / maxBin;
                const lg = Math.log1p(bins[i]) / Math.max(1e-5, logMax);
                const val = lin * 0.65 + lg * 0.35;
                const y = padY + plotH - val * plotH;
                ctx.lineTo(x, y);
              }
              ctx.lineTo(padX + plotW, padY + plotH);
              ctx.closePath();
              ctx.fillStyle = fill;
              ctx.fill();

              ctx.beginPath();
              for (let i = 0; i < 256; i++) {
                const x = padX + (i / 255) * plotW;
                const lin = bins[i] / maxBin;
                const lg = Math.log1p(bins[i]) / Math.max(1e-5, logMax);
                const val = lin * 0.65 + lg * 0.35;
                const y = padY + plotH - val * plotH;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              ctx.strokeStyle = stroke;
              ctx.lineWidth = 1.25;
              ctx.stroke();
            };

            drawCurve(histY, 'rgba(180, 180, 190, 0.28)', 'rgba(212, 212, 216, 0.45)');
            drawCurve(histR, 'rgba(239, 68, 68, 0.18)', 'rgba(239, 68, 68, 0.85)');
            drawCurve(histG, 'rgba(34, 197, 94, 0.18)', 'rgba(34, 197, 94, 0.85)');
            drawCurve(histB, 'rgba(59, 130, 246, 0.18)', 'rgba(96, 165, 250, 0.9)');
          }
        }
      }

      // Only keep continuous 25fps polling while actively playing; when paused, stop after drawing
      if (!document.hidden && isPlaying) {
        rafId = requestAnimationFrame(renderScopes);
      }
    };

    const scheduleRedraw = () => {
      forceSample = true;
      if (document.hidden || rafId !== 0) return;
      // Wait one animation frame so WebGLCanvas finishes presenting the newly graded frame first
      rafId = requestAnimationFrame(() => {
        rafId = requestAnimationFrame(renderScopes);
      });
    };
    scheduleRedrawRef.current = scheduleRedraw;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        scheduleRedraw();
      }
    };

    const unsubPreviewTime = usePlaybackStore.getState().subscribePreviewTime(() => scheduleRedraw());
    const unsubPlayback = usePlaybackStore.subscribe((state, prev) => {
      if (state.isPlaying !== prev.isPlaying) scheduleRedraw();
    });
    const unsubDoc = useDocumentStore.subscribe((state, prev) => {
      if (state.document !== prev.document) scheduleRedraw();
    });
    const unsubMedia = subscribeMediaTextureReady(() => scheduleRedraw());

    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleRedraw();
    return () => {
      scheduleRedrawRef.current = null;
      scratchCanvasRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubPreviewTime();
      unsubPlayback();
      unsubDoc();
      unsubMedia();
      scopeResizeObserver.disconnect();
      if (rafId !== 0) cancelAnimationFrame(rafId);
    };
  }, [viewportHostRef, visible]);

  if (!visible) return null;

  return (
    <section
      data-ui="footage.scopes"
      aria-label="Color scopes"
      style={{ height }}
      className="relative flex shrink-0 gap-2 border-t border-border bg-[#0b0b0e] p-2 text-[11px]"
    >
      <ResizeHandle
        orientation="horizontal"
        ariaLabel="Resize scopes"
        onResizeDelta={(dy) => setHeight((h) => Math.max(120, Math.min(340, h - dy)))}
        className="absolute left-0 top-0 w-full -translate-y-1/2"
      />

      <div className="relative flex min-w-0 flex-[1.35] flex-col overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={paradeRef} className="h-full w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">
          Parade
        </span>
      </div>

      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={vectorRef} className="h-full aspect-square max-w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">
          Vectorscope
        </span>
      </div>

      <div className="relative flex min-w-0 flex-[0.85] flex-col overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={histRef} className="h-full w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">
          Histogram
        </span>
      </div>
    </section>
  );
}
