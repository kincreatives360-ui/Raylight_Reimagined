import { create } from 'zustand';
import type { ParsedCubeLut } from '@/engine/postfx/lut-parser';

export type GradeLookId =
  | 'None'
  | 'Cinema'
  | 'Dense print'
  | 'Premiere'
  | 'Vivid'
  | 'Soft cinema'
  | 'Warm film'
  | 'Golden hour'
  | 'Desert'
  | 'Velvet'
  | 'Teal & orange'
  | 'Arctic'
  | 'Overcast'
  | 'Cold war'
  | 'Night streets'
  | 'Neon noir'
  | 'Sodium'
  | 'Airy scan'
  | 'Warm scan'
  | 'Faded print'
  | 'Cool matte'
  | 'Drama'
  | 'Bleach bypass'
  | 'Silver'
  | 'Soft mono'
  | 'Cinematic Teal'
  | 'Warm Film'
  | 'Noir Contrast'
  | 'Pastel Matte'
  | 'Bleach Bypass';

export const LOOK_CATEGORIES: ReadonlyArray<{ category: string; looks: readonly GradeLookId[] }> = [
  { category: 'Film', looks: ['Cinema', 'Dense print', 'Premiere', 'Vivid', 'Soft cinema'] },
  { category: 'Warm', looks: ['Warm film', 'Golden hour', 'Desert', 'Velvet'] },
  { category: 'Cool', looks: ['Teal & orange', 'Arctic', 'Overcast', 'Cold war'] },
  { category: 'Night', looks: ['Night streets', 'Neon noir', 'Sodium'] },
  { category: 'Faded', looks: ['Airy scan', 'Warm scan', 'Faded print', 'Cool matte'] },
  { category: 'Drama & mono', looks: ['Drama', 'Bleach bypass', 'Silver', 'Soft mono'] },
];

export const LOOK_PRESETS: Partial<Record<GradeLookId, Partial<ColorGradeState>>> = {
  Cinema: { contrast: 114, saturation: 106, temp: -4 },
  'Dense print': { contrast: 126, saturation: 112, exposure: -0.1 },
  Premiere: { contrast: 118, saturation: 115, temp: 4 },
  Vivid: { contrast: 116, saturation: 132, vibrance: 18 },
  'Soft cinema': { contrast: 94, saturation: 96, exposure: 0.1 },
  'Warm film': { temp: 22, contrast: 110, saturation: 112 },
  'Golden hour': { temp: 32, tint: 6, saturation: 118, exposure: 0.15 },
  Desert: { temp: 26, contrast: 115, saturation: 92 },
  Velvet: { temp: 14, tint: 12, contrast: 108, saturation: 104 },
  'Teal & orange': { temp: -18, contrast: 118, saturation: 110 },
  Arctic: { temp: -30, tint: -4, contrast: 108, saturation: 90 },
  Overcast: { temp: -14, contrast: 92, saturation: 85 },
  'Cold war': { temp: -22, tint: -8, contrast: 122, saturation: 78 },
  'Night streets': { temp: -16, contrast: 124, exposure: -0.2, saturation: 110 },
  'Neon noir': { temp: -12, tint: 18, contrast: 132, saturation: 125 },
  Sodium: { temp: 36, tint: -10, contrast: 120, saturation: 105 },
  'Airy scan': { contrast: 86, saturation: 90, exposure: 0.25 },
  'Warm scan': { temp: 16, contrast: 88, saturation: 92, exposure: 0.15 },
  'Faded print': { contrast: 84, saturation: 82, exposure: 0.1 },
  'Cool matte': { temp: -14, contrast: 85, saturation: 84 },
  Drama: { contrast: 138, saturation: 88, exposure: -0.1 },
  'Bleach bypass': { saturation: 55, contrast: 138 },
  Silver: { saturation: 0, contrast: 130 },
  'Soft mono': { saturation: 0, contrast: 94, exposure: 0.1 },
  'Cinematic Teal': { temp: -18, contrast: 118, saturation: 108 },
  'Warm Film': { temp: 22, contrast: 110, saturation: 112 },
  'Noir Contrast': { saturation: 0, contrast: 145, exposure: -0.15 },
  'Pastel Matte': { contrast: 88, saturation: 85, exposure: 0.2 },
  'Bleach Bypass': { saturation: 55, contrast: 138 },
};

export const CAMERA_COLOR_SPACES = [
  'Standard (sRGB / Rec.709)',
  'Rec.709 (Gamma 2.4)',
  'DaVinci Wide Gamut / Intermediate',
  'Blackmagic Film Gen 5',
  'ACEScct',
  'S-Log3 / S-Gamut3.Cine',
  'S-Log3 / S-Gamut3',
  'LogC3 / ARRI Wide Gamut 3',
  'LogC4 / ARRI Wide Gamut 4',
  'V-Log / V-Gamut',
  'Canon Log 2 / Cinema Gamut',
  'Canon Log 3 / Cinema Gamut',
  'Log3G10 / REDWideGamutRGB',
  'Apple Log',
  'F-Log / F-Gamut',
  'F-Log2 / F-Gamut',
  'N-Log',
  'D-Log / D-Gamut',
  'Protune Flat',
  'HLG (Rec.2100)',
  'PQ (Rec.2100)',
] as const;

export type ToneMappingId =
  | 'Auto'
  | 'Soft highlights (DRT)'
  | 'Film'
  | 'LUT'
  | 'Off (for checking)'
  | 'ACES'
  | 'Filmic'
  | 'AgX'
  | 'Linear';

export type HueCurveMode =
  | 'Shift one color'
  | 'Saturate one color'
  | 'Brighten one color'
  | 'Saturation by brightness'
  | 'Saturation by saturation';

export interface MaskShapeNode {
  id: string;
  type: 'Circle' | 'Rectangle' | 'Gradient' | 'Polygon';
  name: string;
  enabled: boolean;
  invert: boolean;
  feather: number;
}

export interface GradeAdjustmentLayer {
  id: string;
  name: string;
  enabled: boolean;
  amount: number;
}

export interface FilmFinishConfig {
  stock: 'Daylight 250' | 'Tungsten 500' | 'Fine 50' | 'Muted';
  print: 'Standard print' | 'Premier print' | 'Soft print' | 'Negative scan';
  amount: number;
  halation: number;
  red: number;
  green: number;
  blue: number;
  density: number;
  exposure: number;
  bleach: number;
  halationSize: number;
}

export interface ColorWheelValue {
  x: number; // -1..1
  y: number; // -1..1
  luma: number; // -100..100
}

export interface CurveChannelPoints {
  shadows: number; // 0..1 (default 0.25)
  midtones: number; // 0..1 (default 0.5)
  highlights: number; // 0..1 (default 0.75)
}

export interface ColorGradeState {
  cameraColorSpace: string;
  dataLevels: 'Auto' | 'Video' | 'Full';
  look: GradeLookId;
  denoise: number; // 0..100 (legacy alias for denoiseLuma)
  denoiseLuma: number;
  denoiseColor: number;
  denoiseKeepDetail: number;
  denoiseAcrossFrames: boolean;
  adjustments: GradeAdjustmentLayer[];
  activeAdjustmentId: string | null;
  contrastMidpoint: number; // 0..100 (default 50)
  exposure: number; // -5..5 (default 0)
  contrast: number; // 0..200 (default 100)
  temp: number; // -100..100 (default 0)
  tint: number; // -100..100 (default 0)
  saturation: number; // 0..200 (default 100)
  vibrance: number; // -100..100 (default 0)
  wheelsEnabled: boolean;
  lift: ColorWheelValue;
  gamma: ColorWheelValue;
  gain: ColorWheelValue;
  offset: ColorWheelValue;
  curvesEnabled: boolean;
  curves: {
    master: CurveChannelPoints;
    r: CurveChannelPoints;
    g: CurveChannelPoints;
    b: CurveChannelPoints;
  };
  hueCurveMode: HueCurveMode;
  hueCurvePoints: number[]; // 6 points 0..1 (0.5 = neutral)
  maskEnabled: boolean;
  maskInvert: boolean;
  maskClipFrom: number;
  maskClipTo: number;
  maskDenoise: number;
  maskBlur: number;
  maskSpecks: number;
  maskHoles: number;
  maskShrinkGrow: number;
  maskColorEnabled: boolean;
  maskHue: number;
  maskHueWidth: number;
  maskHueEnabled: boolean;
  maskSatFrom: number;
  maskSatTo: number;
  maskSatEnabled: boolean;
  maskLumaFrom: number;
  maskLumaTo: number;
  maskLumaEnabled: boolean;
  maskShapes: MaskShapeNode[];
  lutEnabled: boolean;
  lutName: string | null;
  lutIntensity: number; // 0..100
  parsedLut: ParsedCubeLut | null;
  toneMapping: ToneMappingId;
  filmEnabled: boolean;
  filmConfig: FilmFinishConfig;
  finishEffects: string[];
}

export function createDefaultGrade(): ColorGradeState {
  return {
    cameraColorSpace: 'Standard (sRGB / Rec.709)',
    dataLevels: 'Auto',
    look: 'None',
    denoise: 0,
    denoiseLuma: 0,
    denoiseColor: 0,
    denoiseKeepDetail: 50,
    denoiseAcrossFrames: false,
    adjustments: [],
    activeAdjustmentId: null,
    contrastMidpoint: 50,
    exposure: 0,
    contrast: 100,
    temp: 0,
    tint: 0,
    saturation: 100,
    vibrance: 0,
    wheelsEnabled: false,
    lift: { x: 0, y: 0, luma: 0 },
    gamma: { x: 0, y: 0, luma: 0 },
    gain: { x: 0, y: 0, luma: 0 },
    offset: { x: 0, y: 0, luma: 0 },
    curvesEnabled: false,
    curves: {
      master: { shadows: 0.25, midtones: 0.5, highlights: 0.75 },
      r: { shadows: 0.25, midtones: 0.5, highlights: 0.75 },
      g: { shadows: 0.25, midtones: 0.5, highlights: 0.75 },
      b: { shadows: 0.25, midtones: 0.5, highlights: 0.75 },
    },
    hueCurveMode: 'Shift one color',
    hueCurvePoints: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    maskEnabled: false,
    maskInvert: false,
    maskClipFrom: 0,
    maskClipTo: 100,
    maskDenoise: 0,
    maskBlur: 0,
    maskSpecks: 0,
    maskHoles: 0,
    maskShrinkGrow: 0,
    maskColorEnabled: false,
    maskHue: 40,
    maskHueWidth: 22,
    maskHueEnabled: true,
    maskSatFrom: 8,
    maskSatTo: 100,
    maskSatEnabled: true,
    maskLumaFrom: 0,
    maskLumaTo: 100,
    maskLumaEnabled: false,
    maskShapes: [],
    lutEnabled: false,
    lutName: null,
    lutIntensity: 100,
    parsedLut: null,
    toneMapping: 'Auto',
    filmEnabled: false,
    filmConfig: {
      stock: 'Daylight 250',
      print: 'Standard print',
      amount: 100,
      halation: 35,
      red: 0,
      green: 0,
      blue: 0,
      density: 0,
      exposure: 0,
      bleach: 0,
      halationSize: 1.2,
    },
    finishEffects: [],
  };
}

export function isGradeModified(g: ColorGradeState): boolean {
  return (
    g.look !== 'None' ||
    g.denoise !== 0 ||
    g.denoiseLuma !== 0 ||
    g.denoiseColor !== 0 ||
    g.exposure !== 0 ||
    g.contrast !== 100 ||
    g.temp !== 0 ||
    g.tint !== 0 ||
    g.saturation !== 100 ||
    g.vibrance !== 0 ||
    g.wheelsEnabled ||
    g.curvesEnabled ||
    g.maskEnabled ||
    g.lutEnabled ||
    g.filmEnabled ||
    g.adjustments.length > 0 ||
    g.finishEffects.length > 0
  );
}

export interface VideoGradeStoreState {
  targetScope: 'shot' | 'layer';
  bypassGrade: boolean;
  showMask: boolean;
  showScopes: boolean;
  gradesByKey: Record<string, ColorGradeState>;
  keyframesByKey: Record<string, Record<string, number[]>>;
  clipboardGrade: ColorGradeState | null;

  setTargetScope: (scope: 'shot' | 'layer') => void;
  setBypassGrade: (bypass: boolean) => void;
  toggleBypassGrade: () => void;
  setShowMask: (show: boolean) => void;
  toggleShowMask: () => void;
  setShowScopes: (show: boolean) => void;
  toggleShowScopes: () => void;
  getGrade: (key: string) => ColorGradeState;
  patchGrade: (key: string, patch: Partial<ColorGradeState>) => void;
  resetGrade: (key: string) => void;
  copyGrade: (key: string) => void;
  pasteGrade: (key: string) => void;
  toggleGradeKeyframe: (key: string, prop: string, time: number) => boolean;
}

export const useVideoGradeStore = create<VideoGradeStoreState>((set, get) => ({
  targetScope: 'shot',
  bypassGrade: false,
  showMask: false,
  showScopes: true,
  gradesByKey: {},
  keyframesByKey: {},
  clipboardGrade: null,

  setTargetScope: (targetScope) => set({ targetScope }),
  setBypassGrade: (bypassGrade) => set({ bypassGrade }),
  toggleBypassGrade: () => set((s) => ({ bypassGrade: !s.bypassGrade })),
  setShowMask: (showMask) => set({ showMask }),
  toggleShowMask: () => set((s) => ({ showMask: !s.showMask })),
  setShowScopes: (showScopes) => set({ showScopes }),
  toggleShowScopes: () => set((s) => ({ showScopes: !s.showScopes })),

  getGrade: (key) => get().gradesByKey[key] ?? createDefaultGrade(),

  patchGrade: (key, patch) =>
    set((s) => {
      const current = s.gradesByKey[key] ?? createDefaultGrade();
      return {
        gradesByKey: {
          ...s.gradesByKey,
          [key]: { ...current, ...patch },
        },
      };
    }),

  resetGrade: (key) =>
    set((s) => ({
      gradesByKey: {
        ...s.gradesByKey,
        [key]: createDefaultGrade(),
      },
    })),

  copyGrade: (key) => {
    const g = get().getGrade(key);
    set({ clipboardGrade: { ...g, parsedLut: g.parsedLut } });
  },

  pasteGrade: (key) => {
    const clip = get().clipboardGrade;
    if (!clip) return;
    set((s) => ({
      gradesByKey: {
        ...s.gradesByKey,
        [key]: { ...clip },
      },
    }));
  },

  toggleGradeKeyframe: (key, prop, time) => {
    const rounded = Math.round(time * 100) / 100;
    const existing = get().keyframesByKey[key]?.[prop] ?? [];
    const hasAtTime = existing.some((t) => Math.abs(t - rounded) < 0.04);
    const nextTimes = hasAtTime
      ? existing.filter((t) => Math.abs(t - rounded) >= 0.04)
      : [...existing, rounded].sort((a, b) => a - b);
    set((s) => ({
      keyframesByKey: {
        ...s.keyframesByKey,
        [key]: {
          ...(s.keyframesByKey[key] ?? {}),
          [prop]: nextTimes,
        },
      },
    }));
    return !hasAtTime;
  },
}));
