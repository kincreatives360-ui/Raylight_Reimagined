import type { ScopeSample } from '@/workspaces/video/scopes/scope-sampler';

const TARGETS: ReadonlyArray<[string, number, number, number, number]> = [
  ['R', -0.08595, 0.375, -10, -6], ['Mg', 0.28905, 0.34065, 6, -6], ['B', 0.375, -0.03435, 8, 3],
  ['Cy', 0.08595, -0.375, -2, 12], ['G', -0.28905, -0.34065, -14, 10], ['Yl', -0.375, 0.03435, -18, 3],
];

export class VectorscopeRenderer {
  draw(canvas: HTMLCanvasElement | null, sample: ScopeSample): void {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const width = canvas.width;
    const height = canvas.height;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(cx, cy) - 10;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    context.beginPath();
    context.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(cx - radius, cy);
    context.lineTo(cx + radius, cy);
    context.moveTo(cx, cy - radius);
    context.lineTo(cx, cy + radius);
    context.stroke();

    context.save();
    context.setLineDash([3, 3]);
    context.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx - radius * 0.54, cy - radius * 0.84);
    context.stroke();
    context.restore();
    context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    for (const [label, cb, cr, offsetX, offsetY] of TARGETS) {
      const x = cx + cb * radius * 1.95;
      const y = cy - cr * radius * 1.95;
      context.strokeStyle = 'rgba(161, 161, 170, 0.55)';
      context.strokeRect(x - 4, y - 4, 8, 8);
      context.fillStyle = 'rgba(161, 161, 170, 0.82)';
      context.fillText(label, x + offsetX, y + offsetY);
    }

    if (!sample.pixels) return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    const step = 2;
    for (let index = 0; index < sample.pixels.length; index += 4 * step) {
      const r = sample.pixels[index];
      const g = sample.pixels[index + 1];
      const b = sample.pixels[index + 2];
      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      const cb = -0.1146 * rn - 0.3854 * gn + 0.5 * bn;
      const cr = 0.5 * rn - 0.4542 * gn - 0.0458 * bn;
      const x = cx + cb * radius * 1.95;
      const y = cy - cr * radius * 1.95;
      context.fillStyle = `rgba(${Math.min(255, Math.round(r * 0.85 + 45))}, ${Math.min(255, Math.round(g * 0.85 + 45))}, ${Math.min(255, Math.round(b * 0.85 + 45))}, 0.22)`;
      context.fillRect(x, y, 1.5, 1.5);
    }
    context.restore();
  }
}
