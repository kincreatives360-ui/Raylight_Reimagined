import { clampLayoutSize, type MeasuredChildSize } from '@/engine/layout/layout-types';
import { layoutText } from '@/engine/text/measure-text';
import type { LayerNode } from '@/model/project-document';

/**
 * Pure intrinsic measurement for a single Auto Layout child without mutating `LayerNode`.
 * - Text layers with `resize === 'Auto'` measure exact unwrapped intrinsic width & height.
 * - Text layers with `resize === 'Auto height'` wrap against `availableWidth` (or authored width)
 *   and measure their exact wrapped height.
 * - Nested Auto Layout frames defer to `measureNestedFrame` when supplied.
 */
export function measureLayoutChild(
  child: LayerNode,
  opts?: {
    availableWidth?: number;
    measureNestedFrame?: (nested: LayerNode) => { width: number; height: number };
  },
): MeasuredChildSize {
  const scale = Math.max(0.01, (child.transform.scale ?? 100) / 100);
  const cs = child.layoutSizing;
  let localW = Math.max(1, child.transform.width);
  let localH = Math.max(1, child.transform.height);

  if (child.type === 'frame' && child.autoLayout?.enabled && opts?.measureNestedFrame) {
    const nested = opts.measureNestedFrame(child);
    localW = Math.max(1, nested.width);
    localH = Math.max(1, nested.height);
  } else if (child.type === 'text' && child.typography && !child.typography.textPath) {
    const typo = child.typography;
    if (typo.resize === 'Auto') {
      const measured = layoutText(typo, 10000, 10000);
      localW = Math.max(16, measured.boundsWidth);
      localH = Math.max(16, measured.boundsHeight);
    } else if (typo.resize === 'Auto height') {
      const targetW =
        typeof opts?.availableWidth === 'number' && Number.isFinite(opts.availableWidth) && opts.availableWidth > 1
          ? Math.max(16, opts.availableWidth / scale)
          : localW;
      const measured = layoutText(typo, targetW, 10000);
      localW = targetW;
      localH = Math.max(16, measured.boundsHeight);
    }
  }

  localW = clampLayoutSize(localW, cs?.minWidth, cs?.maxWidth);
  localH = clampLayoutSize(localH, cs?.minHeight, cs?.maxHeight);

  return {
    layerId: child.id,
    localWidth: localW,
    localHeight: localH,
    visualWidth: localW * scale,
    visualHeight: localH * scale,
    scale,
  };
}

/**
 * Computes a deterministic revision key for a frame's layout inputs (config, sizing,
 * authored dimensions, child order/sizes/sizing/text/nested layout) for O(1) cache lookup.
 */
export function computeLayoutRevisionKey(
  frame: LayerNode,
  forcedWidth?: number,
  forcedHeight?: number,
): string {
  const cfg = frame.autoLayout;
  const sizing = frame.layoutSizing;
  const w = forcedWidth ?? frame.transform.width;
  const h = forcedHeight ?? frame.transform.height;
  const grid = cfg?.grid;
  const parts: string[] = [
    frame.id,
    `${w.toFixed(2)}x${h.toFixed(2)}`,
    cfg
      ? `${cfg.enabled ? 1 : 0}:${cfg.direction}:${cfg.alignX}:${cfg.alignY}:${cfg.gap}:${cfg.crossGap}:${cfg.distribution}:${cfg.individualPadding ? `${cfg.paddingTop},${cfg.paddingRight},${cfg.paddingBottom},${cfg.paddingLeft}` : `${cfg.paddingX},${cfg.paddingY}`}:${grid ? `${grid.columns},${grid.rows ?? 'a'},${grid.columnGap},${grid.rowGap}` : ''}`
      : 'noal',
    sizing
      ? `${sizing.widthMode}:${sizing.heightMode}:${sizing.minWidth ?? ''}:${sizing.maxWidth ?? ''}:${sizing.minHeight ?? ''}:${sizing.maxHeight ?? ''}`
      : 'nosz',
  ];

  const children = frame.children ?? [];
  for (let i = 0; i < children.length; i++) {
    const c = children[i];
    if (!c.visible || c.type === 'effects' || c.type === 'audio') continue;
    const alChild = c.autoLayoutChild;
    if (alChild?.placement === 'ignore') continue;
    const cs = c.layoutSizing;
    const typoSig =
      c.type === 'text' && c.typography
        ? `|tx:${c.typography.text}|${c.typography.fontSize}|${c.typography.lineHeight}|${c.typography.letterSpacing}|${c.typography.resize}|${c.typography.wrapStyle}|${c.typography.textCase}|${c.typography.listStyle}|${c.typography.paragraphSpacing}|${c.typography.fontFamily}|${c.typography.weight}|${c.typography.textPath?.layerId ?? ''}`
        : '';
    const nestedSig =
      c.type === 'frame' && c.autoLayout?.enabled ? `|nf:${computeLayoutRevisionKey(c)}` : '';
    parts.push(
      `[${c.id}:${c.transform.width.toFixed(2)}x${c.transform.height.toFixed(2)}@${(c.transform.scale ?? 100).toFixed(2)}:${cs ? `${cs.widthMode},${cs.heightMode},${cs.minWidth ?? ''},${cs.maxWidth ?? ''},${cs.minHeight ?? ''},${cs.maxHeight ?? ''}` : ''}:${alChild ? `${alChild.grow ?? ''},${alChild.shrink ?? ''},${alChild.alignSelf ?? ''},${alChild.colSpan ?? ''},${alChild.rowSpan ?? ''}` : ''}${typoSig}${nestedSig}]`,
    );
  }
  return parts.join(';');
}
