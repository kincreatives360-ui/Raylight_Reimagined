import { getCachedLayout, setCachedLayout } from '@/engine/layout/layout-cache';
import { solveFlowLayout } from '@/engine/layout/layout-flow';
import { solveGridLayout } from '@/engine/layout/layout-grid';
import { computeLayoutRevisionKey, measureLayoutChild } from '@/engine/layout/layout-measure';
import {
  getFlowChildren,
  resolveAutoLayoutPadding,
  type LayoutInput,
  type MeasuredChildSize,
  type ResolvedChildLayout,
  type ResolvedFrameLayout,
} from '@/engine/layout/layout-types';
import type { LayerNode, LayoutSizingConfig } from '@/model/project-document';

function runLayoutPass(
  frameW: number,
  frameH: number,
  cfg: NonNullable<LayerNode['autoLayout']>,
  parentSizing: LayoutSizingConfig,
  flowChildren: readonly LayerNode[],
  measured: ReadonlyMap<string, MeasuredChildSize>,
): ResolvedFrameLayout {
  if (cfg.direction === 'grid') {
    return solveGridLayout({
      parentWidth: frameW,
      parentHeight: frameH,
      config: cfg,
      parentSizing,
      flowChildren,
      measured,
    });
  }
  return solveFlowLayout({
    parentWidth: frameW,
    parentHeight: frameH,
    config: cfg,
    parentSizing,
    flowChildren,
    measured,
  });
}

/**
 * Pure, non-mutating 2-pass recursive Auto Layout resolver:
 * - Pass 1 (Bottom-up measure): measures text layers dynamically and recursively solves nested
 *   Auto Layout frames for their intrinsic (hugged) sizes.
 * - Pass 2 (Top-down placement & responsive re-solve): resolves parent dimensions and child
 *   allocations, then re-solves any nested Auto Layout frame or `Auto height` text child whose
 *   allocated width/height changed (e.g. Fill / Relative / Grid cell), with a single bounded
 *   refinement pass if a nested wrap/text child's height changed.
 *
 * NEVER mutates input `LayerNode` objects; results are memoized by revision key in `layout-cache.ts`.
 */
export function resolveAutoLayoutFrame(
  frame: LayerNode,
  forced?: { width?: number; height?: number },
): ResolvedFrameLayout {
  const cfg = frame.autoLayout;
  if (!cfg?.enabled) {
    return {
      width: forced?.width ?? frame.transform.width,
      height: forced?.height ?? frame.transform.height,
      children: [],
    };
  }

  const cacheKey = computeLayoutRevisionKey(frame, forced?.width, forced?.height);
  const cached = getCachedLayout(cacheKey);
  if (cached) return cached;

  const baseSizing: LayoutSizingConfig = frame.layoutSizing ?? {
    widthMode: 'fixed',
    heightMode: 'fixed',
  };
  const effectiveSizing: LayoutSizingConfig = {
    ...baseSizing,
    widthMode: forced?.width !== undefined ? 'fixed' : baseSizing.widthMode,
    heightMode: forced?.height !== undefined ? 'fixed' : baseSizing.heightMode,
  };
  const frameW = forced?.width ?? frame.transform.width;
  const frameH = forced?.height ?? frame.transform.height;
  const flowChildren = getFlowChildren(frame.children ?? []);
  const pad = resolveAutoLayoutPadding(cfg);
  const approxInnerW = Math.max(16, frameW - pad.left - pad.right);

  // Pass 1: Bottom-up intrinsic measurement (including nested frames & text layers)
  const nestedPass1 = new Map<string, ResolvedFrameLayout>();
  const measured = new Map<string, MeasuredChildSize>();

  for (const child of flowChildren) {
    const isTextAutoHeight = child.type === 'text' && child.typography?.resize === 'Auto height';
    const childAvailW =
      isTextAutoHeight && child.layoutSizing?.widthMode === 'fill' && effectiveSizing.widthMode !== 'hug'
        ? approxInnerW
        : undefined;
    const m = measureLayoutChild(child, {
      availableWidth: childAvailW,
      measureNestedFrame: (nested) => {
        const res = resolveAutoLayoutFrame(nested);
        nestedPass1.set(nested.id, res);
        return { width: res.width, height: res.height };
      },
    });
    measured.set(child.id, m);
  }

  // Pass 2: Resolve current frame
  let result = runLayoutPass(frameW, frameH, cfg, effectiveSizing, flowChildren, measured);

  // Top-down responsive re-solve for nested Auto Layout frames & Auto-height text whose allocated size changed
  const childById = new Map(flowChildren.map((c) => [c.id, c]));
  let heightRefinementNeeded = false;

  for (const rc of result.children) {
    const child = childById.get(rc.layerId);
    if (!child) continue;
    const prevM = measured.get(child.id);
    if (!prevM) continue;

    if (child.type === 'frame' && child.autoLayout?.enabled) {
      const prevNested = nestedPass1.get(child.id);
      const widthChanged = Math.abs(rc.width - prevM.localWidth) > 0.05;
      const heightChanged = Math.abs(rc.height - prevM.localHeight) > 0.05;
      if (widthChanged || heightChanged) {
        const childSizing = child.layoutSizing;
        const resolvedNested = resolveAutoLayoutFrame(child, {
          width: widthChanged ? rc.width : undefined,
          height: heightChanged && childSizing?.heightMode !== 'hug' ? rc.height : undefined,
        });
        rc.nested = resolvedNested;
        if (childSizing?.heightMode === 'hug' && Math.abs(resolvedNested.height - rc.height) > 0.05) {
          measured.set(child.id, {
            ...prevM,
            localWidth: rc.width,
            localHeight: resolvedNested.height,
            visualWidth: rc.width * prevM.scale,
            visualHeight: resolvedNested.height * prevM.scale,
          });
          heightRefinementNeeded = true;
        }
      } else if (prevNested) {
        rc.nested = prevNested;
      }
    } else if (
      child.type === 'text' &&
      child.typography?.resize === 'Auto height' &&
      Math.abs(rc.width - prevM.localWidth) > 0.05
    ) {
      const remeasured = measureLayoutChild(child, { availableWidth: rc.width * prevM.scale });
      if (Math.abs(remeasured.localHeight - prevM.localHeight) > 0.05) {
        measured.set(child.id, remeasured);
        heightRefinementNeeded = true;
      }
    }
  }

  // Single bounded refinement pass when a Fill-width wrapped nested frame or Auto-height text changed height
  if (heightRefinementNeeded) {
    result = runLayoutPass(frameW, frameH, cfg, effectiveSizing, flowChildren, measured);
    for (const rc of result.children) {
      const child = childById.get(rc.layerId);
      if (child?.type === 'frame' && child.autoLayout?.enabled) {
        const childSizing = child.layoutSizing;
        rc.nested = resolveAutoLayoutFrame(child, {
          width: rc.width,
          height: childSizing?.heightMode !== 'hug' ? rc.height : undefined,
        });
      }
    }
  }

  setCachedLayout(cacheKey, result);
  return result;
}

/**
 * Pure top-level Auto Layout contract (matches `Raylight_Tool_Build_Direction.md §10`):
 * takes a parent box, children, and config and returns resolved child-local geometry
 * without mutating any `LayerNode`.
 */
export function resolveAutoLayout(input: LayoutInput): ResolvedChildLayout[] {
  const virtualFrame = {
    id: '__resolve__',
    type: 'frame',
    name: '__resolve__',
    visible: true,
    locked: false,
    pinnedToTop: false,
    clipStart: 0,
    clipDuration: 1,
    transform: {
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      scale: 100,
      width: input.parentWidth,
      height: input.parentHeight,
      depth: 0,
      aspectLocked: false,
      pivot: { x: 0.5, y: 0.5 },
      stacking: 'flat',
      lockToPlane: true,
    },
    blendMode: 'Normal',
    opacity: 100,
    cornerRadius: 0,
    fill: { enabled: false, color: '000000', opacity: 0 },
    stroke: { enabled: false, color: '000000', opacity: 0, alignment: 'Inside', width: 0, style: 'Solid', join: 'Round' },
    mask: { enabled: false, visible: true, shape: 'rectangle', invert: false, feather: 0, opacity: 100, grow: 0 },
    layerEffects: [],
    animations: [],
    autoLayout: input.config,
    layoutSizing: input.parentSizing ?? { widthMode: 'fixed', heightMode: 'fixed' },
    children: [...input.children],
  } as LayerNode;

  return resolveAutoLayoutFrame(virtualFrame).children;
}

/**
 * Applies a pure `ResolvedFrameLayout` tree onto a mutable frame (such as an evaluated
 * clone in `evaluator.ts`), recursively updating frame size and flow children's local transforms.
 */
export function applyResolvedLayoutToFrame(
  frame: LayerNode,
  resolved: ResolvedFrameLayout = resolveAutoLayoutFrame(frame),
): void {
  frame.transform.width = resolved.width;
  frame.transform.height = resolved.height;

  const children = frame.children;
  if (!children || resolved.children.length === 0) return;

  const byId = new Map(children.map((c) => [c.id, c]));
  for (const rc of resolved.children) {
    const child = byId.get(rc.layerId);
    if (!child) continue;
    child.transform.x = rc.x;
    child.transform.y = rc.y;
    child.transform.width = rc.width;
    child.transform.height = rc.height;
    if (rc.nested && child.type === 'frame' && child.autoLayout?.enabled) {
      applyResolvedLayoutToFrame(child, rc.nested);
    }
  }
}
