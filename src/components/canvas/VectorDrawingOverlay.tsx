import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { findLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createLayer } from '@/model/factories';
import type { CompNode, LayerType } from '@/model/project-document';
import { computeCompMatteRect } from '@/engine/webgl/CameraController';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface VectorDrawingOverlayProps {
  comp: CompNode;
  shotId: string | null;
}

const SHAPE_DRAW_TOOLS = new Set(['rectangle', 'ellipse', 'polygon', 'line', 'arrow', 'frame']);

/**
 * Figma-standard Shape Drag-to-Draw (`Rectangle R`, `Ellipse O`, `Polygon`, `Line N`, `Arrow ⇧L`, `Frame F`)
 * + `Pen Tool (P)` vector path builder + Vector Edit Mode (`Move | Bend | Delete | Done`).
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

  const [shapeDrag, setShapeDrag] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    shift: boolean;
    alt: boolean;
  } | null>(null);

  const [penPoints, setPenPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);
  const [, setDraggingVertexIdx] = useState<number | null>(null);
  const draggingVertexRef = useRef<number | null>(null);
  const vertexPointerIdRef = useRef<number | null>(null);

  const toCompCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const matte = computeCompMatteRect(rect.width, rect.height, comp.width, comp.height, 12);
    const x = ((clientX - rect.left - matte.left) / Math.max(1, matte.width) - 0.5) * comp.width;
    const y = ((clientY - rect.top - matte.top) / Math.max(1, matte.height) - 0.5) * comp.height;
    return { x, y };
  };

  const commitPenPath = (closed: boolean) => {
    if (!shotId || penPoints.length < 2) {
      setPenPoints([]);
      setPenCursor(null);
      return;
    }
    const xs = penPoints.map((p) => p.x);
    const ys = penPoints.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const w = Math.max(24, Math.round(maxX - minX));
    const h = Math.max(24, Math.round(maxY - minY));
    const localPts = penPoints.map((p) => ({
      x: Math.round(p.x - cx),
      y: Math.round(p.y - cy),
    }));

    const layer = createLayer('polygon', 'Path');
    layer.transform.x = Math.round(cx);
    layer.transform.y = Math.round(cy);
    layer.transform.width = w;
    layer.transform.height = h;
    layer.vectorPoints = localPts;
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
    selectLayer(layer.id);
    setActiveTool('select');
    setVectorEditLayerId(layer.id);
  };

  const keydownStateRef = useRef({ activeTool, penPoints, vectorEditLayerId, commitPenPath });
  keydownStateRef.current = { activeTool, penPoints, vectorEditLayerId, commitPenPath };

  // Enter commits Pen path; Esc cancels Pen path or exits Vector Edit Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const current = keydownStateRef.current;
      if (current.activeTool === 'pen') {
        if (e.key === 'Enter') {
          e.preventDefault();
          current.commitPenPath(current.penPoints.length >= 3);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setPenPoints([]);
          setPenCursor(null);
          setActiveTool('select');
        }
      } else if (current.vectorEditLayerId && e.key === 'Escape') {
        e.preventDefault();
        if (draggingVertexRef.current !== null) {
          const pointerId = vertexPointerIdRef.current;
          if (pointerId !== null && svgRef.current?.hasPointerCapture(pointerId)) {
            svgRef.current.releasePointerCapture(pointerId);
          }
          vertexPointerIdRef.current = null;
          draggingVertexRef.current = null;
          setDraggingVertexIdx(null);
          abortTransaction();
        }
        setVectorEditLayerId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const pointerId = vertexPointerIdRef.current;
      if (pointerId !== null && svgRef.current?.hasPointerCapture(pointerId)) {
        svgRef.current.releasePointerCapture(pointerId);
      }
      if (draggingVertexRef.current !== null) abortTransaction();
      vertexPointerIdRef.current = null;
      draggingVertexRef.current = null;
    };
  }, [abortTransaction, setActiveTool, setDraggingVertexIdx, setPenCursor, setPenPoints, setVectorEditLayerId]);

  const finishVertexDrag = (e: PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (vertexPointerIdRef.current !== e.pointerId) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    vertexPointerIdRef.current = null;
    draggingVertexRef.current = null;
    setDraggingVertexIdx(null);
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  // 1. Vector Edit Mode Overlay (for Pen-drawn Path layers)
  if (vectorEditLayerId && shotId) {
    const shot = comp.shots.find((s) => s.id === shotId);
    const editLayer = shot ? findLayerById(shot.layers, vectorEditLayerId) : null;
    if (editLayer?.vectorPoints && editLayer.vectorPoints.length >= 2) {
      const toSvg = (px: number, py: number) => ({
        x: editLayer.transform.x + px + comp.width / 2,
        y: editLayer.transform.y + py + comp.height / 2,
      });

      return (
        <>
          <svg
            ref={svgRef}
            aria-label="Vector edit overlay"
            viewBox={`0 0 ${comp.width} ${comp.height}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ padding: 12, boxSizing: 'border-box' }}
            onPointerMove={(e) => {
              const vertexIdx = draggingVertexRef.current;
              if (vertexIdx === null) return;
              const { x, y } = toCompCoords(e.clientX, e.clientY);
              mutate('Move path vertex', (draft) => {
                const s = draft.canvas.comps.find((c) => c.id === comp.id)?.shots.find((sh) => sh.id === shotId);
                if (!s) return;
                updateLayerById(s.layers, editLayer.id, (l) => {
                  if (!l.vectorPoints?.[vertexIdx]) return;
                  l.vectorPoints[vertexIdx] = {
                    x: Math.round(x - l.transform.x),
                    y: Math.round(y - l.transform.y),
                  };
                });
              });
            }}
            onPointerUp={(e) => finishVertexDrag(e, false)}
            onPointerCancel={(e) => finishVertexDrag(e, true)}
            className="pointer-events-auto absolute inset-0 z-25 h-full w-full select-none"
          >
            <rect
              data-vector-edit-background="true"
              width={comp.width}
              height={comp.height}
              fill="transparent"
              onClick={() => setVectorEditLayerId(null)}
            />
            <polyline
              points={editLayer.vectorPoints
                .map((p) => {
                  const pt = toSvg(p.x, p.y);
                  return `${pt.x},${pt.y}`;
                })
                .join(' ')}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="1.5"
            />
            {editLayer.vectorPoints.map((p, idx) => {
              const pt = toSvg(p.x, p.y);
              return (
                <circle
                  key={idx}
                  data-vector-edit-point={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r="4.5"
                  fill="#ffffff"
                  stroke="var(--primary)"
                  strokeWidth="1.5"
                  className="cursor-move"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture(e.pointerId);
                    vertexPointerIdRef.current = e.pointerId;
                    draggingVertexRef.current = idx;
                    beginTransaction('Move path vertex');
                    setDraggingVertexIdx(idx);
                  }}
                />
              );
            })}
          </svg>

          {/* Vector Edit Mode Done Pill */}
          <div className="absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-popover/95 p-1 text-xs shadow-xl">
            <span className="px-2 text-[11px] text-muted-foreground">Vector edit</span>
            <Button size="xs" variant="primary" onClick={() => setVectorEditLayerId(null)} className="h-6 px-2.5">
              Done
            </Button>
          </div>
        </>
      );
    }
  }

  // 2. Pen Tool Interactive Drawing
  if (activeTool === 'pen') {
    const firstPt = penPoints[0];
    const svgPts = penPoints.map((p) => ({
      x: p.x + comp.width / 2,
      y: p.y + comp.height / 2,
    }));
    const cursorSvg = penCursor
      ? { x: penCursor.x + comp.width / 2, y: penCursor.y + comp.height / 2 }
      : null;

    return (
      <svg
        ref={svgRef}
        aria-label="Pen drawing overlay"
        viewBox={`0 0 ${comp.width} ${comp.height}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ padding: 12, boxSizing: 'border-box' }}
        onPointerMove={(e) => {
          const { x, y } = toCompCoords(e.clientX, e.clientY);
          setPenCursor({ x, y });
        }}
        onClick={(e) => {
          const { x, y } = toCompCoords(e.clientX, e.clientY);
          if (firstPt && penPoints.length >= 3 && Math.hypot(x - firstPt.x, y - firstPt.y) < 35) {
            commitPenPath(true);
            return;
          }
          setPenPoints((prev) => [...prev, { x, y }]);
        }}
        onDoubleClick={() => commitPenPath(false)}
        className="pointer-events-auto absolute inset-0 z-25 h-full w-full cursor-crosshair select-none"
      >
        {svgPts.length >= 2 ? (
          <polyline
            points={svgPts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {svgPts.length >= 1 && cursorSvg ? (
          <line
            x1={svgPts[svgPts.length - 1].x}
            y1={svgPts[svgPts.length - 1].y}
            x2={cursorSvg.x}
            y2={cursorSvg.y}
            stroke="var(--primary)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
            strokeDasharray="3 4"
          />
        ) : null}
        {svgPts.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={idx === 0 && penPoints.length >= 3 ? 4.5 : 3}
            fill="#ffffff"
            stroke="var(--primary)"
            strokeWidth="1.25"
          />
        ))}
      </svg>
    );
  }

  // 3. Figma-Standard Shape Drag-to-Draw (Rectangle, Ellipse, Polygon, Line, Arrow, Frame)
  if (!SHAPE_DRAW_TOOLS.has(activeTool)) return null;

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
        ? 4
        : activeTool === 'arrow'
          ? 24
          : 200
      : Math.max(activeTool === 'line' ? 4 : 16, Math.round(box.height));
    const cx = isClick ? Math.round(box.left) : Math.round(box.left + box.width / 2);
    const cy = isClick ? Math.round(box.top) : Math.round(box.top + box.height / 2);

    const layerType: LayerType = activeTool === 'frame' ? 'group' : (activeTool as LayerType);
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
        created.transform.height = layerType === 'line' ? 4 : 24;
        created.transform.rotation = Math.round((Math.atan2(box.y2 - box.y1, box.x2 - box.x1) * 180) / Math.PI);
      }
      created.stroke.enabled = true;
      created.stroke.color = 'FFFFFF';
      created.stroke.width = 2;
    } else if (layerType !== 'group') {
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
            rx={preview.width / 2}
            ry={preview.height / 2}
            fill="rgba(217, 217, 217, 0.25)"
            stroke="var(--primary)"
            strokeWidth="1.5"
          />
        ) : activeTool === 'line' || activeTool === 'arrow' ? (
          <line
            x1={toSvgX(preview.x1)}
            y1={toSvgY(preview.y1)}
            x2={toSvgX(preview.x2)}
            y2={toSvgY(preview.y2)}
            stroke="#ffffff"
            strokeWidth="2"
          />
        ) : (
          <rect
            x={toSvgX(preview.left)}
            y={toSvgY(preview.top)}
            width={preview.width}
            height={preview.height}
            fill="rgba(217, 217, 217, 0.25)"
            stroke="var(--primary)"
            strokeWidth="1.5"
          />
        )
      ) : null}
    </svg>
  );
}
