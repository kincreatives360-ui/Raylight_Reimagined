import { OffscreenRenderHost } from '@/engine/webgl/OffscreenRenderHost';
import type { CompNode } from '@/model/project-document';

export interface GifExportOptions {
  comp: CompNode;
  fps: number;
  resolution: '480p' | '720p' | '1080p';
  highQuality?: boolean;
  disableLoop?: boolean;
  onProgress?: (pct: number) => void;
}

/**
 * Builds a fixed 256-color global palette (6×6×6 RGB cube = 216 colors + 40 grayscale steps)
 * allowing O(1) pixel quantization with zero per-frame clustering overhead.
 */
function buildGlobalPalette(): Uint8Array {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = Math.round((r * 255) / 5);
        pal[idx++] = Math.round((g * 255) / 5);
        pal[idx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round(((i + 1) * 255) / 41);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

function quantizeRgbaToPalette(rgba: Uint8ClampedArray, width: number, height: number, dither: boolean): Uint8Array {
  const n = width * height;
  const indices = new Uint8Array(n);
  // 2×2 Bayer threshold matrix for crisp optional ordered dithering
  const bayer = [
    [-12, 12],
    [4, -4],
  ];

  for (let y = 0; y < height; y++) {
    const rowShift = dither ? bayer[y & 1] : null;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const off = i * 4;
      const bias = rowShift ? rowShift[x & 1] : 0;
      const r = Math.min(255, Math.max(0, rgba[off] + bias));
      const g = Math.min(255, Math.max(0, rgba[off + 1] + bias));
      const b = Math.min(255, Math.max(0, rgba[off + 2] + bias));

      const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
      if (maxDiff < 10 && r > 6 && r < 249) {
        const grayIdx = Math.min(39, Math.max(0, Math.round((r * 41) / 255) - 1));
        indices[i] = 216 + grayIdx;
      } else {
        const ri = Math.round((r * 5) / 255);
        const gi = Math.round((g * 5) / 255);
        const bi = Math.round((b * 5) / 255);
        indices[i] = ri * 36 + gi * 6 + bi;
      }
    }
  }
  return indices;
}

/**
 * Standard GIF LZW encoder (minCodeSize = 8) emitting sub-blocked byte stream.
 */
function encodeLzw(indices: Uint8Array): number[] {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const out: number[] = [minCodeSize];
  const block: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const flushBlock = () => {
    if (block.length === 0) return;
    out.push(block.length, ...block);
    block.length = 0;
  };

  const emitCode = (code: number, codeSize: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      block.push(bitBuf & 0xff);
      if (block.length === 255) flushBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const table = new Map<number, number>();

  emitCode(clearCode, codeSize);

  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      emitCode(prefix, codeSize);
      if (nextCode < 4096) {
        table.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode, codeSize);
        table.clear();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  emitCode(prefix, codeSize);
  emitCode(eoiCode, codeSize);
  if (bitCount > 0) {
    block.push(bitBuf & 0xff);
  }
  flushBlock();
  out.push(0); // block terminator
  return out;
}

/**
 * Pure offline GIF89a animated exporter rendering frames through `OffscreenRenderHost`.
 * Downloads a genuine `.gif` file and returns a session-lived `blob:` URL for `/videos`.
 */
export async function exportGifInBrowser(opts: GifExportOptions): Promise<string> {
  const targetH = opts.resolution === '480p' ? 480 : opts.resolution === '720p' ? 720 : 1080;
  const aspect = opts.comp.width / Math.max(1, opts.comp.height);
  const width = Math.max(64, Math.round((targetH * aspect) / 2) * 2);
  const height = Math.max(64, Math.round(targetH / 2) * 2);

  const totalDuration = Math.max(
    0.5,
    opts.comp.shots.reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 0),
  );
  const fps = Math.max(5, Math.min(30, Math.round(opts.fps)));
  const totalFrames = Math.max(1, Math.round(totalDuration * fps));
  const delayCs = Math.max(2, Math.round(100 / fps)); // centiseconds

  const host = new OffscreenRenderHost(width, height);
  const scratch = document.createElement('canvas');
  scratch.width = width;
  scratch.height = height;
  const sCtx = scratch.getContext('2d', { willReadFrequently: true });
  if (!sCtx) {
    host.dispose();
    throw new Error('2D canvas unavailable for GIF export');
  }

  const palette = buildGlobalPalette();
  const chunks: Uint8Array[] = [];

  // GIF89a Header + Logical Screen Descriptor (Global Color Table = 256 colors)
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // "GIF89a"
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf7; // Global Color Table flag=1, colorRes=7, sort=0, size=7 (256 colors)
  header[11] = 0; // background color index
  header[12] = 0; // pixel aspect ratio
  chunks.push(header, palette);

  // NETSCAPE 2.0 Application Extension (infinite loop unless disableLoop is enabled)
  if (!opts.disableLoop) {
    chunks.push(
      new Uint8Array([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00,
      ]),
    );
  }

  try {
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      const frameCanvas = host.renderFrame(opts.comp, t, width, height);
      sCtx.clearRect(0, 0, width, height);
      sCtx.drawImage(frameCanvas, 0, 0, width, height);
      const rgba = sCtx.getImageData(0, 0, width, height).data;
      const indexed = quantizeRgbaToPalette(rgba, width, height, Boolean(opts.highQuality));

      // Graphic Control Extension (frame delay)
      chunks.push(
        new Uint8Array([
          0x21, 0xf9, 0x04, 0x04,
          delayCs & 0xff, (delayCs >> 8) & 0xff,
          0x00, 0x00,
        ]),
      );

      // Image Descriptor
      chunks.push(
        new Uint8Array([
          0x2c,
          0x00, 0x00, 0x00, 0x00,
          width & 0xff, (width >> 8) & 0xff,
          height & 0xff, (height >> 8) & 0xff,
          0x00,
        ]),
      );

      // LZW-compressed image data
      chunks.push(new Uint8Array(encodeLzw(indexed)));

      opts.onProgress?.(Math.min(99, Math.round(((f + 1) / totalFrames) * 100)));
      if (f % 4 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    chunks.push(new Uint8Array([0x3b])); // GIF Trailer
    opts.onProgress?.(100);

    const blob = new Blob(chunks as BlobPart[], { type: 'image/gif' });
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${opts.comp.name.replace(/\s+/g, '-').toLowerCase()}-${opts.resolution}.gif`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 5_000);

    return URL.createObjectURL(blob);
  } finally {
    host.dispose();
  }
}
