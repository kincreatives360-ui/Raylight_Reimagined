import type { CompBackground, MediaAsset } from '@/model/project-document';

export interface CuratedBackgroundPreset {
  id: string;
  name: string;
  c0: string;
  c1: string;
  c2: string;
  style: 'wave' | 'radial' | 'grid' | 'streak';
}

/**
 * 18 curated background image presets matching raylight.app's Background Image picker.
 * Rendered offline via deterministic 2D Canvas / SVG data URLs so presets load with zero network dependency.
 */
export const CURATED_BACKGROUND_IMAGES: readonly CuratedBackgroundPreset[] = [
  { id: 'bg-1', name: 'Bg 1', c0: '#090D16', c1: '#1E3A8A', c2: '#60A5FA', style: 'wave' },
  { id: 'bg-2', name: 'Bg 2', c0: '#0F172A', c1: '#4C1D95', c2: '#C084FC', style: 'radial' },
  { id: 'bg-3', name: 'Bg 3', c0: '#18181B', c1: '#3F3F46', c2: '#A1A1AA', style: 'streak' },
  { id: 'bg-4', name: 'Bg 4', c0: '#042F2E', c1: '#0F766E', c2: '#5EEAD4', style: 'wave' },
  { id: 'bg-5', name: 'Bg 5', c0: '#1E1B4B', c1: '#4338CA', c2: '#F472B6', style: 'radial' },
  { id: 'bg-6', name: 'Bg 6', c0: '#1C1917', c1: '#9A3412', c2: '#FDBA74', style: 'wave' },
  { id: 'bg-7', name: 'Bg 7', c0: '#09090B', c1: '#27272A', c2: '#E4E4E7', style: 'grid' },
  { id: 'bg-8', name: 'Bg 8', c0: '#0C4A6E', c1: '#0284C7', c2: '#BAE6FD', style: 'streak' },
  { id: 'bg-9', name: 'Bg 9', c0: '#3B0764', c1: '#9333EA', c2: '#FDE047', style: 'radial' },
  { id: 'bg-10', name: 'Bg 10', c0: '#14532D', c1: '#16A34A', c2: '#BBF7D0', style: 'wave' },
  { id: 'blue-distortion-2', name: 'Blue Distortion 2', c0: '#020617', c1: '#1D4ED8', c2: '#38BDF8', style: 'streak' },
  { id: 'cube-mono', name: 'Cube Mono', c0: '#0A0A0B', c1: '#27272A', c2: '#D4D4D8', style: 'grid' },
  { id: 'glaze-1', name: 'Glaze 1', c0: '#1F122B', c1: '#BE185D', c2: '#F9A8D4', style: 'wave' },
  { id: 'glaze-2', name: 'Glaze 2', c0: '#0F172A', c1: '#0D9488', c2: '#A7F3D0', style: 'radial' },
  { id: 'loupe', name: 'Loupe', c0: '#0B0B10', c1: '#4F46E5', c2: '#818CF8', style: 'radial' },
  { id: 'mono-dark-distortion-2', name: 'Mono Dark Distortion 2', c0: '#050506', c1: '#18181B', c2: '#52525B', style: 'streak' },
  { id: 'mono-light-distortion-1', name: 'Mono Light Distortion 1', c0: '#D4D4D8', c1: '#F4F4F5', c2: '#A1A1AA', style: 'wave' },
  { id: 'red-distortion-2', name: 'Red Distortion 2', c0: '#090204', c1: '#991B1B', c2: '#F43F5E', style: 'streak' },
];

const presetUrlCache = new Map<string, string>();

export function getCuratedBackgroundPreset(presetId?: string): CuratedBackgroundPreset {
  return CURATED_BACKGROUND_IMAGES.find((p) => p.id === presetId) ?? CURATED_BACKGROUND_IMAGES[0];
}

/**
 * Generates and caches a crisp 16:9 data URL for any of the 18 curated background presets.
 */
export function getCuratedBackgroundUrl(presetId?: string): string {
  const preset = getCuratedBackgroundPreset(presetId);
  const cached = presetUrlCache.get(preset.id);
  if (cached) return cached;

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 640, 360);
      grad.addColorStop(0, preset.c0);
      grad.addColorStop(0.55, preset.c1);
      grad.addColorStop(1, preset.c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 640, 360);

      if (preset.style === 'radial') {
        const rg = ctx.createRadialGradient(360, 170, 16, 320, 180, 290);
        rg.addColorStop(0, `${preset.c2}cc`);
        rg.addColorStop(0.5, `${preset.c1}66`);
        rg.addColorStop(1, `${preset.c0}00`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, 640, 360);
      } else if (preset.style === 'wave') {
        ctx.globalAlpha = 0.38;
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? preset.c2 : preset.c1;
          ctx.beginPath();
          ctx.moveTo(0, 120 + i * 55);
          ctx.bezierCurveTo(180, 40 + i * 40, 420, 260 - i * 35, 640, 140 + i * 45);
          ctx.lineTo(640, 360);
          ctx.lineTo(0, 360);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (preset.style === 'streak') {
        ctx.globalAlpha = 0.32;
        for (let i = -3; i < 12; i++) {
          ctx.fillStyle = i % 2 === 0 ? preset.c2 : preset.c0;
          ctx.beginPath();
          ctx.moveTo(i * 68, 0);
          ctx.lineTo(i * 68 + 38, 0);
          ctx.lineTo(i * 68 - 90, 360);
          ctx.lineTo(i * 68 - 128, 360);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = `${preset.c2}40`;
        ctx.lineWidth = 1.5;
        for (let x = 0; x <= 640; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 360);
          ctx.stroke();
        }
        for (let y = 0; y <= 360; y += 40) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(640, y);
          ctx.stroke();
        }
      }

      const dataUrl = canvas.toDataURL('image/png');
      presetUrlCache.set(preset.id, dataUrl);
      return dataUrl;
    }
  }

  // Headless Node/SSR SVG fallback
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${preset.c0}"/><stop offset="55%" stop-color="${preset.c1}"/><stop offset="100%" stop-color="${preset.c2}"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/></svg>`;
  const svgUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  presetUrlCache.set(preset.id, svgUrl);
  return svgUrl;
}

export function resolveImageBackgroundUrl(
  bg: Extract<CompBackground, { type: 'image' }>,
  assets: Record<string, MediaAsset> = {},
): string {
  if (bg.assetId && assets[bg.assetId]?.url) {
    return assets[bg.assetId].url;
  }
  return getCuratedBackgroundUrl(bg.presetId ?? 'bg-1');
}
