import type { TypographyConfig } from '@/model/project-document';

export interface VariableAxisSpec {
  tag: 'wght' | 'wdth' | 'slnt' | 'opsz';
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  step: number;
}

export interface OpenTypeFeatureSpec {
  tag: 'liga' | 'tnum' | 'smcp' | 'zero' | 'ss01';
  label: string;
  defaultEnabled: boolean;
}

export interface VariableFontDescriptor {
  family: string;
  axes: readonly VariableAxisSpec[];
  features: readonly OpenTypeFeatureSpec[];
}

const VARIABLE_FONTS: Record<string, VariableFontDescriptor> = {
  'Manrope Variable': {
    family: 'Manrope Variable',
    axes: [
      { tag: 'wght', label: 'Weight', min: 200, max: 800, defaultValue: 500, step: 1 },
    ],
    features: [
      { tag: 'liga', label: 'Standard ligatures', defaultEnabled: true },
      { tag: 'tnum', label: 'Tabular numbers', defaultEnabled: false },
      { tag: 'zero', label: 'Slashed zero', defaultEnabled: false },
    ],
  },
  'Montserrat Variable': {
    family: 'Montserrat Variable',
    axes: [
      { tag: 'wght', label: 'Weight', min: 100, max: 900, defaultValue: 500, step: 1 },
    ],
    features: [
      { tag: 'liga', label: 'Standard ligatures', defaultEnabled: true },
      { tag: 'tnum', label: 'Tabular numbers', defaultEnabled: false },
      { tag: 'smcp', label: 'Small caps', defaultEnabled: false },
    ],
  },
  Inter: {
    family: 'Inter',
    axes: [
      { tag: 'wght', label: 'Weight', min: 100, max: 900, defaultValue: 500, step: 1 },
      { tag: 'opsz', label: 'Optical size', min: 14, max: 32, defaultValue: 16, step: 1 },
      { tag: 'slnt', label: 'Slant', min: -10, max: 0, defaultValue: 0, step: 0.5 },
    ],
    features: [
      { tag: 'liga', label: 'Standard ligatures', defaultEnabled: true },
      { tag: 'tnum', label: 'Tabular numbers', defaultEnabled: false },
      { tag: 'zero', label: 'Slashed zero', defaultEnabled: false },
      { tag: 'ss01', label: 'Alternate digits (ss01)', defaultEnabled: false },
    ],
  },
  'Space Grotesk': {
    family: 'Space Grotesk',
    axes: [
      { tag: 'wght', label: 'Weight', min: 300, max: 700, defaultValue: 500, step: 1 },
    ],
    features: [
      { tag: 'liga', label: 'Standard ligatures', defaultEnabled: true },
      { tag: 'tnum', label: 'Tabular numbers', defaultEnabled: false },
      { tag: 'ss01', label: 'Stylistic set 1', defaultEnabled: false },
    ],
  },
};

const WEIGHT_MAP: Record<string, number> = {
  Thin: 100,
  ExtraLight: 200,
  Light: 300,
  Regular: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
  ExtraBold: 800,
  Black: 900,
};

export function resolveNamedFontWeight(weight: string): number {
  return WEIGHT_MAP[weight] ?? (Number(weight) || 500);
}

/**
 * Returns the variable-font axis and OpenType feature descriptor if `fontFamily` supports
 * variable axes / features, or `null` for static fonts without configurable axes.
 */
export function getVariableFontDescriptor(fontFamily: string): VariableFontDescriptor | null {
  return VARIABLE_FONTS[fontFamily] ?? null;
}

/**
 * Resolves the effective numeric font weight, preferring the persisted `wght` variable axis
 * when supported by the selected font family.
 */
export function resolveEffectiveFontWeight(config: TypographyConfig): number {
  const desc = getVariableFontDescriptor(config.fontFamily);
  const wghtAxis = desc?.axes.find((a) => a.tag === 'wght');
  const rawAxis = config.variableAxes?.wght;
  if (wghtAxis && typeof rawAxis === 'number' && Number.isFinite(rawAxis)) {
    return Math.round(Math.min(wghtAxis.max, Math.max(wghtAxis.min, rawAxis)));
  }
  return resolveNamedFontWeight(config.weight);
}

export function resolveVariableAxis(
  config: TypographyConfig,
  tag: VariableAxisSpec['tag'],
  fallback: number,
): number {
  const desc = getVariableFontDescriptor(config.fontFamily);
  const spec = desc?.axes.find((a) => a.tag === tag);
  if (!spec) return fallback;
  const v = config.variableAxes?.[tag];
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.min(spec.max, Math.max(spec.min, v));
  }
  return spec.defaultValue;
}

export function buildFontVariationSettings(config: TypographyConfig): string {
  const desc = getVariableFontDescriptor(config.fontFamily);
  if (!desc) return 'normal';
  const parts: string[] = [];
  for (const axis of desc.axes) {
    const val =
      axis.tag === 'wght'
        ? resolveEffectiveFontWeight(config)
        : resolveVariableAxis(config, axis.tag, axis.defaultValue);
    parts.push(`"${axis.tag}" ${val}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'normal';
}

export function buildFontFeatureSettings(config: TypographyConfig): string {
  const desc = getVariableFontDescriptor(config.fontFamily);
  if (!desc) return 'normal';
  const parts: string[] = [];
  for (const feat of desc.features) {
    const enabled = config.openTypeFeatures?.[feat.tag] ?? feat.defaultEnabled;
    parts.push(`"${feat.tag}" ${enabled ? 1 : 0}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'normal';
}
