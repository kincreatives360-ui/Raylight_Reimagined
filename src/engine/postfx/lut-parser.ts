export interface ParsedCubeLut {
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  data: Float32Array; // size * size * size * 3
}

/**
 * Standard Adobe/Resolve `.cube` 3D LUT parser (supports 17x17x17, 33x33x33, 65x65x65) (Stage S13 F-097).
 */
export function parseCubeLut(source: string, fallbackTitle = 'Custom LUT'): ParsedCubeLut {
  let title = fallbackTitle;
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('TITLE')) {
      title = line.replace(/^TITLE\s+/, '').replace(/^"|"$/g, '').trim() || fallbackTitle;
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = Number(line.split(/\s+/)[1]) || 0;
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        domainMin = [parts[0], parts[1], parts[2]];
      }
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const parts = line.split(/\s+/).slice(1).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        domainMax = [parts[0], parts[1], parts[2]];
      }
      continue;
    }
    const nums = line.split(/\s+/).map(Number);
    if (nums.length >= 3 && nums.slice(0, 3).every(Number.isFinite)) {
      values.push(nums[0], nums[1], nums[2]);
    }
  }

  if (size <= 1) {
    const inferred = Math.round(Math.cbrt(values.length / 3));
    size = inferred >= 2 ? inferred : 2;
  }

  const expected = size * size * size * 3;
  const data = new Float32Array(expected);
  for (let i = 0; i < Math.min(expected, values.length); i++) {
    data[i] = values[i];
  }

  return { title, size, domainMin, domainMax, data };
}

/**
 * Trilinear lookup in a parsed `.cube` 3D LUT for normalized RGB in [0, 1].
 */
export function sampleCubeLut(
  lut: ParsedCubeLut,
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const rx = Math.min(1, Math.max(0, (r - lut.domainMin[0]) / Math.max(1e-5, lut.domainMax[0] - lut.domainMin[0]))) * maxIdx;
  const gx = Math.min(1, Math.max(0, (g - lut.domainMin[1]) / Math.max(1e-5, lut.domainMax[1] - lut.domainMin[1]))) * maxIdx;
  const bx = Math.min(1, Math.max(0, (b - lut.domainMin[2]) / Math.max(1e-5, lut.domainMax[2] - lut.domainMin[2]))) * maxIdx;

  const r0 = Math.floor(rx);
  const g0 = Math.floor(gx);
  const b0 = Math.floor(bx);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const fr = rx - r0;
  const fg = gx - g0;
  const fb = bx - b0;

  const idx = (ri: number, gi: number, bi: number) => (bi * s * s + gi * s + ri) * 3;
  const out: [number, number, number] = [0, 0, 0];

  for (let c = 0; c < 3; c++) {
    const c000 = lut.data[idx(r0, g0, b0) + c];
    const c100 = lut.data[idx(r1, g0, b0) + c];
    const c010 = lut.data[idx(r0, g1, b0) + c];
    const c110 = lut.data[idx(r1, g1, b0) + c];
    const c001 = lut.data[idx(r0, g0, b1) + c];
    const c101 = lut.data[idx(r1, g0, b1) + c];
    const c011 = lut.data[idx(r0, g1, b1) + c];
    const c111 = lut.data[idx(r1, g1, b1) + c];

    const c00 = c000 * (1 - fr) + c100 * fr;
    const c10 = c010 * (1 - fr) + c110 * fr;
    const c01 = c001 * (1 - fr) + c101 * fr;
    const c11 = c011 * (1 - fr) + c111 * fr;
    const c0 = c00 * (1 - fg) + c10 * fg;
    const c1 = c01 * (1 - fg) + c11 * fg;
    out[c] = c0 * (1 - fb) + c1 * fb;
  }

  return out;
}
