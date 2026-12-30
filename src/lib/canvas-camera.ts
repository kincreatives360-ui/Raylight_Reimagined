export interface CanvasCamera {
  zoom: number; // 0.05 .. 16
  pan: { x: number; y: number };
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MIN_CANVAS_ZOOM = 0.05;
export const MAX_CANVAS_ZOOM = 16;

export function clampCanvasZoom(zoom: number): number {
  return Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, zoom));
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  camera: CanvasCamera,
): { x: number; y: number } {
  return {
    x: (screenX - camera.pan.x) / camera.zoom,
    y: (screenY - camera.pan.y) / camera.zoom,
  };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  camera: CanvasCamera,
): { x: number; y: number } {
  return {
    x: worldX * camera.zoom + camera.pan.x,
    y: worldY * camera.zoom + camera.pan.y,
  };
}

/**
 * Zooms while keeping the world point under (anchorX, anchorY) fixed on screen.
 */
export function zoomAtPoint(
  camera: CanvasCamera,
  nextZoomRaw: number,
  anchorX: number,
  anchorY: number,
): CanvasCamera {
  const nextZoom = clampCanvasZoom(nextZoomRaw);
  const worldBefore = screenToWorld(anchorX, anchorY, camera);
  return {
    zoom: nextZoom,
    pan: {
      x: anchorX - worldBefore.x * nextZoom,
      y: anchorY - worldBefore.y * nextZoom,
    },
  };
}

/**
 * Computes camera pan & zoom to fit a list of world rects inside a viewport with padding.
 */
export function fitBoundsToViewport(
  rects: Rect2D[],
  viewportWidth: number,
  viewportHeight: number,
  padding = 80,
): CanvasCamera {
  if (rects.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return { zoom: 0.25, pan: { x: viewportWidth / 2, y: viewportHeight / 2 } };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }

  const contentW = Math.max(1, maxX - minX);
  const contentH = Math.max(1, maxY - minY);
  const availW = Math.max(64, viewportWidth - padding * 2);
  const availH = Math.max(64, viewportHeight - padding * 2);

  const zoom = clampCanvasZoom(Math.min(availW / contentW, availH / contentH, 1));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    zoom,
    pan: {
      x: viewportWidth / 2 - centerX * zoom,
      y: viewportHeight / 2 - centerY * zoom,
    },
  };
}

export function snapValue(value: number, enabled: boolean, gridSize = 1): number {
  if (!enabled || gridSize <= 0) return value;
  return Math.round(value / gridSize) * gridSize;
}
