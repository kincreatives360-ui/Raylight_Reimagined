import { OffscreenRenderHost } from '@/engine/webgl/OffscreenRenderHost';
import type { CompNode } from '@/model/project-document';

export type ImageExportFormat = 'png' | 'jpg' | 'webp';
export type ImageExportDestination = 'file' | 'clipboard';

export interface ImageExportOptions {
  comp: CompNode;
  timeSec: number;
  scale: 1 | 2 | 3;
  format: ImageExportFormat;
  destination: ImageExportDestination;
}

const MIME_MAP: Record<ImageExportFormat, 'image/png' | 'image/jpeg' | 'image/webp'> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

/**
 * Deterministic playhead frame capture at 1x/2x/3x scale to PNG/JPG/WebP,
 * saving to File or copying directly to system Clipboard.
 */
export async function exportCompImage(opts: ImageExportOptions): Promise<{ width: number; height: number }> {
  const width = Math.round(opts.comp.width * opts.scale);
  const height = Math.round(opts.comp.height * opts.scale);
  const host = new OffscreenRenderHost(width, height);

  try {
    const canvas = host.renderFrame(opts.comp, opts.timeSec, width, height);
    const mime = opts.destination === 'clipboard' ? 'image/png' : MIME_MAP[opts.format];

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
    if (!blob) throw new Error('Failed to encode image frame');

    if (opts.destination === 'clipboard') {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image write is not supported in this browser');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { width, height };
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${opts.comp.name.replace(/\s+/g, '-').toLowerCase()}-${opts.scale}x.${opts.format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { width, height };
  } finally {
    host.dispose();
  }
}
