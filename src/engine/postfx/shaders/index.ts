import { COLOR_ADJUSTMENT_SHADERS } from '@/engine/postfx/shaders/color-adjustments';
import { COLOR_ADVANCED_SHADERS } from '@/engine/postfx/shaders/color-advanced';
import { OPTICAL_CORE_SHADERS } from '@/engine/postfx/shaders/optical-core';
import { OPTICAL_LENS_SHADERS } from '@/engine/postfx/shaders/optical-lens';
import { STYLIZE_DISTORT_SHADERS } from '@/engine/postfx/shaders/stylize-distort';
import type { PostEffectId } from '@/model/project-document';

export const POST_EFFECT_SHADERS: Record<PostEffectId, string> = {
  ...OPTICAL_CORE_SHADERS,
  ...OPTICAL_LENS_SHADERS,
  ...COLOR_ADVANCED_SHADERS,
  ...COLOR_ADJUSTMENT_SHADERS,
  ...STYLIZE_DISTORT_SHADERS,
} as Record<PostEffectId, string>;
