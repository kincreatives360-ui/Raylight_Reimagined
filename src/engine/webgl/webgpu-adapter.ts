/**
 * Lazy-loaded WebGPU probe & device-loss lifecycle adapter (`three/webgpu`).
 * Strictly uses dynamic `import('three/webgpu')` so WebGPU/TSL code NEVER inflates
 * the initial WebGL2 JS bundle (Rule F1 <= 200 KB gz).
 */

export interface WebGPUProbeResult {
  supported: boolean;
  isWebGPUBackend: boolean;
  reason: string;
}

/**
 * Probes WebGPU adapter & `WebGPURenderer` initialization with an unmount-race guard (Rule F2)
 * and `device.lost` recovery hook (Rule F5).
 */
export async function probeWebGPUBackend(
  isDisposed: () => boolean,
  onDeviceLost?: (message: string) => void,
): Promise<WebGPUProbeResult> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return { supported: false, isWebGPUBackend: false, reason: 'navigator.gpu unavailable' };
  }

  try {
    const webgpuMod = await import('three/webgpu');
    if (isDisposed()) {
      return { supported: false, isWebGPUBackend: false, reason: 'unmounted during dynamic import' };
    }

    const WebGPURendererCtor = webgpuMod.WebGPURenderer;
    if (!WebGPURendererCtor) {
      return { supported: false, isWebGPUBackend: false, reason: 'WebGPURenderer export missing' };
    }

    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 4;
    probeCanvas.height = 4;
    const probeRenderer = new WebGPURendererCtor({
      canvas: probeCanvas,
      antialias: false,
      powerPreference: 'high-performance',
    });

    await probeRenderer.init();
    if (isDisposed()) {
      probeRenderer.dispose();
      return { supported: false, isWebGPUBackend: false, reason: 'unmounted during renderer.init()' };
    }

    const backend = probeRenderer.backend as unknown as {
      isWebGPUBackend?: boolean;
      device?: { lost?: Promise<{ message?: string }> };
    };
    const isWebGPU = Boolean(backend?.isWebGPUBackend);

    if (isWebGPU && backend.device?.lost && onDeviceLost) {
      backend.device.lost.then((info) => {
        if (!isDisposed()) {
          onDeviceLost(info?.message ?? 'WebGPU device lost');
        }
      });
    }

    probeRenderer.dispose();
    return {
      supported: isWebGPU,
      isWebGPUBackend: isWebGPU,
      reason: isWebGPU ? 'WebGPU hardware backend verified' : 'WebGPURenderer fell back to WebGL2',
    };
  } catch (err) {
    return {
      supported: false,
      isWebGPUBackend: false,
      reason: err instanceof Error ? err.message : 'WebGPU initialization failed',
    };
  }
}
