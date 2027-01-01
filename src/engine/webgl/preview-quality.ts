import { GPU_TIER_DPR_CAP, type GpuTierName } from '@/engine/webgl/gpu-tier';
import type { PreviewResolution } from '@/stores/webgl-store';
import { previewResolutionToScale } from '@/engine/webgl/CameraController';

/** Apply the same device-pixel cap and preview scale to both graphics backends. */
export function previewDpr(resolution: PreviewResolution, tier: GpuTierName | null, deviceDpr: number): number {
  const cap = GPU_TIER_DPR_CAP[tier ?? 'Low'];
  const scale = resolution === 'auto'
    ? tier === 'High' ? 1 : tier === 'Medium' ? 0.75 : 0.5
    : previewResolutionToScale(resolution);
  return Math.min(Number.isFinite(deviceDpr) && deviceDpr > 0 ? deviceDpr : 1, cap) * scale;
}
