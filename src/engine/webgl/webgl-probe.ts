/**
 * WebGL2 hardware capability & software-rasterizer probe modeled on raylight.app's
 * `webgl-probe` (`WEBGL_debug_renderer_info` + `failIfMajorPerformanceCaveat`).
 * Classifies the host GPU into `hardware | slow | software | none` and releases
 * the temporary probe context cleanly via `WEBGL_lose_context`.
 */

export type WebGLHardwareClass = 'hardware' | 'slow' | 'software' | 'none';

export interface WebGLProbeResult {
  hardwareClass: WebGLHardwareClass;
  renderer: string;
  vendor: string;
  isAngleMetal: boolean;
}

const SOFTWARE_RENDERER_PATTERN =
  /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;

let cachedProbe: WebGLProbeResult | null = null;

function readRendererInfo(gl: WebGL2RenderingContext): { renderer: string; vendor: string } {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
      const vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) ?? '');
      return { renderer, vendor };
    }
    return {
      renderer: String(gl.getParameter(gl.RENDERER) ?? ''),
      vendor: String(gl.getParameter(gl.VENDOR) ?? ''),
    };
  } catch {
    return { renderer: '', vendor: '' };
  }
}

function releaseContext(gl: WebGL2RenderingContext): void {
  try {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // Safe no-op if extension is unavailable
  }
}

export function probeWebGLHardware(): WebGLProbeResult {
  if (cachedProbe) return cachedProbe;

  if (typeof document === 'undefined') {
    cachedProbe = {
      hardwareClass: 'none',
      renderer: '',
      vendor: '',
      isAngleMetal: false,
    };
    return cachedProbe;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;

  // 1. Strict hardware probe (failIfMajorPerformanceCaveat: true)
  const strictGl = canvas.getContext('webgl2', {
    failIfMajorPerformanceCaveat: true,
    antialias: false,
    depth: false,
    stencil: false,
  }) as WebGL2RenderingContext | null;

  if (strictGl) {
    const info = readRendererInfo(strictGl);
    const isSoftware = SOFTWARE_RENDERER_PATTERN.test(info.renderer);
    const isAngleMetal = /ANGLE Metal/i.test(info.renderer);
    releaseContext(strictGl);
    cachedProbe = {
      hardwareClass: isSoftware ? 'software' : 'hardware',
      renderer: info.renderer,
      vendor: info.vendor,
      isAngleMetal,
    };
    return cachedProbe;
  }

  // 2. Permissive probe (failIfMajorPerformanceCaveat: false) -> slow or software
  const fallbackGl = canvas.getContext('webgl2', {
    failIfMajorPerformanceCaveat: false,
    antialias: false,
    depth: false,
    stencil: false,
  }) as WebGL2RenderingContext | null;

  if (fallbackGl) {
    const info = readRendererInfo(fallbackGl);
    const isSoftware = SOFTWARE_RENDERER_PATTERN.test(info.renderer);
    const isAngleMetal = /ANGLE Metal/i.test(info.renderer);
    releaseContext(fallbackGl);
    cachedProbe = {
      hardwareClass: isSoftware ? 'software' : 'slow',
      renderer: info.renderer,
      vendor: info.vendor,
      isAngleMetal,
    };
    return cachedProbe;
  }

  cachedProbe = {
    hardwareClass: 'none',
    renderer: '',
    vendor: '',
    isAngleMetal: false,
  };
  return cachedProbe;
}
