import type { ScopeSample } from '@/workspaces/video/scopes/scope-sampler';

const BINS_WIDTH = 96;
const BINS_HEIGHT = 128;

export class ParadeScopeRenderer {
  private bandCanvas: HTMLCanvasElement | null = null;
  private bandContext: CanvasRenderingContext2D | null = null;
  private bandImage: ImageData | null = null;

  draw(canvas: HTMLCanvasElement | null, sample: ScopeSample): void {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);

    const leftPad = 26;
    const topPad = 10;
    const plotHeight = height - topPad - 10;
    const plotWidth = width - leftPad - 8;
    const gap = 8;
    const bandWidth = Math.floor((plotWidth - gap * 2) / 3);
    context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillStyle = 'rgba(161, 161, 170, 0.72)';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    context.lineWidth = 1;
    for (const ire of [100, 75, 50, 25, 0]) {
      const y = Math.round(topPad + (1 - ire / 100) * plotHeight) + 0.5;
      context.fillText(String(ire), leftPad - 6, y);
      for (let index = 0; index < 3; index++) {
        const x = leftPad + index * (bandWidth + gap);
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + bandWidth, y);
        context.stroke();
      }
    }

    if (!sample.pixels || bandWidth <= 0 || plotHeight <= 0) return;
    if (!this.bandCanvas || this.bandCanvas.width !== bandWidth || this.bandCanvas.height !== plotHeight) {
      this.bandCanvas = document.createElement('canvas');
      this.bandCanvas.width = bandWidth;
      this.bandCanvas.height = plotHeight;
      this.bandContext = this.bandCanvas.getContext('2d');
      this.bandImage = this.bandContext?.createImageData(bandWidth, plotHeight) ?? null;
    }
    if (!this.bandCanvas || !this.bandContext || !this.bandImage) return;

    const drawBand = (density: Float32Array, bandIndex: number, baseR: number, baseG: number, baseB: number) => {
      const x = leftPad + bandIndex * (bandWidth + gap);
      const output = this.bandImage!.data;
      output.fill(0);
      for (let py = 0; py < plotHeight; py++) {
        const sy = Math.min(BINS_HEIGHT - 1, Math.floor((py / plotHeight) * BINS_HEIGHT));
        for (let px = 0; px < bandWidth; px++) {
          const sx = Math.min(BINS_WIDTH - 1, Math.floor((px / bandWidth) * BINS_WIDTH));
          const count = density[sy * BINS_WIDTH + sx];
          if (count <= 0) continue;
          const intensity = Math.min(1, Math.log1p(count * 1.45) / Math.log1p(22));
          const hot = Math.max(0, (intensity - 0.65) / 0.35);
          const offset = (py * bandWidth + px) * 4;
          output[offset] = Math.min(255, Math.round(baseR + (255 - baseR) * hot * 0.75));
          output[offset + 1] = Math.min(255, Math.round(baseG + (255 - baseG) * hot * 0.75));
          output[offset + 2] = Math.min(255, Math.round(baseB + (255 - baseB) * hot * 0.75));
          output[offset + 3] = Math.min(255, Math.round(intensity * 245));
        }
      }
      this.bandContext!.putImageData(this.bandImage!, 0, 0);
      context.drawImage(this.bandCanvas!, x, topPad);
    };

    drawBand(sample.paradeR, 0, 239, 78, 78);
    drawBand(sample.paradeG, 1, 74, 222, 128);
    drawBand(sample.paradeB, 2, 96, 165, 250);
  }

  dispose(): void {
    this.bandCanvas = null;
    this.bandContext = null;
    this.bandImage = null;
  }
}
