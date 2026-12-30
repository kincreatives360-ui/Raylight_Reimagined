import type { DeviceFrameModel } from '@/model/project-document';

export interface DeviceFrameSpec {
  model: DeviceFrameModel;
  bezelPx: number;
  depthPx: number;
  cornerRadiusPct: number;
  defaultBodyHex: string;
  hasDynamicIsland: boolean;
  hasKeyboardBase: boolean;
  hasBrowserChrome: boolean;
}

/**
 * Exact catalog of all 8 empirically observed Raylight Device Frame models.
 */
export const DEVICE_FRAME_SPECS: Record<DeviceFrameModel, DeviceFrameSpec> = {
  iPhone: {
    model: 'iPhone',
    bezelPx: 22,
    depthPx: 34,
    cornerRadiusPct: 18,
    defaultBodyHex: '232428',
    hasDynamicIsland: true,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
  Galaxy: {
    model: 'Galaxy',
    bezelPx: 16,
    depthPx: 30,
    cornerRadiusPct: 10,
    defaultBodyHex: '1E2025',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
  iPad: {
    model: 'iPad',
    bezelPx: 32,
    depthPx: 26,
    cornerRadiusPct: 8,
    defaultBodyHex: '2C2E33',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
  MacBook: {
    model: 'MacBook',
    bezelPx: 26,
    depthPx: 18,
    cornerRadiusPct: 4,
    defaultBodyHex: '32353B',
    hasDynamicIsland: false,
    hasKeyboardBase: true,
    hasBrowserChrome: false,
  },
  Display: {
    model: 'Display',
    bezelPx: 24,
    depthPx: 22,
    cornerRadiusPct: 2,
    defaultBodyHex: '2B2D31',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
  Browser: {
    model: 'Browser',
    bezelPx: 12,
    depthPx: 8,
    cornerRadiusPct: 4,
    defaultBodyHex: '1E1F24',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: true,
  },
  'Subway lightbox': {
    model: 'Subway lightbox',
    bezelPx: 44,
    depthPx: 56,
    cornerRadiusPct: 2,
    defaultBodyHex: '18191C',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
  Billboard: {
    model: 'Billboard',
    bezelPx: 52,
    depthPx: 68,
    cornerRadiusPct: 1,
    defaultBodyHex: '1A1B1E',
    hasDynamicIsland: false,
    hasKeyboardBase: false,
    hasBrowserChrome: false,
  },
};

export const ALL_DEVICE_FRAME_MODELS: readonly DeviceFrameModel[] = Object.keys(
  DEVICE_FRAME_SPECS,
) as DeviceFrameModel[];
