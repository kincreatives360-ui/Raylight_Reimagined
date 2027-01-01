export const SCOPE_SAMPLE_WIDTH = 144;
export const SCOPE_SAMPLE_HEIGHT = 81;
const PARADE_BINS_WIDTH = 96;
const PARADE_BINS_HEIGHT = 128;

export interface ScopeSample {
  pixels: Uint8ClampedArray | null;
  paradeR: Float32Array;
  paradeG: Float32Array;
  paradeB: Float32Array;
  histogramR: Uint32Array;
  histogramG: Uint32Array;
  histogramB: Uint32Array;
  histogramY: Uint32Array;
}

/** One small shared readback plus reusable density and histogram buffers per scope mount. */
export class ScopeSampler {
  private scratchCanvas: HTMLCanvasElement | null = null;
  private readonly sample: ScopeSample = {
    pixels: null,
    paradeR: new Float32Array(PARADE_BINS_WIDTH * PARADE_BINS_HEIGHT),
    paradeG: new Float32Array(PARADE_BINS_WIDTH * PARADE_BINS_HEIGHT),
    paradeB: new Float32Array(PARADE_BINS_WIDTH * PARADE_BINS_HEIGHT),
    histogramR: new Uint32Array(256),
    histogramG: new Uint32Array(256),
    histogramB: new Uint32Array(256),
    histogramY: new Uint32Array(256),
  };

  read(source: HTMLCanvasElement | null): ScopeSample {
    let pixels: Uint8ClampedArray | null = null;
    if (source && source.width > 0 && source.height > 0) {
      if (!this.scratchCanvas) {
        this.scratchCanvas = document.createElement('canvas');
        this.scratchCanvas.width = SCOPE_SAMPLE_WIDTH;
        this.scratchCanvas.height = SCOPE_SAMPLE_HEIGHT;
      }
      const context = this.scratchCanvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        try {
          context.clearRect(0, 0, SCOPE_SAMPLE_WIDTH, SCOPE_SAMPLE_HEIGHT);
          context.drawImage(source, 0, 0, SCOPE_SAMPLE_WIDTH, SCOPE_SAMPLE_HEIGHT);
          pixels = context.getImageData(0, 0, SCOPE_SAMPLE_WIDTH, SCOPE_SAMPLE_HEIGHT).data;
        } catch {
          pixels = null;
        }
      }
    }

    this.sample.pixels = pixels;
    this.sample.paradeR.fill(0);
    this.sample.paradeG.fill(0);
    this.sample.paradeB.fill(0);
    this.sample.histogramR.fill(0);
    this.sample.histogramG.fill(0);
    this.sample.histogramB.fill(0);
    this.sample.histogramY.fill(0);
    if (!pixels) return this.sample;

    for (let y = 0; y < SCOPE_SAMPLE_HEIGHT; y++) {
      for (let x = 0; x < SCOPE_SAMPLE_WIDTH; x++) {
        const offset = (y * SCOPE_SAMPLE_WIDTH + x) * 4;
        const r = pixels[offset];
        const g = pixels[offset + 1];
        const b = pixels[offset + 2];
        const luma = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
        this.sample.histogramR[r]++;
        this.sample.histogramG[g]++;
        this.sample.histogramB[b]++;
        this.sample.histogramY[luma]++;

        const px = Math.min(PARADE_BINS_WIDTH - 1, Math.floor((x / SCOPE_SAMPLE_WIDTH) * PARADE_BINS_WIDTH));
        const ry = PARADE_BINS_HEIGHT - 1 - Math.min(PARADE_BINS_HEIGHT - 1, Math.floor((r / 255) * (PARADE_BINS_HEIGHT - 1)));
        const gy = PARADE_BINS_HEIGHT - 1 - Math.min(PARADE_BINS_HEIGHT - 1, Math.floor((g / 255) * (PARADE_BINS_HEIGHT - 1)));
        const by = PARADE_BINS_HEIGHT - 1 - Math.min(PARADE_BINS_HEIGHT - 1, Math.floor((b / 255) * (PARADE_BINS_HEIGHT - 1)));
        this.sample.paradeR[ry * PARADE_BINS_WIDTH + px]++;
        this.sample.paradeG[gy * PARADE_BINS_WIDTH + px]++;
        this.sample.paradeB[by * PARADE_BINS_WIDTH + px]++;
      }
    }
    return this.sample;
  }

  dispose(): void {
    this.scratchCanvas = null;
    this.sample.pixels = null;
  }
}
