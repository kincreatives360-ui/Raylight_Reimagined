import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { isShapeDrawTool } from '@/engine/tools/tool-registry';
import { resolveLayerVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { computeVectorBounds, findClosestSegmentHit } from '@/engine/vector/vector-bounds';
import {
  deleteVectorPoints,
  insertPointOnSegment,
  recenterVectorGeometry,
  toggleSubpathClosed,
} from '@/engine/vector/vector-path-ops';
import {
  moveVectorAnchor,
  moveVectorHandle,
  setVectorPointKind,
  toggleVectorPointCornerSmooth,
} from '@/engine/vector/vector-point-ops';
import { vectorGeometryToSvgPath } from '@/engine/vector/vector-to-shape';
import { computeCompMatteRect } from '@/engine/webgl/CameraController';
import { findLayerById, findParentLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createId, createLayer } from '@/model/factories';
import type {
  CompNode,
  LayerNode,
  LayerType,
  VectorGeometry,
  VectorPathPoint,
  VectorPointKind,
} from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';

export interface VectorDrawingOverlayProps {
  comp: CompNode;
  shotId: string | null;
}

type VectorDragTarget =
  | { kind: 'anchor'; subpathId: string; pointId: string }
  | { kind: 'handle'; subpathId: string; pointId: string; which: 'in' | 'out' };

function syncLayerVectorBounds(layer: LayerNode): void {
  if (!layer.vectorGeometry) return;
  const bounds = computeVectorBounds(layer.vectorGeometry);
  if (!bounds) return;
  layer.transform.width = Math.max(8, Math.round(bounds.width));
  layer.transform.height = Math.max(8, Math.round(bounds.height));
}

/**
 * Builds exact forward/inverse 2D affine transforms between a layer's local space
 * and comp coordinates, composing all parent Group/Frame transforms, scale, and rotation.
 */
function buildLayer2DTransform(shotLayers: LayerNode[], target: LayerNode): {
  localToComp: (lx: number, ly: number) => { x: number; y: number };
  compToLocal: (cx: number, cy: number) => { x: number; y: number };
} {
  const chain: LayerNode[] = [];
  let cur: LayerNode | null = target;
  while (cur) {
    chain.unshift(cur);
    cur = findParentLayerById(shotLayers, cur.id);
  }

  const localToComp = (lx: number, ly: number) => {
    let x = lx;
    let y = ly;
    for (let i = chain.length - 1; i >= 0; i--) {
      const t = chain[i].transform;
      const s = Math.max(0.001, (t.scale ?? 100) / 100);
      const rad = ((t.rotation ?? 0) * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const sx = x * s;
      const sy = y * s;
      x = t.x + sx * cosR - sy * sinR;
      y = t.y + sx * sinR + sy * cosR;
    }
    return { x, y };
  };

  const compToLocal = (cx: number, cy: number) => {
    let x = cx;
    let y = cy;
    for (let i = 0; i < chain.length; i++) {
      const t = chain[i].transform;
      const s = Math.max(0.001, (t.scale ?? 100) / 100);
      const rad = -((t.rotation ?? 0) * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const dx = x - t.x;
      const dy = y - t.y;
      x = (dx * cosR - dy * sinR) / s;
      y = (dx * sinR + dy * cosR) / s;
    }
    return { x, y };
  };

  return { localToComp, compToLocal };
}

/**
 * Figma-standard Shape Drag-to-Draw (`Rectangle R`, `Ellipse O`, `Polygon`, `Line N`, `Arrow ⇧L`, `Frame F`)
 * + Cubic Bézier `Pen Tool (P)` (click corner, click-drag smooth handles, click first point to close)
 * + Full `Vector Edit Mode` (stable point IDs, anchor & handle dragging, Alt break-symmetry,
 *   double-click corner/smooth toggle, click-on-segment De Casteljau split, Delete points, Open/Close).
 */
export function VectorDrawingOverlay({ comp, shotId }: VectorDrawingOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const vectorEditLayerId = useEditorUIStore((s) => s.vectorEditLayerId);
  const setVectorEditLayerId = useEditorUIStore((s) => s.setVectorEditLayerId);
  const eyedropperActive = useEyedropperStore((s) => s.active);

  const [shapeDrag, setShapeDrag] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    shift: boolean;
    alt: boolean;
  } | null>(null);

  // Pen drawing state: full cubic Bézier points in comp coordinates
  const [penPoints, setPenPoints] = useState<VectorPathPoint[]>([]);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);
  const penDragRef = useRef<{ pointerId: number; pointId: string; moved: boolean } | null>(null);

  // Vector edit state: selected stable point IDs + active drag target
  const [selectedPointIds, setSelectedPointIds] = useState<string[]>([]);
  const [hoverSegmentPt, setHoverSegmentPt] = useState<{ x: number; y: number } | null>(null);
  const editDragRef = useRef<{ pointerId: number; target: VectorDragTarget } | null>(null);

  useEffect(() => {
    setSelectedPointIds([]);
    setHoverSegmentPt(null);
  }, [vectorEditLayerId]);

  const toCompCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const matte = computeCompMatteRect(rect.width, rect.height, comp.width, comp.height, 12);
    const x = ((clientX - rect.left - matte.left) / Math.max(1, matte.width) - 0.5) * comp.width;
    const y = ((clientY - rect.top - matte.top) / Math.max(1, matte.height) - 0.5) * comp.height;
    return { x, y };
  };

  const commitPenPath = (closed: boolean, pointsOverride?: VectorPathPoint[]) => {
    const pts = pointsOverride ?? penPoints;
    if (!shotId || pts.length < 2) {
      setPenPoints([]);
      setPenCursor(null);
      return;
    }

    const geom: VectorGeometry = {
      version: 1,
      fillRule: 'nonzero',
      subpaths: [
        {
          id: createId('vsub'),
          closed,
          points: structuredClone(pts),
        },
      ],
    };
    const centered = recenterVectorGeometry(geom);
    const cx = centered ? Math.round(centered.offsetX) : 0;
    const cy = centered ? Math.round(centered.offsetY) : 0;
    const w = centered ? Math.max(16, Math.round(centered.width)) : 100;
    const h = centered ? Math.max(16, Math.round(centered.height)) : 100;

    const layer = createLayer('polygon', 'Path');
    layer.transform.x = cx;
    layer.transform.y = cy;
    layer.transform.width = w;
    layer.transform.height = h;
    layer.vectorGeometry = geom;
    layer.vectorClosed = closed;
    layer.fill.enabled = closed;
    layer.fill.color = 'D9D9D9';
    layer.stroke.enabled = true;
    layer.stroke.color = 'FFFFFF';
    layer.stroke.width = 2;

    mutate('Create vector path', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shotId);
      targetShot?.layers.unshift(layer);
    });

    setPenPoints([]);
    setPenCursor(null);
    penDragRef.current = null;
    selectLayer(layer.id);
    setActiveTool('select');
    setVectorEditLayerId(layer.id);
  };

  const mutateEditLayerVector = (label: string, fn: (geom: VectorGeometry, layer: LayerNode) => void) => {
    if (!shotId || !vectorEditLayerId) return;
    mutate(label, (draft) => {
      const s = draft.canvas.comps.find((c) => c.id === comp.id)?.shots.find((sh) => sh.id === shotId);
      if (!s) return;
      updateLayerById(s.layers, vectorEditLayerId, (l) => {
        if (!l.vectorGeometry) {
          const resolved = resolveLayerVectorGeometry(l);
          if (!resolved) return;
          l.vectorGeometry = structuredClone(resolved);
        }
        // Clear legacy vectorPoints once canonical vectorGeometry is edited so old points never resurrect
        delete l.vectorPoints;
        fn(l.vectorGeometry, l);
        syncLayerVectorBounds(l);
      });
    });
  };

  const keydownStateRef = useRef({
    activeTool,
    penPoints,
    vectorEditLayerId,
    selectedPointIds,
    commitPenPath,
    mutateEditLayerVector,
  });
  keydownStateRef.current = {
    activeTool,
    penPoints,
    vectorEditLayerId,
    selectedPointIds,
    commitPenPath,
    mutateEditLayerVector,
  };

  // Keyboard bindings for Pen & Vector Edit Mode (Enter, Escape, Backspace/Delete selected points)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const current = keydownStateRef.current;

      if (current.activeTool === 'pen') {
        if (e.key === 'Enter') {
          e.preventDefault();
          current.commitPenPath(false);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setPenPoints([]);
          setPenCursor(null);
          penDragRef.current = null;
          setActiveTool('select');
        }
        return;
      }

      if (current.vectorEditLayerId) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (editDragRef.current) {
            const pid = editDragRef.current.pointerId;
            if (svgRef.current?.hasPointerCapture(pid)) svgRef.current.releasePointerCapture(pid);
            editDragRef.current = null;
            abortTransaction();
          }
          setSelectedPointIds([]);
          setVectorEditLayerId(null);
        } else if (
          (e.key === 'Backspace' || e.key === 'Delete') &&
          current.selectedPointIds.length > 0
        ) {
          e.preventDefault();
          e.stopPropagation();
          const idSet = new Set(current.selectedPointIds);
          let remainingSubpaths = 0;
          current.mutateEditLayerVector('Delete vector points', (geom) => {
            deleteVectorPoints(geom, idSet);
            remainingSubpaths = geom.subpaths.length;
          });
          setSelectedPointIds([]);
          if (remainingSubpaths === 0) setVectorEditLayerId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (editDragRef.current) {
        const pid = editDragRef.current.pointerId;
        if (svgRef.current?.hasPointerCapture(pid)) svgRef.current.releasePointerCapture(pid);
        editDragRef.current = null;
        abortTransaction();
      }
    };
  }, [abortTransaction, setActiveTool, setVectorEditLayerId]);

  const finishEditDrag = (e: PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (!editDragRef.current || editDragRef.current.pointerId !== e.pointerId) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    editDragRef.current = null;
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  if (eyedropperActive) return null;

  // 1. Vector Edit Mode Overlay (for canonical VectorGeometry & legacy vectorPoints layers)
  if (vectorEditLayerId && shotId) {
    const shot = comp.shots.find((s) => s.id === shotId);
    const editLayer = shot ? findLayerById(shot.layers, vectorEditLayerId) : null;
    const resolvedGeom = editLayer ? resolveLayerVectorGeometry(editLayer) : null;

    if (shot && editLayer && resolvedGeom && resolvedGeom.subpaths.length > 0) {
      const { localToComp, compToLocal } = buildLayer2DTransform(shot.layers, editLayer);
      const toSvg = (px: number, py: number) => {
        const c = localToComp(px, py);
        return { x: c.x + comp.width / 2, y: c.y + comp.height / 2 };
      };

      const primarySub = resolvedGeom.subpaths[0];
      const svgPathD = vectorGeometryToSvgPath(resolvedGeom, toSvg);
      const selectedSet = new Set(selectedPointIds);

      // Find first selected point's metadata for the toolbar pill
      let activePointMeta: { subpathId: string; point: VectorPathPoint } | null = null;
      for (const sub of resolvedGeom.subpaths) {
        for (const pt of sub.points) {
          if (selectedSet.has(pt.id)) {
            activePointMeta = { subpathId: sub.id, point: pt };
            break;
          }
        }
        if (activePointMeta) break;
      }

      const handleAnchorDoubleClick = (subId: string, ptId: string) => (e: React.MouseEvent) => {
        e.stopPropagation();
        mutateEditLayerVector('Toggle corner/smooth point', (geom) => {
          toggleVectorPointCornerSmooth(geom, subId, ptId);
        });
      };

      const handleAnchorPointerDown = (subId: string, ptId: string) => (e: PointerEvent<SVGElement>) => {
        e.stopPropagation();
        svgRef.current?.setPointerCapture(e.pointerId);
        if (e.shiftKey) {
          setSelectedPointIds((prev) =>
            prev.includes(ptId) ? prev.filter((id) => id !== ptId) : [...prev, ptId],
          );
        } else {
          setSelectedPointIds([ptId]);
        }
        editDragRef.current = {
          pointerId: e.pointerId,
          target: { kind: 'anchor', subpathId: subId, pointId: ptId },
        };
        beginTransaction('Move vector anchor');
      };

      const renderHandle = (
        subId: string,
        ptId: string,
        which: 'in' | 'out',
        anchorSvg: { x: number; y: number },
        handleSvg: { x: number; y: number },
      ) => (
        <g key={`${ptId}-${which}`}>
          <line
            x1={anchorSvg.x}
            y1={anchorSvg.y}
            x2={handleSvg.x}
            y2={handleSvg.y}
            stroke="var(--primary)"
            strokeOpacity="0.7"
            strokeWidth="1"
          />
          <circle
            data-vector-handle-in={which === 'in' ? ptId : undefined}
            data-vector-handle-out={which === 'out' ? ptId : undefined}
            cx={handleSvg.x}
            cy={handleSvg.y}
            r="3.5"
            fill="#ffffff"
            stroke="var(--primary)"
            strokeWidth="1.25"
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              svgRef.current?.setPointerCapture(e.pointerId);
              setSelectedPointIds([ptId]);
              editDragRef.current = {
                pointerId: e.pointerId,
                target: { kind: 'handle', subpathId: subId, pointId: ptId, which },
              };
              beginTransaction('Adjust Bézier handle');
            }}
          />
        </g>
      );

      return (
        <>
          <svg
            ref={svgRef}
            aria-label="Vector edit overlay"
            viewBox={`0 0 ${comp.width} ${comp.height}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ padding: 12, boxSizing: 'border-box' }}
            onPointerMove={(e) => {
              const { x, y } = toCompCoords(e.clientX, e.clientY);
              const local = compToLocal(x, y);

              if (editDragRef.current) {
                const { target } = editDragRef.current;
                if (target.kind === 'anchor') {
                  mutateEditLayerVector('Move vector anchor', (geom) => {
                    moveVectorAnchor(geom, target.subpathId, target.pointId, local.x, local.y);
                  });
                } else {
                  const sub = resolvedGeom.subpaths.find((s) => s.id === target.subpathId);
                  const anchor = sub?.points.find((p) => p.id === target.pointId);
                  if (anchor) {
                    const hx = local.x - anchor.x;
                    const hy = local.y - anchor.y;
                    mutateEditLayerVector('Adjust Bézier handle', (geom) => {
                      moveVectorHandle(geom, target.subpathId, target.pointId, target.which, hx, hy, {
                        breakSymmetry: e.altKey,
                      });
                    });
                  }
                }
                return;
              }

              // Show hover insertion dot when cursor is near a curve segment
              const hit = findClosestSegmentHit(resolvedGeom, local.x, local.y, 12);
              setHoverSegmentPt(hit ? toSvg(hit.x, hit.y) : null);
            }}
            onPointerUp={(e) => finishEditDrag(e, false)}
            onPointerCancel={(e) => finishEditDrag(e, true)}
            className="pointer-events-auto absolute inset-0 z-25 h-full w-full select-none"
          >
            <rect
              data-vector-edit-background="true"
              width={comp.width}
              height={comp.height}
              fill="transparent"
              onClick={() => {
                setSelectedPointIds([]);
                setVectorEditLayerId(null);
              }}
            />

            {/* Crisp curved SVG path */}
            <path
              d={svgPathD}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Invisible wider hit stroke for De Casteljau click-to-insert point on segment */}
            <path
              d={svgPathD}
              fill="none"
              stroke="transparent"
              strokeWidth="14"
              className="cursor-copy"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                const { x, y } = toCompCoords(e.clientX, e.clientY);
                const local = compToLocal(x, y);
                const hit = findClosestSegmentHit(resolvedGeom, local.x, local.y, 16);
                if (!hit) return;
                let insertedId: string | null = null;
                mutateEditLayerVector('Insert point on curve', (geom) => {
                  insertedId = insertPointOnSegment(geom, hit.subpathId, hit.segmentIndex, hit.t);
                });
                if (insertedId) setSelectedPointIds([insertedId]);
              }}
            />

            {/* Segment hover insertion indicator */}
            {hoverSegmentPt ? (
              <circle
                cx={hoverSegmentPt.x}
                cy={hoverSegmentPt.y}
                r="3.5"
                fill="var(--primary)"
                fillOpacity="0.65"
                className="pointer-events-none"
              />
            ) : null}

            {/* Tangent handle arms & knobs + Anchor nodes */}
            {resolvedGeom.subpaths.map((sub) =>
              sub.points.map((pt) => {
                const anchorSvg = toSvg(pt.x, pt.y);
                const isSelected = selectedSet.has(pt.id);
                const showHandles = isSelected || Boolean(pt.handleIn || pt.handleOut);
                const inSvg = pt.handleIn ? toSvg(pt.x + pt.handleIn.x, pt.y + pt.handleIn.y) : null;
                const outSvg = pt.handleOut ? toSvg(pt.x + pt.handleOut.x, pt.y + pt.handleOut.y) : null;

                return (
                  <g key={pt.id}>
                    {showHandles && inSvg ? renderHandle(sub.id, pt.id, 'in', anchorSvg, inSvg) : null}
                    {showHandles && outSvg ? renderHandle(sub.id, pt.id, 'out', anchorSvg, outSvg) : null}

                    {pt.kind === 'corner' ? (
                      <rect
                        data-vector-edit-point={pt.id}
                        x={anchorSvg.x - 4}
                        y={anchorSvg.y - 4}
                        width="8"
                        height="8"
                        rx="1"
                        fill={isSelected ? 'var(--primary)' : '#ffffff'}
                        stroke={isSelected ? '#ffffff' : 'var(--primary)'}
                        strokeWidth="1.5"
                        className="cursor-move"
                        onDoubleClick={handleAnchorDoubleClick(sub.id, pt.id)}
                        onPointerDown={handleAnchorPointerDown(sub.id, pt.id)}
                      />
                    ) : (
                      <circle
                        data-vector-edit-point={pt.id}
                        cx={anchorSvg.x}
                        cy={anchorSvg.y}
                        r="4.5"
                        fill={isSelected ? 'var(--primary)' : '#ffffff'}
                        stroke={isSelected ? '#ffffff' : 'var(--primary)'}
                        strokeWidth="1.5"
                        className="cursor-move"
                        onDoubleClick={handleAnchorDoubleClick(sub.id, pt.id)}
                        onPointerDown={handleAnchorPointerDown(sub.id, pt.id)}
                      />
                    )}
                  </g>
                );
              }),
            )}
          </svg>

          {/* Vector Edit Mode Floating Action Bar */}
          <div className="absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-popover/95 p-1 text-xs shadow-xl">
            <span className="px-2 text-[11px] font-medium text-muted-foreground">Vector edit</span>

            {primarySub ? (
              <Button
                size="xs"
                variant="secondary"
                onClick={() =>
                  mutateEditLayerVector(primarySub.closed ? 'Open path' : 'Close path', (geom, l) => {
                    toggleSubpathClosed(geom, primarySub.id);
                    const nextClosed = geom.subpaths[0]?.closed ?? false;
                    l.vectorClosed = nextClosed;
                    if (nextClosed && !l.fill.enabled) l.fill.enabled = true;
                  })
                }
                className="h-6 px-2 text-[10px]"
              >
                {primarySub.closed ? 'Open path' : 'Close path'}
              </Button>
            ) : null}

            {activePointMeta ? (
              <div className="flex items-center gap-0.5 rounded-sm bg-secondary/70 p-0.5">
                {(['corner', 'smooth', 'symmetric'] as readonly VectorPointKind[]).map((k) => (
                  <Button
                    key={k}
                    size="xs"
                    variant={activePointMeta!.point.kind === k ? 'primary' : 'ghost'}
                    onClick={() =>
                      mutateEditLayerVector(`Set point ${k}`, (geom) => {
                        setVectorPointKind(geom, activePointMeta!.subpathId, activePointMeta!.point.id, k, {
                          clearHandlesOnCorner: k === 'corner',
                        });
                      })
                    }
                    className="h-5 px-1.5 text-[10px] capitalize"
                  >
                    {k}
                  </Button>
                ))}
              </div>
            ) : null}

            <Button size="xs" variant="primary" onClick={() => setVectorEditLayerId(null)} className="h-6 px-2.5">
              Done
            </Button>
          </div>
        </>
      );
    }
  }

  // 2. Cubic Bézier Pen Tool Interactive Drawing (click = corner, click-drag = symmetric handles)
  if (activeTool === 'pen') {
    const firstPt = penPoints[0];
    const toSvg = (x: number, y: number) => ({ x: x + comp.width / 2, y: y + comp.height / 2 });
    const previewGeom: VectorGeometry = {
      version: 1,
      fillRule: 'nonzero',
      subpaths: [{ id: 'preview', closed: false, points: penPoints }],
    };
    const committedD = penPoints.length >= 2 ? vectorGeometryToSvgPath(previewGeom, toSvg) : '';
    const lastPt = penPoints[penPoints.length - 1];

    let rubberBandD = '';
    if (lastPt && penCursor && !penDragRef.current) {
      const a = toSvg(lastPt.x, lastPt.y);
      const b = toSvg(penCursor.x, penCursor.y);
      if (lastPt.handleOut) {
        const c1 = toSvg(lastPt.x + lastPt.handleOut.x, lastPt.y + lastPt.handleOut.y);
        rubberBandD = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${b.x.toFixed(2)} ${b.y.toFixed(2)}, ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
      } else {
        rubberBandD = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
      }
    }

    return (
      <svg
        ref={svgRef}
        aria-label="Pen drawing overlay"
        viewBox={`0 0 ${comp.width} ${comp.height}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ padding: 12, boxSizing: 'border-box' }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const { x, y } = toCompCoords(e.clientX, e.clientY);
          // Click on first anchor closes the path
          if (firstPt && penPoints.length >= 2 && Math.hypot(x - firstPt.x, y - firstPt.y) < 28) {
            commitPenPath(true);
            return;
          }
          svgRef.current?.setPointerCapture(e.pointerId);
          const id = createId('vpt');
          const nextPt: VectorPathPoint = {
            id,
            x: Math.round(x * 100) / 100,
            y: Math.round(y * 100) / 100,
            kind: 'corner',
          };
          setPenPoints((prev) => [...prev, nextPt]);
          penDragRef.current = { pointerId: e.pointerId, pointId: id, moved: false };
        }}
        onPointerMove={(e) => {
          const { x, y } = toCompCoords(e.clientX, e.clientY);
          setPenCursor({ x, y });
          const drag = penDragRef.current;
          if (!drag || drag.pointerId !== e.pointerId) return;
          setPenPoints((prev) =>
            prev.map((pt) => {
              if (pt.id !== drag.pointId) return pt;
              const hx = Math.round((x - pt.x) * 100) / 100;
              const hy = Math.round((y - pt.y) * 100) / 100;
              if (Math.hypot(hx, hy) < 4) return pt;
              drag.moved = true;
              return {
                ...pt,
                kind: 'symmetric',
                handleOut: { x: hx, y: hy },
                handleIn: { x: -hx, y: -hy },
              };
            }),
          );
        }}
        onPointerUp={(e) => {
          if (penDragRef.current?.pointerId === e.pointerId) {
            if (svgRef.current?.hasPointerCapture(e.pointerId)) {
              svgRef.current.releasePointerCapture(e.pointerId);
            }
            penDragRef.current = null;
          }
        }}
        onDoubleClick={() => commitPenPath(false)}
        className="pointer-events-auto absolute inset-0 z-25 h-full w-full cursor-crosshair select-none"
      >
        {committedD ? (
          <path
            d={committedD}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {rubberBandD ? (
          <path
            d={rubberBandD}
            fill="none"
            stroke="var(--primary)"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        ) : null}
        {penPoints.map((pt, idx) => {
          const a = toSvg(pt.x, pt.y);
          const hIn = pt.handleIn ? toSvg(pt.x + pt.handleIn.x, pt.y + pt.handleIn.y) : null;
          const hOut = pt.handleOut ? toSvg(pt.x + pt.handleOut.x, pt.y + pt.handleOut.y) : null;
          return (
            <g key={pt.id}>
              {hIn ? (
                <>
                  <line x1={a.x} y1={a.y} x2={hIn.x} y2={hIn.y} stroke="var(--primary)" strokeOpacity="0.7" strokeWidth="1" />
                  <circle cx={hIn.x} cy={hIn.y} r="3" fill="#ffffff" stroke="var(--primary)" strokeWidth="1.25" />
                </>
              ) : null}
              {hOut ? (
                <>
                  <line x1={a.x} y1={a.y} x2={hOut.x} y2={hOut.y} stroke="var(--primary)" strokeOpacity="0.7" strokeWidth="1" />
                  <circle cx={hOut.x} cy={hOut.y} r="3" fill="#ffffff" stroke="var(--primary)" strokeWidth="1.25" />
                </>
              ) : null}
              <circle
                cx={a.x}
                cy={a.y}
                r={idx === 0 && penPoints.length >= 2 ? 4.5 : 3.5}
                fill="#ffffff"
                stroke="var(--primary)"
                strokeWidth="1.25"
              />
            </g>
          );
        })}
      </svg>
    );
  }

  // 3. Figma-Standard Shape Drag-to-Draw (Rectangle, Ellipse, Polygon, Line, Arrow, Frame)
  if (!isShapeDrawTool(activeTool)) return null;

  const computeShapeBox = (drag: NonNullable<typeof shapeDrag>) => {
    let dx = drag.curX - drag.startX;
    let dy = drag.curY - drag.startY;
    if (drag.shift) {
      if (activeTool === 'line' || activeTool === 'arrow') {
        const angle = Math.atan2(dy, dx);
        const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
        const dist = Math.hypot(dx, dy);
        dx = Math.cos(snapped) * dist;
        dy = Math.sin(snapped) * dist;
      } else {
        const size = Math.max(Math.abs(dx), Math.abs(dy));
        dx = (dx >= 0 ? 1 : -1) * size;
        dy = (dy >= 0 ? 1 : -1) * size;
      }
    }
    const x1 = drag.alt ? drag.startX - dx : drag.startX;
    const y1 = drag.alt ? drag.startY - dy : drag.startY;
    const x2 = drag.startX + dx;
    const y2 = drag.startY + dy;
    return {
      left: Math.min(x1, x2),
      top: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      x1,
      y1,
      x2,
      y2,
    };
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !shotId) return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    const { x, y } = toCompCoords(e.clientX, e.clientY);
    setShapeDrag({
      startX: x,
      startY: y,
      curX: x,
      curY: y,
      shift: e.shiftKey,
      alt: e.altKey,
    });
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!shapeDrag) return;
    const { x, y } = toCompCoords(e.clientX, e.clientY);
    setShapeDrag((prev) => (prev ? { ...prev, curX: x, curY: y, shift: e.shiftKey, alt: e.altKey } : null));
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    if (!shapeDrag || !shotId) {
      setShapeDrag(null);
      return;
    }
    const box = computeShapeBox(shapeDrag);
    setShapeDrag(null);

    const isClick = Math.hypot(box.width, box.height) < 12;
    const finalW = isClick ? 200 : Math.max(16, Math.round(box.width));
    const finalH = isClick
      ? activeTool === 'line'
        ? 2
        : activeTool === 'arrow'
          ? 12
          : 200
      : Math.max(activeTool === 'line' ? 2 : activeTool === 'arrow' ? 12 : 16, Math.round(box.height));
    const cx = isClick ? Math.round(box.left) : Math.round(box.left + box.width / 2);
    const cy = isClick ? Math.round(box.top) : Math.round(box.top + box.height / 2);

    const layerType: LayerType = activeTool as LayerType;
    const label = activeTool === 'frame' ? 'Frame' : activeTool.charAt(0).toUpperCase() + activeTool.slice(1);
    const created = createLayer(layerType, label);
    created.transform.x = cx;
    created.transform.y = cy;
    created.transform.width = finalW;
    created.transform.height = finalH;

    if (layerType === 'polygon') created.polygonSides = 3;
    if (layerType === 'line' || layerType === 'arrow') {
      const len = Math.max(24, Math.round(Math.hypot(box.x2 - box.x1, box.y2 - box.y1)));
      if (!isClick) {
        created.transform.width = len;
        created.transform.height = layerType === 'line' ? 2 : 12;
        created.transform.rotation = Math.round((Math.atan2(box.y2 - box.y1, box.x2 - box.x1) * 180) / Math.PI);
      }
      created.fill.enabled = false;
      created.stroke.enabled = true;
      created.stroke.color = 'FFFFFF';
      created.stroke.alignment = 'Center';
      created.stroke.width = 2;
    } else if (layerType !== 'group' && layerType !== 'frame') {
      created.fill.color = 'D9D9D9';
    }

    mutate(`Draw ${label}`, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shotId);
      targetShot?.layers.unshift(created);
    });
    selectLayer(created.id);
    setActiveTool('select');
    toast.success(`Created ${label}`);
  };

  const handlePointerCancel = (e: PointerEvent<SVGSVGElement>) => {
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    setShapeDrag(null);
  };

  const preview = shapeDrag ? computeShapeBox(shapeDrag) : null;
  const toSvgX = (wx: number) => wx + comp.width / 2;
  const toSvgY = (wy: number) => wy + comp.height / 2;

  return (
    <svg
      ref={svgRef}
      aria-label="Shape drawing overlay"
      viewBox={`0 0 ${comp.width} ${comp.height}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ padding: 12, boxSizing: 'border-box' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className="pointer-events-auto absolute inset-0 z-25 h-full w-full cursor-crosshair select-none"
    >
      {preview ? (
        activeTool === 'ellipse' ? (
          <ellipse
            cx={toSvgX(preview.left + preview.width / 2)}
            cy={toSvgY(preview.top + preview.height / 2)}
            rx={Math.max(1, preview.width / 2)}
            ry={Math.max(1, preview.height / 2)}
            fill="rgba(59, 130, 246, 0.14)"
            stroke="var(--primary)"
            strokeWidth="1.5"
          />
        ) : activeTool === 'polygon' ? (
          <polygon
            points={[0, 1, 2]
              .map((i) => {
                const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
                const px = toSvgX(preview.left + preview.width / 2 + Math.cos(a) * (preview.width / 2));
                const py = toSvgY(preview.top + preview.height / 2 + Math.sin(a) * (preview.height / 2));
                return `${px.toFixed(1)},${py.toFixed(1)}`;
              })
              .join(' ')}
            fill="rgba(59, 130, 246, 0.14)"
            stroke="var(--primary)"
            strokeWidth="1.5"
          />
        ) : activeTool === 'line' || activeTool === 'arrow' ? (
          <line
            x1={toSvgX(preview.x1)}
            y1={toSvgY(preview.y1)}
            x2={toSvgX(preview.x2)}
            y2={toSvgY(preview.y2)}
            stroke="var(--primary)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : (
          <rect
            x={toSvgX(preview.left)}
            y={toSvgY(preview.top)}
            width={Math.max(1, preview.width)}
            height={Math.max(1, preview.height)}
            fill="rgba(59, 130, 246, 0.14)"
            stroke="var(--primary)"
            strokeWidth="1.5"
            strokeDasharray={activeTool === 'frame' ? '4 3' : undefined}
          />
        )
      ) : null}
    </svg>
  );
}
