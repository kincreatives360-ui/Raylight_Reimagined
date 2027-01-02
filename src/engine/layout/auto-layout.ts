import {
  applyResolvedLayoutToFrame,
  resolveAutoLayout,
  resolveAutoLayoutFrame,
} from '@/engine/layout/layout-resolve';
import { resolveAutoLayoutPadding } from '@/engine/layout/layout-types';
import type { LayerNode } from '@/model/project-document';

export { resolveAutoLayout, resolveAutoLayoutFrame, resolveAutoLayoutPadding };

/**
 * Resolves Auto Layout for an evaluated frame clone (or mutable frame) using the pure
 * 2-pass cached layout engine (`layout-resolve.ts`) and applies the resolved geometry.
 */
export function solveAutoLayoutFrame(frame: LayerNode): void {
  if (!frame.autoLayout?.enabled) return;
  const resolved = resolveAutoLayoutFrame(frame);
  applyResolvedLayoutToFrame(frame, resolved);
}

/**
 * Synchronizes a mutable document Frame's hugged dimensions (e.g. after reparenting a layer
 * into an Auto Layout container) while keeping children's resolved geometry consistent.
 */
export function syncAutoLayoutPositions(frame: LayerNode): void {
  if (frame.type !== 'frame' || !frame.autoLayout?.enabled) return;
  solveAutoLayoutFrame(frame);
}

/**
 * Applies Raylight's Frame child `Constraints` (`Left`, `Right`, `Left & right`, `Center`, `Scale` /
 * `Top`, `Bottom`, `Top & bottom`, `Center`, `Scale`) and `Relative` sizing when a plain
 * (non-Auto-layout, non-Arrange) Frame is resized from `(prevW, prevH)` to `(nextW, nextH)`.
 */
export function applyFrameResizeConstraints(
  frame: LayerNode,
  prevW: number,
  prevH: number,
  nextW: number,
  nextH: number,
): void {
  if (frame.type !== 'frame' || frame.autoLayout?.enabled || frame.cloner?.enabled) return;
  if (!frame.children?.length) return;
  const oldW = Math.max(1, prevW);
  const oldH = Math.max(1, prevH);
  const dw = nextW - oldW;
  const dh = nextH - oldH;
  if (Math.abs(dw) < 1e-4 && Math.abs(dh) < 1e-4) return;

  const scaleX = nextW / oldW;
  const scaleY = nextH / oldH;

  for (const child of frame.children) {
    if (child.type === 'effects' || child.type === 'audio') continue;
    const t = child.transform;
    const hConstraint = child.constraints?.horizontal ?? 'Left';
    const vConstraint = child.constraints?.vertical ?? 'Top';
    const wMode = child.layoutSizing?.widthMode;
    const hMode = child.layoutSizing?.heightMode;

    if (wMode === 'relative' || hConstraint === 'Scale') {
      t.x = Math.round(t.x * scaleX * 100) / 100;
      t.width = Math.max(4, Math.round(t.width * scaleX * 100) / 100);
    } else if (hConstraint === 'Left') {
      // Preserve distance from left edge: localX = leftDist + w/2 - frameW/2
      t.x = Math.round((t.x - dw / 2) * 100) / 100;
    } else if (hConstraint === 'Right') {
      // Preserve distance from right edge
      t.x = Math.round((t.x + dw / 2) * 100) / 100;
    } else if (hConstraint === 'Left & right') {
      t.width = Math.max(4, Math.round((t.width + dw) * 100) / 100);
    }
    // 'Center' keeps local x = offset from center unchanged

    if (hMode === 'relative' || vConstraint === 'Scale') {
      t.y = Math.round(t.y * scaleY * 100) / 100;
      t.height = Math.max(4, Math.round(t.height * scaleY * 100) / 100);
    } else if (vConstraint === 'Top') {
      t.y = Math.round((t.y - dh / 2) * 100) / 100;
    } else if (vConstraint === 'Bottom') {
      t.y = Math.round((t.y + dh / 2) * 100) / 100;
    } else if (vConstraint === 'Top & bottom') {
      t.height = Math.max(4, Math.round((t.height + dh) * 100) / 100);
    }
  }
}
