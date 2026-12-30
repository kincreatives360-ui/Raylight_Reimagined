export interface GradientStop {
  position: number; // 0..100
  color: string; // 6-char hex without '#'
  opacity: number; // 0..100
}

export type GradientMapPresetId = 'Sunwash' | 'Cyanotype' | 'Infrared' | 'Ember' | 'Moss';

export const GRADIENT_MAP_PRESETS: Record<GradientMapPresetId, readonly GradientStop[]> = {
  // Exact 8 stops from live Raylight reference screenshot
  Sunwash: [
    { position: 0, color: 'FB9C3F', opacity: 100 },
    { position: 22, color: 'F9AE73', opacity: 100 },
    { position: 36, color: 'F7B99D', opacity: 100 },
    { position: 50, color: 'F2C4CE', opacity: 100 },
    { position: 62, color: 'D6D8E7', opacity: 100 },
    { position: 74, color: 'D9E0E4', opacity: 100 },
    { position: 87, color: 'E4EDE8', opacity: 100 },
    { position: 100, color: 'F1F8E3', opacity: 100 },
  ],
  Cyanotype: [
    { position: 0, color: '071936', opacity: 100 },
    { position: 35, color: '1B4B7A', opacity: 100 },
    { position: 70, color: '5F9BC8', opacity: 100 },
    { position: 100, color: 'EBF4FA', opacity: 100 },
  ],
  Infrared: [
    { position: 0, color: '1A0526', opacity: 100 },
    { position: 30, color: '8C107B', opacity: 100 },
    { position: 65, color: 'D946EF', opacity: 100 },
    { position: 88, color: '38BDF8', opacity: 100 },
    { position: 100, color: 'E0F7FF', opacity: 100 },
  ],
  Ember: [
    { position: 0, color: '120705', opacity: 100 },
    { position: 32, color: '6B1D0E', opacity: 100 },
    { position: 66, color: 'D95B16', opacity: 100 },
    { position: 100, color: 'FDE68A', opacity: 100 },
  ],
  Moss: [
    { position: 0, color: '0A140B', opacity: 100 },
    { position: 35, color: '274725', opacity: 100 },
    { position: 72, color: '6E9648', opacity: 100 },
    { position: 100, color: 'E6F2B8', opacity: 100 },
  ],
};

export const GRADIENT_MAP_PRESET_IDS: readonly GradientMapPresetId[] = [
  'Sunwash',
  'Cyanotype',
  'Infrared',
  'Ember',
  'Moss',
] as const;

export function getPresetStops(preset: string): GradientStop[] {
  const key = (preset in GRADIENT_MAP_PRESETS ? preset : 'Sunwash') as GradientMapPresetId;
  return GRADIENT_MAP_PRESETS[key].map((s) => ({ ...s }));
}

export function parseGradientStops(stopsJson: unknown, preset = 'Sunwash'): GradientStop[] {
  if (typeof stopsJson === 'string' && stopsJson.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(stopsJson) as unknown[];
      const valid = parsed
        .filter(
          (item): item is GradientStop =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as GradientStop).position === 'number' &&
            typeof (item as GradientStop).color === 'string',
        )
        .map((s) => ({
          position: Math.min(100, Math.max(0, Math.round(s.position))),
          color: s.color.replace(/^#/, '').toUpperCase().slice(0, 6).padEnd(6, '0'),
          opacity: Math.min(100, Math.max(0, Math.round(s.opacity ?? 100))),
        }));
      if (valid.length >= 2) {
        return valid.sort((a, b) => a.position - b.position);
      }
    } catch {
      // Fallback to preset
    }
  }
  return getPresetStops(preset);
}

export function serializeGradientStops(stops: GradientStop[]): string {
  return JSON.stringify(
    [...stops]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        position: Math.min(100, Math.max(0, Math.round(s.position))),
        color: s.color.replace(/^#/, '').toUpperCase().slice(0, 6).padEnd(6, '0'),
        opacity: Math.min(100, Math.max(0, Math.round(s.opacity))),
      })),
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '').padEnd(6, '0');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function buildGradientCss(stops: readonly GradientStop[]): string {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  const parts = sorted.map((s) => {
    const [r, g, b] = hexToRgb(s.color);
    const a = Math.min(1, Math.max(0, s.opacity / 100));
    return `rgba(${r}, ${g}, ${b}, ${a}) ${s.position}%`;
  });
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

/**
 * Rasterizes custom Gradient Map stops into a 256×1 RGBA8 LUT for smooth GPU sampling.
 */
export function buildGradientLutBytes(stops: readonly GradientStop[]): Uint8Array {
  const out = new Uint8Array(256 * 4);
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  if (sorted.length === 0) return out;

  for (let i = 0; i < 256; i++) {
    const pos = (i / 255) * 100;
    let left = sorted[0];
    let right = sorted[sorted.length - 1];
    for (let j = 0; j < sorted.length - 1; j++) {
      if (pos >= sorted[j].position && pos <= sorted[j + 1].position) {
        left = sorted[j];
        right = sorted[j + 1];
        break;
      }
    }
    if (pos <= sorted[0].position) {
      left = sorted[0];
      right = sorted[0];
    } else if (pos >= sorted[sorted.length - 1].position) {
      left = sorted[sorted.length - 1];
      right = sorted[sorted.length - 1];
    }

    const span = right.position - left.position;
    const t = span > 1e-4 ? (pos - left.position) / span : 0;
    const [lr, lg, lb] = hexToRgb(left.color);
    const [rr, rg, rb] = hexToRgb(right.color);
    const la = left.opacity / 100;
    const ra = right.opacity / 100;

    out[i * 4] = Math.round(lr + (rr - lr) * t);
    out[i * 4 + 1] = Math.round(lg + (rg - lg) * t);
    out[i * 4 + 2] = Math.round(lb + (rb - lb) * t);
    out[i * 4 + 3] = Math.round((la + (ra - la) * t) * 255);
  }
  return out;
}
