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

export interface GridSolveInput {
  parentWidth: number;
  parentHeight: number;
  config: AutoLayoutConfig;
  parentSizing: LayoutSizingConfig;
  flowChildren: readonly LayerNode[];
  measured: ReadonlyMap<string, MeasuredChildSize>;
}

interface PlacedGridItem {
  child: LayerNode;
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  w: number;
  h: number;
  scale: number;
}

/**
 * Pure 2D Grid layout solver supporting:
 * - Explicit column count & optional explicit row count
 * - Independent `columnGap` & `rowGap`
 * - Non-overlapping auto-placement with `colSpan` and `rowSpan`
 * - Fixed and Hug container sizing + cell Fill/Stretch and per-child `alignSelf`
 */
export function solveGridLayout(input: GridSolveInput): ResolvedFrameLayout {
  const { config: cfg, parentSizing, flowChildren, measured } = input;
  const pad = resolveAutoLayoutPadding(cfg);
  const cols = Math.max(1, Math.min(24, Math.round(cfg.grid?.columns ?? 2)));
  const explicitRows =
    typeof cfg.grid?.rows === 'number' && Number.isFinite(cfg.grid.rows) && cfg.grid.rows >= 1
      ? Math.min(24, Math.round(cfg.grid.rows))
      : null;
  const colGap = Math.max(0, cfg.grid?.columnGap ?? cfg.gap);
  const rowGap = Math.max(0, cfg.grid?.rowGap ?? cfg.crossGap ?? cfg.gap);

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

  // 1. Occupancy-based row-major auto-placement honoring colSpan / rowSpan
  const occupied: boolean[][] = [];
  const isFree = (r: number, c: number, cs: number, rs: number): boolean => {
    for (let dr = 0; dr < rs; dr++) {
      const rowArr = occupied[r + dr];
      if (!rowArr) continue;
      for (let dc = 0; dc < cs; dc++) {
        if (rowArr[c + dc]) return false;
      }
    }
    return true;
  };
  const markOccupied = (r: number, c: number, cs: number, rs: number) => {
    for (let dr = 0; dr < rs; dr++) {
      if (!occupied[r + dr]) occupied[r + dr] = Array(cols).fill(false);
      for (let dc = 0; dc < cs; dc++) {
        occupied[r + dr][c + dc] = true;
      }
    }
  };

  const placed: PlacedGridItem[] = [];
  let maxRowUsed = 1;

  for (const child of flowChildren) {
    const m = measured.get(child.id);
    const scale = m?.scale ?? Math.max(0.01, (child.transform.scale ?? 100) / 100);
    const w = m?.visualWidth ?? Math.max(1, child.transform.width * scale);
    const h = m?.visualHeight ?? Math.max(1, child.transform.height * scale);
    const colSpan = Math.min(cols, Math.max(1, Math.round(child.autoLayoutChild?.colSpan ?? 1)));
    const rowSpan = Math.max(1, Math.min(24, Math.round(child.autoLayoutChild?.rowSpan ?? 1)));

    let placedRow = 0;
    let placedCol = 0;
    let found = false;
    for (let r = 0; !found && r < 256; r++) {
      for (let c = 0; c <= cols - colSpan; c++) {
        if (isFree(r, c, colSpan, rowSpan)) {
          placedRow = r;
          placedCol = c;
          found = true;
          break;
        }
      }
    }
    markOccupied(placedRow, placedCol, colSpan, rowSpan);
    maxRowUsed = Math.max(maxRowUsed, placedRow + rowSpan);
    placed.push({ child, col: placedCol, row: placedRow, colSpan, rowSpan, w, h, scale });
  }

  const rowCount = Math.max(explicitRows ?? 0, maxRowUsed, 1);

  // 2. Intrinsic track sizing
  const colWidths = Array<number>(cols).fill(0);
  const rowHeights = Array<number>(rowCount).fill(0);

  for (const item of placed) {
    const perCol = (item.w - colGap * (item.colSpan - 1)) / item.colSpan;
    for (let dc = 0; dc < item.colSpan; dc++) {
      colWidths[item.col + dc] = Math.max(colWidths[item.col + dc], Math.max(1, perCol));
    }
    const perRow = (item.h - rowGap * (item.rowSpan - 1)) / item.rowSpan;
    for (let dr = 0; dr < item.rowSpan; dr++) {
      rowHeights[item.row + dr] = Math.max(rowHeights[item.row + dr], Math.max(1, perRow));
    }
  }

  const intrinsicInnerW = colWidths.reduce((a, b) => a + b, 0) + colGap * Math.max(0, cols - 1);
  const intrinsicInnerH = rowHeights.reduce((a, b) => a + b, 0) + rowGap * Math.max(0, rowCount - 1);

  const frameW =
    parentSizing.widthMode === 'hug'
      ? roundLayout(clampLayoutSize(intrinsicInnerW + pad.left + pad.right, parentSizing.minWidth, parentSizing.maxWidth))
      : roundLayout(input.parentWidth);
  const frameH =
    parentSizing.heightMode === 'hug'
      ? roundLayout(clampLayoutSize(intrinsicInnerH + pad.top + pad.bottom, parentSizing.minHeight, parentSizing.maxHeight))
      : roundLayout(input.parentHeight);

  const innerW = Math.max(1, frameW - pad.left - pad.right);
  const innerH = Math.max(1, frameH - pad.top - pad.bottom);

  // Equal fractional column tracks when width is fixed
  if (parentSizing.widthMode !== 'hug') {
    const trackW = Math.max(4, (innerW - colGap * Math.max(0, cols - 1)) / cols);
    colWidths.fill(trackW);
  }
  // Equal fractional row tracks when height is fixed AND explicit rows were set (or stretch fills height)
  if (parentSizing.heightMode !== 'hug' && explicitRows !== null) {
    const trackH = Math.max(4, (innerH - rowGap * Math.max(0, rowCount - 1)) / rowCount);
    rowHeights.fill(trackH);
  }

  // Cumulative track start coordinates
  const colX: number[] = [];
  let cx = pad.left;
  for (let c = 0; c < cols; c++) {
    colX.push(cx);
    cx += colWidths[c] + colGap;
  }

  const totalRowsH = rowHeights.reduce((a, b) => a + b, 0) + rowGap * Math.max(0, rowCount - 1);
  const rowStartOffset =
    parentSizing.heightMode !== 'hug' && explicitRows === null
      ? alignOffset(cfg.alignY, innerH, totalRowsH)
      : 0;
  const rowY: number[] = [];
  let ry = pad.top + rowStartOffset;
  for (let r = 0; r < rowCount; r++) {
    rowY.push(ry);
    ry += rowHeights[r] + rowGap;
  }

  // 3. Position & size each child inside its spanned grid cell
  const resolvedChildren: ResolvedChildLayout[] = [];
  for (const item of placed) {
    let cellW = colGap * (item.colSpan - 1);
    for (let dc = 0; dc < item.colSpan; dc++) cellW += colWidths[item.col + dc];
    let cellH = rowGap * (item.rowSpan - 1);
    for (let dr = 0; dr < item.rowSpan; dr++) cellH += rowHeights[item.row + dr];

    const cs = item.child.layoutSizing;
    const alignSelf = item.child.autoLayoutChild?.alignSelf ?? 'auto';
    const stretchX = cs?.widthMode === 'fill' || cs?.widthMode === 'relative' || alignSelf === 'stretch';
    const stretchY = cs?.heightMode === 'fill' || cs?.heightMode === 'relative' || alignSelf === 'stretch';

    const finalLocalW = stretchX
      ? clampLayoutSize(cellW / item.scale, cs?.minWidth, cs?.maxWidth)
      : item.w / item.scale;
    const finalLocalH = stretchY
      ? clampLayoutSize(cellH / item.scale, cs?.minHeight, cs?.maxHeight)
      : item.h / item.scale;
    const finalVisW = finalLocalW * item.scale;
    const finalVisH = finalLocalH * item.scale;

    const effAlignX: AutoLayoutAlign =
      alignSelf === 'start' || alignSelf === 'center' || alignSelf === 'end' ? alignSelf : cfg.alignX;
    const effAlignY: AutoLayoutAlign =
      alignSelf === 'start' || alignSelf === 'center' || alignSelf === 'end' ? alignSelf : cfg.alignY;

    const leftEdge = colX[item.col] + alignOffset(effAlignX, cellW, finalVisW);
    const topEdge = rowY[item.row] + alignOffset(effAlignY, cellH, finalVisH);

    resolvedChildren.push({
      layerId: item.child.id,
      x: roundLayout(leftEdge + finalVisW / 2 - frameW / 2),
      y: roundLayout(topEdge + finalVisH / 2 - frameH / 2),
      width: roundLayout(finalLocalW),
      height: roundLayout(finalLocalH),
    });
  }

  return { width: frameW, height: frameH, children: resolvedChildren };
}
