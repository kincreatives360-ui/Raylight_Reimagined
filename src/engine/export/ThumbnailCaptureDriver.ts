import { OffscreenRenderHost } from '@/engine/webgl/OffscreenRenderHost';
import type { CompNode } from '@/model/project-document';

/**
 * Mints 640x360 poster thumbnails for `/projects` dashboard cards.
 */
export function captureCompThumbnail(comp: CompNode, timeSec = 0): string {
  const host = new OffscreenRenderHost(640, 360);
  try {
    return host.captureDataUrl(comp, timeSec, 'image/webp', 640 / Math.max(1, comp.width));
  } finally {
    host.dispose();
  }
}
