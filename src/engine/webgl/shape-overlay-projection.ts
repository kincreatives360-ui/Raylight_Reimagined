import * as THREE from 'three';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';
import { projectWorldToViewport } from '@/engine/webgl/camera-projection';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import type { Transform3D } from '@/model/project-document';

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ProjectedOverlayQuad {
  /** Projected front-face bounding corners in order: [TL, TR, BR, BL] */
  corners: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
  /** Projected edge midpoints in order: [Top, Right, Bottom, Left] */
  edges: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
  /** Screen-space rotation degrees for each 9x9 corner handle [TL, TR, BR, BL] */
  cornerAnglesDeg: [number, number, number, number];
  /** Screen-space outward normal angle degrees for each edge cursor [Top, Right, Bottom, Left] */
  edgeAnglesDeg: [number, number, number, number];
  /** Screen-space centers for outside-corner rotation hit zones [TL, TR, BR, BL] */
  rotatePoints: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
  /** Screen-space angle degrees for outside-corner curved rotation cursors [TL, TR, BR, BL] */
  rotateAnglesDeg: [number, number, number, number];
  /** 3D-projected inward corner-radius handle centers for Rectangle [TL, TR, BR, BL] */
  radiusDots: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
  /** Projected center of the front face */
  center: ScreenPoint;
  /** Angle (radians) of the bottom edge BL -> BR for rotating the W x H dimension pill */
  bottomEdgeRad: number;
  /** Screen-space anchor position for the W x H dimension pill */
  pillPos: ScreenPoint;
  /** Whether the layer or camera view has non-trivial rotation or 3D tilt */
  isTiltedOrRotated: boolean;
}

function normalizeAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

function unit2(dx: number, dy: number, fallbackX: number, fallbackY: number): ScreenPoint {
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return { x: fallbackX, y: fallbackY };
  return { x: dx / len, y: dy / len };
}

/**
 * Projects a layer's 3D front-face bounding quad (TL, TR, BR, BL), edge midpoints,
 * individual 3D-aligned corner handle rotations, outside-corner rotation zones,
 * 3D-projected Rectangle corner-radius dots, and rotated W x H pill anchor into viewport pixels.
 */
export function projectLayerOverlayQuad(
  t: Transform3D,
  camera: THREE.PerspectiveCamera,
  viewportWidth: number,
  viewportHeight: number,
  parentWorld?: THREE.Matrix4,
  cornerRadiusPct = 0,
  cornerRadii?: { tl: number; tr: number; br: number; bl: number },
): ProjectedOverlayQuad | null {
  if (viewportWidth <= 0 || viewportHeight <= 0) return null;

  const scale = Math.max(0.001, (t.scale ?? 100) / 100);
  const hw = Math.max(2, t.width) * scale * 0.5;
  const hh = Math.max(1, t.height) * scale * 0.5;
  const bevelZ = t.depth > 0.5 ? Math.min(4, t.depth * 0.15) : 0;
  const frontZ = t.depth > 0.5 ? (t.depth * 0.5 + bevelZ) * scale : 0;

  const euler = transformToEuler(t);
  const origin = documentToWorld(t.x, t.y, t.z);

  const localToScreen = (lx: number, ly: number, lz = frontZ): ScreenPoint | null => {
    const w = new THREE.Vector3(lx, ly, lz).applyEuler(euler).add(origin);
    if (parentWorld) w.applyMatrix4(parentWorld);
    const p = projectWorldToViewport(w, camera, viewportWidth, viewportHeight);
    return p ? { x: p[0], y: p[1] } : null;
  };

  // Three.js local Y is up (+hh = top, -hh = bottom)
  const tl = localToScreen(-hw, hh);
  const tr = localToScreen(hw, hh);
  const br = localToScreen(hw, -hh);
  const bl = localToScreen(-hw, -hh);
  const center = localToScreen(0, 0);
  if (!tl || !tr || !br || !bl || !center) return null;

  const topMid = localToScreen(0, hh) ?? { x: (tl.x + tr.x) * 0.5, y: (tl.y + tr.y) * 0.5 };
  const rightMid = localToScreen(hw, 0) ?? { x: (tr.x + br.x) * 0.5, y: (tr.y + br.y) * 0.5 };
  const bottomMid = localToScreen(0, -hh) ?? { x: (bl.x + br.x) * 0.5, y: (bl.y + br.y) * 0.5 };
  const leftMid = localToScreen(-hw, 0) ?? { x: (tl.x + bl.x) * 0.5, y: (tl.y + bl.y) * 0.5 };

  const corners: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] = [tl, tr, br, bl];
  const edges: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] = [topMid, rightMid, bottomMid, leftMid];

  // Screen-space edge directions & handle angles (each 9x9 corner rect aligns with its adjacent edges)
  const topDir = unit2(tr.x - tl.x, tr.y - tl.y, 1, 0);
  const rightDir = unit2(br.x - tr.x, br.y - tr.y, 0, 1);
  const bottomDir = unit2(br.x - bl.x, br.y - bl.y, 1, 0);
  const leftDir = unit2(bl.x - tl.x, bl.y - tl.y, 0, 1);

  const cornerAnglesDeg: [number, number, number, number] = [
    normalizeAngleDeg((Math.atan2(topDir.y, topDir.x) * 180) / Math.PI),
    normalizeAngleDeg((Math.atan2(rightDir.y, rightDir.x) * 180) / Math.PI - 90),
    normalizeAngleDeg((Math.atan2(bottomDir.y, bottomDir.x) * 180) / Math.PI),
    normalizeAngleDeg((Math.atan2(leftDir.y, leftDir.x) * 180) / Math.PI - 90),
  ];

  // Outward diagonal vectors for each corner (used for outside-corner rotate hit zones & cursors)
  const diagOut = (c: ScreenPoint, prevEdgePt: ScreenPoint, nextEdgePt: ScreenPoint, fx: number, fy: number) => {
    const d1 = unit2(c.x - prevEdgePt.x, c.y - prevEdgePt.y, fx, fy);
    const d2 = unit2(c.x - nextEdgePt.x, c.y - nextEdgePt.y, fx, fy);
    return unit2(d1.x + d2.x, d1.y + d2.y, fx, fy);
  };

  const outTL = diagOut(tl, tr, bl, -0.707, -0.707);
  const outTR = diagOut(tr, tl, br, 0.707, -0.707);
  const outBR = diagOut(br, bl, tr, 0.707, 0.707);
  const outBL = diagOut(bl, br, tl, -0.707, 0.707);

  const ROTATE_OFFSET_PX = 16;
  const rotatePoints: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] = [
    { x: tl.x + outTL.x * ROTATE_OFFSET_PX, y: tl.y + outTL.y * ROTATE_OFFSET_PX },
    { x: tr.x + outTR.x * ROTATE_OFFSET_PX, y: tr.y + outTR.y * ROTATE_OFFSET_PX },
    { x: br.x + outBR.x * ROTATE_OFFSET_PX, y: br.y + outBR.y * ROTATE_OFFSET_PX },
    { x: bl.x + outBL.x * ROTATE_OFFSET_PX, y: bl.y + outBL.y * ROTATE_OFFSET_PX },
  ];

  const rotateAnglesDeg: [number, number, number, number] = [
    normalizeAngleDeg((Math.atan2(outTL.y, outTL.x) * 180) / Math.PI),
    normalizeAngleDeg((Math.atan2(outTR.y, outTR.x) * 180) / Math.PI),
    normalizeAngleDeg((Math.atan2(outBR.y, outBR.x) * 180) / Math.PI),
    normalizeAngleDeg((Math.atan2(outBL.y, outBL.x) * 180) / Math.PI),
  ];

  // Edge resize cursor directions (perpendicular to each projected edge, pointing outward)
  const edgeNormalDeg = (p0: ScreenPoint, p1: ScreenPoint, refOut: ScreenPoint) => {
    const dir = unit2(p1.x - p0.x, p1.y - p0.y, 1, 0);
    let nx = -dir.y;
    let ny = dir.x;
    if (nx * refOut.x + ny * refOut.y < 0) {
      nx = -nx;
      ny = -ny;
    }
    return normalizeAngleDeg((Math.atan2(ny, nx) * 180) / Math.PI);
  };

  const edgeAnglesDeg: [number, number, number, number] = [
    edgeNormalDeg(tl, tr, { x: topMid.x - center.x, y: topMid.y - center.y }),
    edgeNormalDeg(tr, br, { x: rightMid.x - center.x, y: rightMid.y - center.y }),
    edgeNormalDeg(bl, br, { x: bottomMid.x - center.x, y: bottomMid.y - center.y }),
    edgeNormalDeg(tl, bl, { x: leftMid.x - center.x, y: leftMid.y - center.y }),
  ];

  // 3D-projected Rectangle corner-radius dot positions (matching Raylight's 10x10 inward dots)
  const minHalf = Math.min(hw, hh);
  const screenSpan = Math.min(Math.hypot(tr.x - tl.x, tr.y - tl.y), Math.hypot(bl.x - tl.x, bl.y - tl.y));
  const pxToLocal = screenSpan > 1 ? (minHalf * 2) / screenSpan : 1;
  const minInsetLocal = Math.min(minHalf * 0.45, Math.max(8, 14 * pxToLocal));

  const insetFor = (pct: number) => {
    const clamped = Math.min(100, Math.max(0, pct));
    const radLocal = minHalf * (clamped / 100);
    return Math.min(minHalf * 0.85, Math.max(minInsetLocal, radLocal * 0.65));
  };

  const rTL = insetFor(cornerRadii ? cornerRadii.tl : cornerRadiusPct);
  const rTR = insetFor(cornerRadii ? cornerRadii.tr : cornerRadiusPct);
  const rBR = insetFor(cornerRadii ? cornerRadii.br : cornerRadiusPct);
  const rBL = insetFor(cornerRadii ? cornerRadii.bl : cornerRadiusPct);

  const radiusDots: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] = [
    localToScreen(-hw + rTL, hh - rTL) ?? tl,
    localToScreen(hw - rTR, hh - rTR) ?? tr,
    localToScreen(hw - rBR, -hh + rBR) ?? br,
    localToScreen(-hw + rBL, -hh + rBL) ?? bl,
  ];

  // Bottom edge angle & pill placement (centered below bottom edge, rotated with bottom edge)
  const bottomEdgeRad = Math.atan2(br.y - bl.y, br.x - bl.x);
  let outBottomX = -Math.sin(bottomEdgeRad);
  let outBottomY = Math.cos(bottomEdgeRad);
  if (outBottomX * (bottomMid.x - center.x) + outBottomY * (bottomMid.y - center.y) < 0) {
    outBottomX = -outBottomX;
    outBottomY = -outBottomY;
  }
  const pillPos: ScreenPoint = {
    x: bottomMid.x + outBottomX * 10,
    y: bottomMid.y + outBottomY * 10,
  };

  const isTiltedOrRotated =
    Math.abs(t.rotation) > 0.5 ||
    Math.abs(t.tiltX) > 0.5 ||
    Math.abs(t.tiltY) > 0.5 ||
    Math.abs(cornerAnglesDeg[0]) > 1.5;

  return {
    corners,
    edges,
    cornerAnglesDeg,
    edgeAnglesDeg,
    rotatePoints,
    rotateAnglesDeg,
    radiusDots,
    center,
    bottomEdgeRad,
    pillPos,
    isTiltedOrRotated,
  };
}

export interface LineEndpointDragResult {
  x: number;
  y: number;
  z: number;
  width: number;
  rotation: number;
  snappedHorizontal: boolean;
  snappedVertical: boolean;
}

/**
 * Computes updated Line / Arrow transform when dragging either endpoint (`start` = left end,
 * `end` = right end) in the layer's 3D plane, keeping the opposite endpoint anchored in 3D space.
 */
export function computeLineEndpointDrag(
  initial: Transform3D,
  which: 'start' | 'end',
  localDragPos: { x: number; y: number },
  shiftSnap45: boolean,
): LineEndpointDragResult {
  const scale = Math.max(0.001, (initial.scale ?? 100) / 100);
  const halfLen = (initial.width * scale) * 0.5;
  // Local coordinates in the initial layer's 2D plane (X right, Y up in Three.js)
  const fixedLocalX = which === 'end' ? -halfLen : halfLen;
  const fixedLocalY = 0;

  let dx = localDragPos.x - fixedLocalX;
  let dy = localDragPos.y - fixedLocalY;
  let dist = Math.hypot(dx, dy);
  if (dist < 4 * scale) {
    dx = which === 'end' ? 4 * scale : -4 * scale;
    dy = 0;
    dist = 4 * scale;
  }

  // Convert local plane vector into parent-aligned 2D angle (document Y-down: clockwise positive)
  let deltaRad = Math.atan2(-dy, dx);
  const baseRad = THREE.MathUtils.degToRad(initial.rotation);
  let totalRad = which === 'end' ? baseRad + deltaRad : baseRad + deltaRad + Math.PI;

  let snappedHorizontal = false;
  let snappedVertical = false;
  if (shiftSnap45) {
    totalRad = Math.round(totalRad / (Math.PI / 4)) * (Math.PI / 4);
  } else {
    const deg = normalizeAngleDeg(THREE.MathUtils.radToDeg(totalRad));
    const nearH = Math.abs(deg) < 2 || Math.abs(Math.abs(deg) - 180) < 2;
    const nearV = Math.abs(Math.abs(deg) - 90) < 2;
    if (nearH) {
      totalRad = Math.abs(deg) < 90 ? 0 : Math.PI;
      snappedHorizontal = true;
    } else if (nearV) {
      totalRad = deg > 0 ? Math.PI / 2 : -Math.PI / 2;
      snappedVertical = true;
    }
  }

  // Recompute moving endpoint in initial local frame after snapping
  const snappedDeltaRad = which === 'end' ? totalRad - baseRad : totalRad - baseRad - Math.PI;
  const moveLocalX = fixedLocalX + Math.cos(snappedDeltaRad) * dist;
  const moveLocalY = fixedLocalY - Math.sin(snappedDeltaRad) * dist;

  const midLocal = new THREE.Vector3(
    (fixedLocalX + moveLocalX) * 0.5,
    (fixedLocalY + moveLocalY) * 0.5,
    0,
  ).applyEuler(transformToEuler(initial));

  const nextWidth = Math.max(8, Math.round((dist / scale) * 10) / 10);
  const nextRotation = Math.round(normalizeAngleDeg(THREE.MathUtils.radToDeg(totalRad)) * 10) / 10;

  return {
    x: Math.round((initial.x + midLocal.x) * 10) / 10,
    y: Math.round((initial.y - midLocal.y) * 10) / 10,
    z: Math.round((initial.z + midLocal.z) * 10) / 10,
    width: nextWidth,
    rotation: nextRotation,
    snappedHorizontal,
    snappedVertical,
  };
}

/**
 * Computes corner radius percentage `[0..100]` from a pointer point projected onto a Rectangle's
 * local 3D plane (`localX, localY` in Three.js Y-up units relative to layer center).
 */
export function computeCornerRadiusFromLocalPoint(
  width: number,
  height: number,
  scalePct: number,
  corner: 'tl' | 'tr' | 'br' | 'bl',
  localX: number,
  localY: number,
): number {
  const scale = Math.max(0.001, scalePct / 100);
  const hw = (width * scale) * 0.5;
  const hh = (height * scale) * 0.5;
  const maxR = Math.max(1, Math.min(hw, hh));

  const cx = corner === 'tl' || corner === 'bl' ? -hw : hw;
  const cy = corner === 'tl' || corner === 'tr' ? hh : -hh;
  const inX = corner === 'tl' || corner === 'bl' ? 1 : -1;
  const inY = corner === 'tl' || corner === 'tr' ? -1 : 1;

  // Project vector from corner to pointer onto the inward 45° corner bisector
  const dx = localX - cx;
  const dy = localY - cy;
  const alongX = dx * inX;
  const alongY = dy * inY;
  const inset = Math.max(0, Math.min(maxR, (alongX + alongY) * 0.5));
  return Math.round(Math.min(100, Math.max(0, (inset / maxR) * 100)));
}
