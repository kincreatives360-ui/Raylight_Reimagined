export interface ScopeAnalysisResult {
  histR: Uint32Array;
  histG: Uint32Array;
  histB: Uint32Array;
  histLuma: Uint32Array;
  paradeCols: number;
  paradeR: Float32Array; // average normalized 0..1 per column
  paradeG: Float32Array;
  paradeB: Float32Array;
  vectorPoints: Float32Array; // packed [cb, cr] pairs in [-0.5, 0.5]
}

/**
 * High-speed pixel analyzer computing live RGB Parade, Vectorscope (Cb/Cr),
 * and 256-bin RGB/Luma Histogram from a downscaled RGBA buffer (<4ms) (Stage S13 F-098).
 */
export function analyzePixelsForScopes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  paradeCols = 64,
): ScopeAnalysisResult {
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  const histLuma = new Uint32Array(256);

  const paradeR = new Float32Array(paradeCols);
  const paradeG = new Float32Array(paradeCols);
  const paradeB = new Float32Array(paradeCols);
  const paradeCounts = new Uint32Array(paradeCols);

  const maxVecSamples = 1024;
  const totalPixels = Math.max(1, width * height);
  const stride = Math.max(1, Math.floor(totalPixels / maxVecSamples));
  const vecList: number[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pIdx = y * width + x;
      const off = pIdx * 4;
      const r = rgba[off] ?? 0;
      const g = rgba[off + 1] ?? 0;
      const b = rgba[off + 2] ?? 0;
      const luma = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));

      histR[r]++;
      histG[g]++;
      histB[b]++;
      histLuma[luma]++;

      const col = Math.min(paradeCols - 1, Math.floor((x / Math.max(1, width)) * paradeCols));
      paradeR[col] += r / 255;
      paradeG[col] += g / 255;
      paradeB[col] += b / 255;
      paradeCounts[col]++;

      if (pIdx % stride === 0 && vecList.length < maxVecSamples * 2) {
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        // BT.709 Cb / Cr chroma coordinates
        const cb = -0.1146 * rn - 0.3854 * gn + 0.5 * bn;
        const cr = 0.5 * rn - 0.4542 * gn - 0.0458 * bn;
        vecList.push(cb, cr);
      }
    }
  }

  for (let c = 0; c < paradeCols; c++) {
    const cnt = Math.max(1, paradeCounts[c]);
    paradeR[c] /= cnt;
    paradeG[c] /= cnt;
    paradeB[c] /= cnt;
  }

  return {
    histR,
    histG,
    histB,
    histLuma,
    paradeCols,
    paradeR,
    paradeG,
    paradeB,
    vectorPoints: new Float32Array(vecList),
  };
}
