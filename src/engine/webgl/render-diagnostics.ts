import type { RenderPassName } from '@/engine/webgl/pass-controller';

export interface RenderMetrics {
  backend: string;
  hardwareClass: string | null;
  gpuTier: string | null;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  width: number;
  height: number;
  drawingBufferWidth: number;
  drawingBufferHeight: number;
  dpr: number;
}

export interface RenderDiagnostics {
  seek: (timeSec: number, pass?: RenderPassName) => void;
  setPass: (pass: RenderPassName) => RenderPassName;
  getPass: () => RenderPassName;
  getMetrics: () => RenderMetrics;
}

/** Restore the global only if this renderer still owns it. */
export function publishRenderDiagnostics(api: RenderDiagnostics): () => void {
  const host = window as Window & { __KINO_RENDER__?: RenderDiagnostics };
  host.__KINO_RENDER__ = api;
  return () => {
    if (host.__KINO_RENDER__ === api) delete host.__KINO_RENDER__;
  };
}
