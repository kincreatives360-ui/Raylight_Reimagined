import type { ScopeSample } from './scope-sampler';

export class HistogramScopeRenderer {
  draw(canvas: HTMLCanvasElement | null, sample: ScopeSample): void {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    const padX = 6;
    const padY = 6;
    const plotW = cw - padX * 2;
    const plotH = ch - padY * 2;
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
      maxBin = Math.max(maxBin, sample.histogramR[i], sample.histogramG[i], sample.histogramB[i], sample.histogramY[i]);
    }
    const logMax = Math.log1p(maxBin);
    const drawCurve = (bins: Uint32Array, fill: string, stroke: string) => {
      ctx.beginPath();
      ctx.moveTo(padX, padY + plotH);
      for (let i = 0; i < 256; i++) {
        const x = padX + (i / 255) * plotW;
        const lin = bins[i] / maxBin;
        const lg = Math.log1p(bins[i]) / Math.max(1e-5, logMax);
        ctx.lineTo(x, padY + plotH - (lin * 0.65 + lg * 0.35) * plotH);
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
        const y = padY + plotH - (lin * 0.65 + lg * 0.35) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    };
    drawCurve(sample.histogramY, 'rgba(180, 180, 190, 0.28)', 'rgba(212, 212, 216, 0.45)');
    drawCurve(sample.histogramR, 'rgba(239, 68, 68, 0.18)', 'rgba(239, 68, 68, 0.85)');
    drawCurve(sample.histogramG, 'rgba(34, 197, 94, 0.18)', 'rgba(34, 197, 94, 0.85)');
    drawCurve(sample.histogramB, 'rgba(59, 130, 246, 0.18)', 'rgba(96, 165, 250, 0.9)');
  }
}
