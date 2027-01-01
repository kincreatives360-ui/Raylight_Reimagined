import { useEffect, useRef, type PointerEvent, type WheelEvent } from 'react';
import * as THREE from 'three';
import { configureCompCamera, evaluateCameraAtTime, lensMmToVerticalFov, projectCameraImagePlane, computeCompMatteRect, type OrbitOffset } from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { cn } from '@/lib/cn';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CameraEndpoint, CameraMoveBlock, CompNode, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import {
  selectedFrameAnchorDelta, selectedFrameOrbitDelta, selectedFrameRollFromDrag,
  selectedFrameTiltDelta, selectedFrameZoomFromDrag, selectedFrameZoomFromWheel,
  type ScreenPoint,
} from '@/engine/webgl/camera-frame-gestures';

export interface CameraHandlesOverlayProps {
  comp: CompNode;
  orbit: OrbitOffset;
  viewportWidth: number;
  viewportHeight: number;
  fullBleedMatte: boolean;
}

interface ProjectedFrame {
  center: [number, number];
  corners: [number, number][];
  outline: [number, number][];
  cornerVisible: boolean[];
  apex: [number, number];
  apexVisible: boolean;
}

function projectFrames(
  comp: CompNode, shot: ShotNode, move: CameraMoveBlock, orbit: OrbitOffset,
  width: number, height: number, fullBleed: boolean, time: number,
) {
  if (width <= 0 || height <= 0) return { start: null, end: null };
  const view = new THREE.PerspectiveCamera();
  configureCompCamera(view, comp.width, comp.height, comp.lensMm, orbit, resolveCameraFrame(comp, time).camera,
    fullBleed ? { width, height, paddingPx: 12 } : undefined);
  const distance = comp.height / 2 / Math.tan(THREE.MathUtils.degToRad(lensMmToVerticalFov(comp.lensMm) / 2));
  const frameAt = (t: number) => {
    const endpoint = new THREE.PerspectiveCamera();
    const evaluated = evaluateCameraAtTime({ ...shot.camera, moves: [move] }, t);
    configureCompCamera(endpoint, comp.width, comp.height, comp.lensMm, undefined, evaluated);
    const projected = projectCameraImagePlane(endpoint, view, distance, width, height);
    if (!projected) return null;
    const svgPoint = ([x, y]: [number, number]): [number, number] => [x / width * 1000, y / height * 562];
    return { center: svgPoint(projected.center), corners: projected.corners.map(svgPoint),
      outline: projected.outline.map(svgPoint), cornerVisible: projected.cornerVisible,
      apex: svgPoint(projected.apex), apexVisible: projected.apexVisible };
  };
  return { start: frameAt(move.startTime), end: frameAt(move.startTime + move.duration) };
}

const AIM_INSTRUCTIONS = [
  'Drag a frame to move that end',
  'Drag a corner or scroll to zoom it',
  'Drag just outside a corner to roll',
  'Orbit tool (⇧F): drag a frame to orbit it',
  'Tilt tool (Y): drag a frame to pan and tilt it',
  'Double-click a frame to look through it',
  'Tab switches views',
] as const;

/**
 * 1-to-1 Raylight Camera From/To (`Start` / `End`) Framing Overlay:
 * - At `Zoom = 1x`, `Anchor = (0, 0)`, each frame fits 98% of the Comp viewport (`980×551` in `1000×562`)
 * - Labels `From (Start)` and `To (End)` cleanly on the frames + top `Start | End | Both` pill
 * - Renders center-to-center `<g data-camera-link="true">`, corner-to-corner zoom links, and
 *   3D frustum projection lines when orbited.
 */
export function CameraHandlesOverlay({ comp, orbit, viewportWidth, viewportHeight, fullBleedMatte }: CameraHandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const moveShotId = useEditorUIStore((s) => s.selectedCameraMoveShotId);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const cameraFrameScope = useEditorUIStore((s) => s.cameraFrameScope);
  const setCameraFrameScope = useEditorUIStore((s) => s.setCameraFrameScope);
  const setCameraHandleDragging = useEditorUIStore((s) => s.setCameraHandleDragging);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const shot = usePlaybackStore((s) => comp.shots.find((item) => item.id === moveShotId) ?? resolveTargetShot(comp, activeShotId, selectedShotId, s.currentTime));
  const seek = usePlaybackStore((s) => s.seek);

  const dragRef = useRef<{
    pointerId: number;
    end: 'start' | 'end';
    kind: 'move' | 'zoom' | 'roll';
    startX: number;
    startY: number;
    startPoint: ScreenPoint;
    center: ScreenPoint;
    init: CameraEndpoint;
  } | null>(null);
  const wheelTransactionRef = useRef(false);
  const wheelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishWheelTransaction = (commit: boolean) => {
    if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current);
    wheelTimeoutRef.current = null;
    if (!wheelTransactionRef.current) return;
    wheelTransactionRef.current = false;
    if (commit) commitTransaction();
    else abortTransaction();
  };

  useEffect(() => {
    const cancelDrag = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      abortTransaction();
      setCameraHandleDragging(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || (!dragRef.current && !wheelTransactionRef.current)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      cancelDrag();
      finishWheelTransaction(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      cancelDrag();
      finishWheelTransaction(false);
    };
  }, [abortTransaction, selectedCameraMoveId, comp.id, setCameraHandleDragging]);

  const move = shot?.camera.moves?.find((m) => m.id === selectedCameraMoveId);

  useEffect(() => {
    if (!shot || !move) return;
    const update = (time: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const projected = projectFrames(comp, shot, move, orbit, viewportWidth, viewportHeight, fullBleedMatte, time);
      for (const end of ['start', 'end'] as const) {
        const group = svg.querySelector<SVGGElement>(`[data-frame-end="${end}"]`);
        const frame = projected[end];
        if (!group) continue;
        group.style.display = frame ? '' : 'none';
        if (!frame) continue;
        group.querySelector('polygon')?.setAttribute('points', frame.outline.map((p) => p.join(',')).join(' '));
        group.querySelector('[data-frame-center]')?.setAttribute('cx', String(frame.center[0]));
        group.querySelector('[data-frame-center]')?.setAttribute('cy', String(frame.center[1]));
        const [lx, ly] = frame.corners[0];
        group.querySelector('[data-frame-label]')?.setAttribute('transform',
          `translate(${Math.min(900, Math.max(8, lx + 8))}, ${Math.min(535, Math.max(8, ly + 8))})`);
        frame.corners.forEach(([x, y], i) => {
          const corner = group.querySelector(`[data-frame-corner="${i}"]`);
          corner?.setAttribute('x', String(x - 4));
          corner?.setAttribute('y', String(y - 4));
          corner?.setAttribute('visibility', frame.cornerVisible[i] ? 'visible' : 'hidden');
          const ray = group.querySelector(`[data-frame-ray="${i}"]`);
          ray?.setAttribute('visibility', frame.apexVisible && frame.cornerVisible[i] ? 'visible' : 'hidden');
          ray?.setAttribute('x1', String(frame.apex[0]));
          ray?.setAttribute('y1', String(frame.apex[1]));
          ray?.setAttribute('x2', String(x));
          ray?.setAttribute('y2', String(y));
        });
      }
      const link = svg.querySelector<SVGGElement>('[data-camera-link]');
      if (link) {
        const separated = projected.start && projected.end && projected.start.corners.some(([x, y], i) =>
          Math.hypot(x - projected.end!.corners[i][0], y - projected.end!.corners[i][1]) > 1,
        );
        link.style.display = separated ? '' : 'none';
      }
      if (link && projected.start && projected.end) {
        const pairs = [[projected.start.center, projected.end.center],
          ...projected.start.corners.map((p, i) => [p, projected.end!.corners[i]])];
        link.querySelectorAll('line').forEach((line, i) => {
          if (!pairs[i]) return;
          const [a, b] = pairs[i];
          for (const [key, value] of Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] })) line.setAttribute(key, String(value));
        });
      }
    };
    update(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(update);
  }, [comp, shot, move, orbit, viewportWidth, viewportHeight, fullBleedMatte]);

  if (!selectedCameraMoveId || !shot || !move) return null;

  const frames = projectFrames(comp, shot, move, orbit, viewportWidth, viewportHeight, fullBleedMatte,
    usePlaybackStore.getState().getPreviewTime());
  const emptyFrame: ProjectedFrame = { center: [0, 0], corners: [[0, 0], [0, 0], [0, 0], [0, 0]], outline: [], cornerVisible: [], apex: [0, 0], apexVisible: false };
  const startFrame = frames.start ?? emptyFrame;
  const endFrame = frames.end ?? emptyFrame;

  const overlayPoint = (clientX: number, clientY: number, rect: DOMRect): ScreenPoint => ({
    x: (clientX - rect.left) / Math.max(1, rect.width) * 1000,
    y: (clientY - rect.top) / Math.max(1, rect.height) * 562,
  });

  const onFrameDown =
    (end: 'start' | 'end', kind: 'move' | 'zoom' | 'roll') => (e: PointerEvent<SVGElement>) => {
      if (e.button !== 0 || dragRef.current) return;
      finishWheelTransaction(true);
      e.stopPropagation();
      setCameraFrameScope(end);
      const svg = svgRef.current;
      const rect = svg?.getBoundingClientRect();
      if (!svg || !rect || rect.width <= 0 || rect.height <= 0) return;
      const frame = end === 'start' ? frames.start : frames.end;
      if (!frame) return;
      const startPoint = overlayPoint(e.clientX, e.clientY, rect);
      svg.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        end,
        kind,
        startX: e.clientX,
        startY: e.clientY,
        startPoint,
        center: { x: frame.center[0], y: frame.center[1] },
        init: { ...(end === 'start' ? move.start : move.end) },
      };
      beginTransaction(`Adjust camera ${end}`);
      setCameraHandleDragging(true);
    };

  const onFrameWheel = (end: 'start' | 'end') => (e: WheelEvent<SVGGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!wheelTransactionRef.current) {
      beginTransaction(`Adjust camera ${end} zoom`);
      wheelTransactionRef.current = true;
    }
    if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current);
    const viewportHeight = svgRef.current?.getBoundingClientRect().height ?? 1;
    mutate(`Adjust camera ${end} zoom`, (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id)
        ?.camera.moves?.find((m) => m.id === move.id);
      if (!target) return;
      const endpoint = end === 'start' ? target.start : target.end;
      endpoint.zoom = selectedFrameZoomFromWheel(endpoint.zoom, e.deltaY, e.deltaMode, viewportHeight);
    });
    wheelTimeoutRef.current = setTimeout(() => finishWheelTransaction(true), 180);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
    if (!drag || !svg || drag.pointerId !== e.pointerId) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const matte = fullBleedMatte ? computeCompMatteRect(rect.width, rect.height, comp.width, comp.height) : rect;
    const currentPoint = overlayPoint(e.clientX, e.clientY, rect);
    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;

    mutate(`Adjust camera ${drag.end}`, (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id)
        ?.camera.moves?.find((m) => m.id === move.id);
      if (!target) return;
      const ep = drag.end === 'start' ? target.start : target.end;
      if (drag.kind === 'zoom') {
        ep.zoom = selectedFrameZoomFromDrag(drag.init.zoom, drag.center, drag.startPoint, currentPoint);
      } else if (drag.kind === 'roll') {
        ep.roll = selectedFrameRollFromDrag(drag.init.roll, drag.center, drag.startPoint, currentPoint);
      } else if (activeTool === 'orbit') {
        const delta = selectedFrameOrbitDelta(dxPx, dyPx);
        ep.orbitX = Math.round((drag.init.orbitX + delta.orbitX) * 10) / 10;
        ep.orbitY = Math.round(Math.max(-80, Math.min(80, drag.init.orbitY + delta.orbitY)) * 10) / 10;
      } else if (activeTool === 'tilt') {
        const delta = selectedFrameTiltDelta(dxPx, dyPx);
        ep.pan = Math.round((drag.init.pan + delta.pan) * 10) / 10;
        ep.tilt = Math.round((drag.init.tilt + delta.tilt) * 10) / 10;
      } else {
        const delta = selectedFrameAnchorDelta(dxPx, dyPx, comp.width, comp.height, matte.width, matte.height);
        ep.anchorX = Math.round(drag.init.anchorX + delta.anchorX);
        ep.anchorY = Math.round(drag.init.anchorY + delta.anchorY);
      }
    });
  };

  const onUp = (cancelled = false) => (e: PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    if (cancelled) abortTransaction();
    else commitTransaction();
    setCameraHandleDragging(false);
  };

  const renderFrame = (
    end: 'start' | 'end',
    f: ProjectedFrame,
    dashed: boolean,
  ) => {
    if (cameraFrameScope !== 'both' && cameraFrameScope !== end) return null;
    const ptsStr = f.outline.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const badgeLabel = end === 'start' ? 'From (Start)' : 'To (End)';
    const [lx, ly] = f.corners[0];

    return (
      <g key={end} data-frame-end={end} onWheel={onFrameWheel(end)} style={{ display: frames[end] ? undefined : 'none' }}>
        {f.corners.map(([cx, cy], idx) => (
              <line
                key={`ray-${idx}`} data-frame-ray={idx}
                visibility={f.apexVisible && f.cornerVisible[idx] ? 'visible' : 'hidden'}
                x1={f.apex[0]}
                y1={f.apex[1]}
                x2={cx}
                y2={cy}
                stroke="#00E676"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
            ))}

        <polygon
          data-camera-frame={end === 'start' ? 'Start' : 'End'}
          points={ptsStr}
          fill="#00E676"
          fillOpacity="0.08"
          stroke="#00E676"
          strokeWidth="1.5"
          strokeDasharray={dashed ? '6 4' : undefined}
          className="pointer-events-auto cursor-move"
          onPointerDown={onFrameDown(end, 'move')}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setCameraFrameScope(end);
            seek(shot.startTime + (end === 'start' ? move.startTime : move.startTime + move.duration));
          }}
        />

        {/* Clear From (Start) / To (End) Label Pill */}
        <g data-frame-label="true" transform={`translate(${Math.min(900, Math.max(8, lx + 8))}, ${Math.min(535, Math.max(8, ly + 8))})`}>
          <rect
            width={end === 'start' ? 76 : 60}
            height="18"
            rx="4"
            fill="#00E676"
            fillOpacity="0.92"
          />
          <text
            x={end === 'start' ? 38 : 30}
            y="12.5"
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill="#09090b"
          >
            {badgeLabel}
          </text>
        </g>

        <circle data-frame-center="true" cx={f.center[0]} cy={f.center[1]} r="2.5" fill="#00E676" />

        {f.corners.map(([cx, cy], idx) => (
          <rect
            key={idx}
            data-frame-corner={idx}
            data-camera-corner="true"
            visibility={f.cornerVisible[idx] ? 'visible' : 'hidden'}
            x={cx - 4}
            y={cy - 4}
            width="8"
            height="8"
            rx="1.5"
            fill="#ffffff"
            stroke="#00E676"
            strokeWidth="1.5"
            className="pointer-events-auto cursor-nwse-resize"
            onPointerDown={onFrameDown(end, 'zoom')}
          />
        ))}
        {f.corners.map(([cx, cy], idx) => {
          const dx = cx - f.center[0];
          const dy = cy - f.center[1];
          const length = Math.max(1, Math.hypot(dx, dy));
          return (
            <circle
              key={`roll-${idx}`}
              data-camera-roll-handle={idx}
              aria-label={`Roll ${end} camera frame`}
              cx={cx + dx / length * 15}
              cy={cy + dy / length * 15}
              r="7"
              fill="transparent"
              className="pointer-events-auto cursor-grab"
              onPointerDown={onFrameDown(end, 'roll')}
            />
          );
        })}
      </g>
    );
  };

  const showBoth = cameraFrameScope === 'both';
  const linkVisible = Boolean(frames.start && frames.end && startFrame.corners.some(([x, y], i) =>
    Math.hypot(x - endFrame.corners[i][0], y - endFrame.corners[i][1]) > 1,
  ));

  return (
    <>
      {/* Top Canvas Pill: Start | End | Both + How to aim the camera */}
      <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-border bg-popover/95 p-1 text-xs shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-0.5">
          {(['start', 'end', 'both'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => {
                setCameraFrameScope(sc);
                if (sc === 'start') seek(shot.startTime + move.startTime);
                else if (sc === 'end') seek(shot.startTime + move.startTime + move.duration);
              }}
              className={cn(
                'h-6 cursor-pointer rounded-md px-2.5 capitalize text-[11px] font-medium transition-colors',
                cameraFrameScope === sc
                  ? 'bg-[#00E676] text-black'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {sc}
            </button>
          ))}
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="How to aim the camera"
              title="How to aim the camera"
              className="flex size-6 cursor-pointer items-center justify-center rounded-md text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              ⓘ
            </button>
          </PopoverTrigger>
          <PopoverContent align="center" className="w-64 space-y-1.5 p-3 text-[11px]">
            <div className="font-semibold text-foreground">How to aim the camera</div>
            <ul className="space-y-1 text-muted-foreground">
              {AIM_INSTRUCTIONS.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      </div>

      {/* Interactive SVG Camera Framing Rectangles */}
      <svg
        ref={svgRef}
        aria-label="Camera frames"
        viewBox="0 0 1000 562"
        preserveAspectRatio="none"
        onPointerMove={onMove}
        onPointerUp={onUp(false)}
        onPointerCancel={onUp(true)}
        onLostPointerCapture={onUp(true)}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none"
      >
        {showBoth ? (
          <g data-camera-link="true" style={{ display: linkVisible ? undefined : 'none' }}>
            <line
              x1={startFrame.center[0]}
              y1={startFrame.center[1]}
              x2={endFrame.center[0]}
              y2={endFrame.center[1]}
              stroke="#00E676"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            {startFrame.corners.map(([sx, sy], i) => (
              <line
                key={`clink-${i}`}
                x1={sx}
                y1={sy}
                x2={endFrame.corners[i][0]}
                y2={endFrame.corners[i][1]}
                stroke="#00E676"
                strokeWidth="1"
                strokeOpacity="0.35"
                strokeDasharray="3 3"
              />
            ))}
          </g>
        ) : null}

        {renderFrame('start', startFrame, true)}
        {renderFrame('end', endFrame, false)}
      </svg>
    </>
  );
}
