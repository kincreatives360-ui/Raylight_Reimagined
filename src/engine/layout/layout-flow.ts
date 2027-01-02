import {
  alignOffset,
  clampLayoutSize,
  resolveAutoLayoutPadding,
  roundLayout,
  type MeasuredChildSize,
  type ResolvedChildLayout,
  type ResolvedFrameLayout,
} from '@/engine/layout/layout-types';
import type {
  AutoLayoutAlign,
  AutoLayoutConfig,
  LayerNode,
  LayoutSizingConfig,
} from '@/model/project-document';

export interface FlowSolveInput {
  parentWidth: number;
  parentHeight: number;
  config: AutoLayoutConfig;
  parentSizing: LayoutSizingConfig;
  flowChildren: readonly LayerNode[];
  measured: ReadonlyMap<string, MeasuredChildSize>;
}

interface FlowLineItem {
  child: LayerNode;
  w: number;
  h: number;
  scale: number;
  fillMain: boolean;
  fillCross: boolean;
  grow: number;
  shrink: number;
  alignSelf: AutoLayoutAlign | 'auto' | 'stretch';
}

/**
 * Pure flex flow layout solver supporting:
 * - Horizontal, Vertical, and Wrap directions
 * - Fixed, Hug, Fill (with weighted `grow` & iterative min/max clamping), and Relative sizing
 * - Overflow `shrink` compression on fixed main axes
 * - Per-child `alignSelf` (`auto`, `start`, `center`, `end`, `stretch`)
 * - Packed and Space-between distribution with stable rounding (zero wrap jitter)
 */
export function solveFlowLayout(input: FlowSolveInput): ResolvedFrameLayout {
  const { config: cfg, parentSizing, flowChildren, measured } = input;
  const pad = resolveAutoLayoutPadding(cfg);
  const gap = Math.max(0, cfg.gap);
  const crossGap = Math.max(0, cfg.crossGap ?? cfg.gap);

  if (flowChildren.length === 0) {
    const emptyW =
      parentSizing.widthMode === 'hug'
        ? roundLayout(clampLayoutSize(pad.left + pad.right + 16, parentSizing.minWidth, parentSizing.maxWidth))
        : roundLayout(input.parentWidth);
    const emptyH =
      parentSizing.heightMode === 'hug'
        ? roundLayout(clampLayoutSize(pad.top + pad.bottom + 16, parentSizing.minHeight, parentSizing.maxHeight))
        : roundLayout(input.parentHeight);
    return { width: emptyW, height: emptyH, children: [] };
  }

  const isVertical = cfg.direction === 'vertical';
  const isWrap = cfg.direction === 'wrap';

  const fixedInnerW = Math.max(1, input.parentWidth - pad.left - pad.right);
  const fixedInnerH = Math.max(1, input.parentHeight - pad.top - pad.bottom);

  const toItem = (child: LayerNode): FlowLineItem => {
    const m = measured.get(child.id);
    const scale = m?.scale ?? Math.max(0.01, (child.transform.scale ?? 100) / 100);
    const cs = child.layoutSizing;
    const alChild = child.autoLayoutChild;
    const alignSelf = alChild?.alignSelf ?? 'auto';

    let localW = m?.localWidth ?? Math.max(1, child.transform.width);
    let localH = m?.localHeight ?? Math.max(1, child.transform.height);

    if (cs?.widthMode === 'relative') {
      localW = clampLayoutSize(fixedInnerW / scale, cs.minWidth, cs.maxWidth);
    }
    if (cs?.heightMode === 'relative') {
      localH = clampLayoutSize(fixedInnerH / scale, cs.minHeight, cs.maxHeight);
    }

    const fillMain = isVertical ? cs?.heightMode === 'fill' : cs?.widthMode === 'fill';
    const fillCross =
      alignSelf === 'stretch' || (isVertical ? cs?.widthMode === 'fill' : cs?.heightMode === 'fill');

    return {
      child,
      w: localW * scale,
      h: localH * scale,
      scale,
      fillMain,
      fillCross,
      grow: Math.max(0.01, alChild?.grow ?? 1),
      shrink: Math.max(0, alChild?.shrink ?? 0),
      alignSelf,
    };
  };

  // Partition into lines (single line for horizontal/vertical, multi-line for wrap)
  const lines: FlowLineItem[][] = [];
  if (isWrap) {
    const maxLineW = parentSizing.widthMode === 'hug' ? Infinity : fixedInnerW + 0.01;
    let currentLine: FlowLineItem[] = [];
    let currentW = 0;
    for (const child of flowChildren) {
      const item = toItem(child);
      const nextW = currentLine.length === 0 ? item.w : currentW + gap + item.w;
      if (currentLine.length > 0 && nextW > maxLineW) {
        lines.push(currentLine);
        currentLine = [item];
        currentW = item.w;
      } else {
        currentLine.push(item);
        currentW = nextW;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);
  } else {
    lines.push(flowChildren.map(toItem));
  }

  // Compute intrinsic content bounds for Hug sizing
  let maxMainSpan = 0;
  let totalCrossSpan = 0;
  const lineCrossSizes: number[] = [];

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    let mainSum = 0;
    let crossMax = 0;
    for (let i = 0; i < line.length; i++) {
      const item = line[i];
      mainSum += isVertical ? item.h : item.w;
      crossMax = Math.max(crossMax, isVertical ? item.w : item.h);
    }
    if (line.length > 1) mainSum += gap * (line.length - 1);
    maxMainSpan = Math.max(maxMainSpan, mainSum);
    lineCrossSizes.push(crossMax);
    totalCrossSpan += crossMax;
  }
  if (lines.length > 1) totalCrossSpan += crossGap * (lines.length - 1);

  const naturalW = (isVertical ? totalCrossSpan : maxMainSpan) + pad.left + pad.right;
  const naturalH = (isVertical ? maxMainSpan : totalCrossSpan) + pad.top + pad.bottom;

  const frameW =
    parentSizing.widthMode === 'hug'
      ? roundLayout(clampLayoutSize(naturalW, parentSizing.minWidth, parentSizing.maxWidth))
      : roundLayout(input.parentWidth);
  const frameH =
    parentSizing.heightMode === 'hug'
      ? roundLayout(clampLayoutSize(naturalH, parentSizing.minHeight, parentSizing.maxHeight))
      : roundLayout(input.parentHeight);

  const innerW = Math.max(1, frameW - pad.left - pad.right);
  const innerH = Math.max(1, frameH - pad.top - pad.bottom);
  const availMain = isVertical ? innerH : innerW;
  const availCross = isVertical ? innerW : innerH;

  const parentCrossAlign = isVertical ? cfg.alignX : cfg.alignY;
  const mainAlign = isVertical ? cfg.alignY : cfg.alignX;
  const isMainFixed = isVertical ? parentSizing.heightMode !== 'hug' : parentSizing.widthMode !== 'hug';

  let crossCursor = alignOffset(parentCrossAlign, availCross, totalCrossSpan);
  const resolvedChildren: ResolvedChildLayout[] = [];

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const lineCross = lines.length === 1 ? availCross : lineCrossSizes[li];
    const totalGap = line.length > 1 ? gap * (line.length - 1) : 0;

    // 1. Weighted Fill / Grow along main axis with iterative min/max clamping
    const fillMainItems = line.filter((e) => e.fillMain);
    if (fillMainItems.length > 0 && isMainFixed) {
      const fixedSum = line
        .filter((e) => !e.fillMain)
        .reduce((acc, e) => acc + (isVertical ? e.h : e.w), 0);
      let remaining = Math.max(0, availMain - fixedSum - totalGap);
      const unlocked = new Set(fillMainItems);

      for (let pass = 0; pass < 4 && unlocked.size > 0; pass++) {
        let weightSum = 0;
        for (const item of unlocked) weightSum += item.grow;
        let clampedAny = false;
        const toLock: Array<{ item: FlowLineItem; visualSize: number }> = [];

        for (const item of unlocked) {
          const share = Math.max(8, (remaining * item.grow) / Math.max(1e-4, weightSum));
          const cs = item.child.layoutSizing;
          const minBound = isVertical ? cs?.minHeight : cs?.minWidth;
          const maxBound = isVertical ? cs?.maxHeight : cs?.maxWidth;
          const rawLocal = share / item.scale;
          const clampedLocal = clampLayoutSize(rawLocal, minBound, maxBound);
          if (Math.abs(clampedLocal - rawLocal) > 0.05) {
            toLock.push({ item, visualSize: clampedLocal * item.scale });
            clampedAny = true;
          }
        }

        if (clampedAny) {
          for (const { item, visualSize } of toLock) {
            if (isVertical) item.h = visualSize;
            else item.w = visualSize;
            remaining = Math.max(0, remaining - visualSize);
            unlocked.delete(item);
          }
        } else {
          for (const item of unlocked) {
            const share = Math.max(8, (remaining * item.grow) / Math.max(1e-4, weightSum));
            if (isVertical) item.h = share;
            else item.w = share;
          }
          break;
        }
      }
    }

    // 2. Flex Shrink compression when single-line children overflow a fixed main axis
    if (!isWrap && isMainFixed) {
      const sumMain = line.reduce((acc, e) => acc + (isVertical ? e.h : e.w), 0) + totalGap;
      const overflow = sumMain - availMain;
      if (overflow > 0.5) {
        const shrinkables = line.filter((e) => !e.fillMain && e.shrink > 0);
        const denom = shrinkables.reduce((acc, e) => acc + e.shrink * (isVertical ? e.h : e.w), 0);
        if (denom > 1e-4) {
          for (const item of shrinkables) {
            const curVis = isVertical ? item.h : item.w;
            const cut = (overflow * item.shrink * curVis) / denom;
            const cs = item.child.layoutSizing;
            const minLocal = Math.max(8, (isVertical ? cs?.minHeight : cs?.minWidth) ?? 8);
            const nextLocal = Math.max(minLocal, (curVis - cut) / item.scale);
            if (isVertical) item.h = nextLocal * item.scale;
            else item.w = nextLocal * item.scale;
          }
        }
      }
    }

    // 3. Fill / Stretch along cross axis
    for (const item of line) {
      if (!item.fillCross) continue;
      const cs = item.child.layoutSizing;
      if (isVertical) {
        const clamped = clampLayoutSize(lineCross / item.scale, cs?.minWidth, cs?.maxWidth);
        item.w = clamped * item.scale;
      } else {
        const clamped = clampLayoutSize(lineCross / item.scale, cs?.minHeight, cs?.maxHeight);
        item.h = clamped * item.scale;
      }
    }

    const lineMainItemsSum = line.reduce((acc, e) => acc + (isVertical ? e.h : e.w), 0);
    const useSpaceBetween = cfg.distribution === 'space-between' && line.length > 1;
    const effectiveGap = useSpaceBetween
      ? Math.max(0, (availMain - lineMainItemsSum) / (line.length - 1))
      : gap;
    const lineMainTotal = lineMainItemsSum + effectiveGap * Math.max(0, line.length - 1);

    let mainCursor = useSpaceBetween ? 0 : alignOffset(mainAlign, availMain, lineMainTotal);

    for (const item of line) {
      const itemMain = isVertical ? item.h : item.w;
      const itemCross = isVertical ? item.w : item.h;
      const resolvedCrossAlign: AutoLayoutAlign =
        item.alignSelf === 'start' || item.alignSelf === 'center' || item.alignSelf === 'end'
          ? item.alignSelf
          : parentCrossAlign;

      const itemCrossOffset =
        lines.length === 1
          ? alignOffset(resolvedCrossAlign, availCross, itemCross)
          : crossCursor + alignOffset(resolvedCrossAlign, lineCrossSizes[li], itemCross);

      const leftFromFrameEdge = pad.left + (isVertical ? itemCrossOffset : mainCursor);
      const topFromFrameEdge = pad.top + (isVertical ? mainCursor : itemCrossOffset);

      const localX = leftFromFrameEdge + item.w / 2 - frameW / 2;
      const localY = topFromFrameEdge + item.h / 2 - frameH / 2;

      resolvedChildren.push({
        layerId: item.child.id,
        x: roundLayout(localX),
        y: roundLayout(localY),
        width: roundLayout(item.w / item.scale),
        height: roundLayout(item.h / item.scale),
      });

      mainCursor += itemMain + effectiveGap;
    }

    crossCursor += lineCrossSizes[li] + crossGap;
  }

  return { width: frameW, height: frameH, children: resolvedChildren };
}
