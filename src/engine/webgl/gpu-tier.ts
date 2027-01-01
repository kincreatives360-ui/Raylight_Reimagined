/**
 * Lightweight 4-tier GPU hardware classifier (`desktop | mobile | weak | fallback`)
 * modeled on the MIT `GPUTierDetector` architecture.
 * Runs before or alongside renderer boot to cap DPR and detect WebGPU capability.
 */

import { probeWebGLHardware } from '@/engine/webgl/webgl-probe';

export type GpuTierName = 'Low' | 'Medium' | 'High';
export const GPU_TIER_DPR_CAP: Record<GpuTierName, number> = { Low: 1, Medium: 1.5, High: 2 };
export type GpuDeviceClass = 'fallback' | 'weak' | 'mobile' | 'desktop';

export interface GpuTierResult {
  tier: GpuTierName;
  level: 0 | 1 | 2;
  deviceClass: GpuDeviceClass;
  webgpuAvailable: boolean;
  mobile: boolean;
  recommendedDprCap: number;
  reasons: string[];
}

const MOBILE_VENDORS = ['arm', 'img-tec', 'qualcomm', 'samsung', 'huawei', 'broadcom'];
const WEAK_ARM = ['midgard', 'bifrost'];
const WEAK_QUALCOMM = ['adreno-4xx', 'adreno-5xx', 'adreno-6xx'];
const SOFTWARE_ARCHS = ['swiftshader', 'software'];
const OLD_INTEL = ['gen-7', 'gen-8', 'gen-9', 'gen-11', 'gen-12-lp', 'xe-lpg'];

interface GpuAdapterLike {
  info?: { vendor?: string; architecture?: string; isFallbackAdapter?: boolean };
  isFallbackAdapter?: boolean;
  limits?: { maxComputeInvocationsPerWorkgroup?: number };
}

interface NavigatorWithGpu {
  userAgent?: string;
  maxTouchPoints?: number;
  gpu?: {
    requestAdapter: (opts?: { powerPreference?: string }) => Promise<GpuAdapterLike | null>;
  };
  userAgentData?: { mobile?: boolean; platform?: string };
  deviceMemory?: number;
  hardwareConcurrency?: number;
}

let cachedTierPromise: Promise<GpuTierResult> | null = null;

export function detectGpuTier(): Promise<GpuTierResult> {
  if (cachedTierPromise) return cachedTierPromise;
  cachedTierPromise = runDetection();
  return cachedTierPromise;
}

async function runDetection(): Promise<GpuTierResult> {
  const reasons: string[] = [];
  if (typeof navigator === 'undefined') {
    return {
      tier: 'Medium',
      level: 1,
      deviceClass: 'fallback',
      webgpuAvailable: false,
      mobile: false,
      recommendedDprCap: 1.5,
      reasons: ['headless/SSR environment'],
    };
  }

  const nav = navigator as unknown as NavigatorWithGpu;
  const ua = nav.userAgent ?? '';
  const touch = (nav.maxTouchPoints ?? 0) > 1;
  const appleTouch = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch);
  const mobile = nav.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod/.test(ua) || appleTouch;

  let adapter: Awaited<ReturnType<NonNullable<NavigatorWithGpu['gpu']>['requestAdapter']>> = null;
  if (nav.gpu) {
    try {
      adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
    } catch {
      adapter = null;
    }
  }

  const webgpuAvailable = adapter !== null;
  const vendor = (adapter?.info?.vendor ?? '').toLowerCase();
  const arch = (adapter?.info?.architecture ?? '').toLowerCase();
  const isFallback = Boolean(adapter?.info?.isFallbackAdapter ?? adapter?.isFallbackAdapter);
  const maxInvocations = adapter?.limits?.maxComputeInvocationsPerWorkgroup;

  let deviceClass: GpuDeviceClass = 'desktop';
  if (!webgpuAvailable) {
    const webgl = probeWebGLHardware();
    deviceClass = webgl.hardwareClass === 'hardware' ? 'mobile' : webgl.hardwareClass === 'slow' ? 'weak' : 'fallback';
    reasons.push('WebGPU adapter unavailable (using WebGL2)');
    reasons.push(`WebGL2 hardware: ${webgl.hardwareClass}`);
  } else if (isFallback || SOFTWARE_ARCHS.includes(arch) || vendor === 'microsoft') {
    deviceClass = 'fallback';
    reasons.push(`software/fallback adapter (${vendor || 'unknown'} ${arch})`);
  } else if (mobile || (MOBILE_VENDORS.includes(vendor) && !/Windows/.test(ua))) {
    const isWeak =
      vendor === 'img-tec' ||
      vendor === 'broadcom' ||
      (vendor === 'arm' && WEAK_ARM.includes(arch)) ||
      (vendor === 'qualcomm' && WEAK_QUALCOMM.includes(arch)) ||
      (typeof maxInvocations === 'number' && maxInvocations < 1024);
    deviceClass = isWeak ? 'weak' : 'mobile';
    reasons.push(`${vendor || 'mobile'} GPU on mobile/handheld`);
  } else if (vendor === 'intel' && OLD_INTEL.includes(arch)) {
    deviceClass = 'mobile';
    reasons.push(`integrated Intel ${arch}`);
  } else {
    deviceClass = 'desktop';
    reasons.push(`${vendor || 'discrete'} desktop GPU`);
  }

  // Memory / core penalties (non-WebKit)
  const isWebKit = appleTouch || (/AppleWebKit/.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua));
  if (deviceClass === 'desktop' && typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
    deviceClass = 'mobile';
    reasons.push(`deviceMemory ${nav.deviceMemory}GB <= 4GB`);
  }
  if (deviceClass === 'desktop' && !isWebKit && typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
    deviceClass = 'mobile';
    reasons.push(`hardwareConcurrency ${nav.hardwareConcurrency} <= 4`);
  }

  const level: 0 | 1 | 2 = deviceClass === 'desktop' ? 2 : deviceClass === 'mobile' ? 1 : 0;
  const tier: GpuTierName = level === 2 ? 'High' : level === 1 ? 'Medium' : 'Low';
  const recommendedDprCap = GPU_TIER_DPR_CAP[tier];

  return {
    tier,
    level,
    deviceClass,
    webgpuAvailable,
    mobile,
    recommendedDprCap,
    reasons,
  };
}
