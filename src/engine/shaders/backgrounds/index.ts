import { GEOMETRIC_SHADERS } from '@/engine/shaders/backgrounds/pack-geometric';
import { OPTICAL_SHADERS } from '@/engine/shaders/backgrounds/pack-optical';
import { ORGANIC_SHADERS } from '@/engine/shaders/backgrounds/pack-organic';
import type { BackgroundShaderDefinition } from '@/engine/shaders/backgrounds/types';
import type { BackgroundShaderId } from '@/model/project-document';

export const ALL_BACKGROUND_SHADERS: BackgroundShaderDefinition[] = [
  ...ORGANIC_SHADERS,
  ...OPTICAL_SHADERS,
  ...GEOMETRIC_SHADERS,
];

export const BACKGROUND_SHADER_MAP: Record<BackgroundShaderId, BackgroundShaderDefinition> =
  Object.fromEntries(ALL_BACKGROUND_SHADERS.map((s) => [s.id, s])) as Record<
    BackgroundShaderId,
    BackgroundShaderDefinition
  >;

export function getBackgroundShader(id: BackgroundShaderId): BackgroundShaderDefinition {
  return BACKGROUND_SHADER_MAP[id] ?? BACKGROUND_SHADER_MAP.Silk;
}
