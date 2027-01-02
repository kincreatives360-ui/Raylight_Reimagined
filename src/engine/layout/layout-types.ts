import type {
  AutoLayoutAlign,
  AutoLayoutConfig,
  LayerNode,
  LayoutSizingConfig,
} from '@/model/project-document';

export interface LayoutPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LayoutInput {
  parentWidth: number;
  parentHeight: number;
  children: readonly LayerNode[];
  config: AutoLayoutConfig;
  parentSizing?: LayoutSizingConfig;
}

export interface MeasuredChildSize {
  layerId: string;
  /** Visual width in parent-local units (includes child transform.scale). */
  visualWidth: number;
  /** Visual height in parent-local units (includes child transform.scale). */
  visualHeight: number;
  /** Unscaled local transform width. */
  localWidth: number;
  /** Unscaled local transform height. */
  localHeight: number;
  scale: number;
}

export interface ResolvedChildLayout {
  layerId: string;
  /** Resolved local center X in parent-centered document coordinates. */
  x: number;
  /** Resolved local center Y in parent-centered document coordinates. */
  y: number;
  /** Resolved unscaled local transform width. */
  width: number;
  /** Resolved unscaled local transform height. */
  height: number;
  /** Optional nested layout result when this child is itself an Auto Layout frame. */
  nested?: ResolvedFrameLayout;
}

export interface ResolvedFrameLayout {
  width: number;
  height: number;
  children: ResolvedChildLayout[];
}

export function roundLayout(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clampLayoutSize(val: number, min?: number | null, max?: number | null): number {
  let out = Math.max(1, Number.isFinite(val) ? val : 1);
  if (typeof min === 'number' && Number.isFinite(min)) out = Math.max(min, out);
  if (typeof max === 'number' && Number.isFinite(max)) out = Math.min(max, out);
  return out;
}

export function resolveAutoLayoutPadding(cfg: AutoLayoutConfig): LayoutPadding {
  if (cfg.individualPadding) {
    return {
      top: Math.max(0, cfg.paddingTop),
      right: Math.max(0, cfg.paddingRight),
      bottom: Math.max(0, cfg.paddingBottom),
      left: Math.max(0, cfg.paddingLeft),
    };
  }
  const px = Math.max(0, cfg.paddingX);
  const py = Math.max(0, cfg.paddingY);
  return { top: py, right: px, bottom: py, left: px };
}

export function alignOffset(align: AutoLayoutAlign, containerSpan: number, contentSpan: number): number {
  if (align === 'center') return (containerSpan - contentSpan) / 2;
  if (align === 'end') return containerSpan - contentSpan;
  return 0;
}

export function getFlowChildren(children: readonly LayerNode[]): LayerNode[] {
  return children.filter(
    (c) =>
      c.visible &&
      c.type !== 'effects' &&
      c.type !== 'audio' &&
      c.autoLayoutChild?.placement !== 'ignore',
  );
}
