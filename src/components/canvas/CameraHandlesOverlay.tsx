import { useRef, type PointerEvent } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { cn } from '@/lib/cn';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CameraEndpoint, CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface CameraHandlesOverlayProps {
  comp: CompNode;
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
export function CameraHandlesOverlay({ comp }: CameraHandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const cameraFrameScope = useEditorUIStore((s) => s.cameraFrameScope);
  const setCameraFrameScope = useEditorUIStore((s) => s.setCameraFrameScope);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const seek = usePlaybackStore((s) => s.seek);

  const dragRef = useRef<{
    end: 'start' | 'end';
    kind: 'move' | 'zoom' | 'roll';
    startX: number;
    startY: number;
    init: CameraEndpoint;
  } | null>(null);

  if (!selectedCameraMoveId) return null;

  const shot = resolveTargetShot(comp, activeShotId, selectedShotId, currentTime);
  const move = shot?.camera.moves?.find((m) => m.id === selectedCameraMoveId);
  if (!shot || !move) return null;

  const computeFramePoints = (ep: CameraEndpoint) => {
    // 98% of 1000x562 viewport at Zoom = 1x (exact 16:9 fit with crisp 10px margin for corner handles)
    const scale = 1 / Math.max(0.2, ep.zoom);
    const w = 980 * scale;
    const h = 551 * scale;
    const cx = 500 + (ep.anchorX / Math.max(1, comp.width)) * 1000;
    const cy = 281 + (ep.anchorY / Math.max(1, comp.height)) * 562;

    // Apply Orbit foreshortening + Roll rotation in 2D screen space
    const yawCos = Math.cos((ep.orbitX * Math.PI) / 180);
    const pitchCos = Math.cos((ep.orbitY * Math.PI) / 180);
    const rollRad = (ep.roll * Math.PI) / 180;
    const hw = (w / 2) * Math.max(0.25, Math.abs(yawCos));
    const hh = (h / 2) * Math.max(0.25, Math.abs(pitchCos));

    const rot = (dx: number, dy: number): [number, number] => [
      cx + dx * Math.cos(rollRad) - dy * Math.sin(rollRad),
      cy + dx * Math.sin(rollRad) + dy * Math.cos(rollRad),
    ];

    const corners: [number, number][] = [
      rot(-hw, -hh),
      rot(hw, -hh),
      rot(hw, hh),
      rot(-hw, hh),
    ];
    const isOrbited = Math.abs(ep.orbitX) > 1 || Math.abs(ep.orbitY) > 1;
    const apex: [number, number] = [cx - ep.orbitX * 3.5, cy - ep.orbitY * 3.5];

    return { cx, cy, corners, isOrbited, apex };
  };

  const startFrame = computeFramePoints(move.start);
  const endFrame = computeFramePoints(move.end);

  const onFrameDown =
    (end: 'start' | 'end', kind: 'move' | 'zoom' | 'roll') => (e: PointerEvent<SVGElement>) => {
      e.stopPropagation();
      setCameraFrameScope(end);
      svgRef.current?.setPointerCapture(e.pointerId);
      dragRef.current = {
        end,
        kind,
        startX: e.clientX,
        startY: e.clientY,
        init: { ...(end === 'start' ? move.start : move.end) },
      };
      beginTransaction(`Adjust camera ${end}`);
    };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
    if (!drag || !svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxSvg = ((e.clientX - drag.startX) / rect.width) * 1000;
    const dySvg = ((e.clientY - drag.startY) / rect.height) * 562;

    mutate(`Adjust camera ${drag.end}`, (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id)
        ?.camera.moves?.find((m) => m.id === move.id);
      if (!target) return;
      const ep = drag.end === 'start' ? target.start : target.end;
      if (drag.kind === 'zoom') {
        ep.zoom = Math.round(Math.min(8, Math.max(0.2, drag.init.zoom - dySvg / 180)) * 100) / 100;
      } else if (drag.kind === 'roll') {
        ep.roll = Math.round((drag.init.roll + dxSvg * 0.25) * 10) / 10;
      } else if (activeTool === 'orbit') {
        ep.orbitX = Math.round((drag.init.orbitX + dxSvg * 0.25) * 10) / 10;
        ep.orbitY = Math.round(Math.max(-80, Math.min(80, drag.init.orbitY + dySvg * 0.25)) * 10) / 10;
      } else if (activeTool === 'tilt') {
        ep.pan = Math.round((drag.init.pan + dxSvg * 0.2) * 10) / 10;
        ep.tilt = Math.round((drag.init.tilt + dySvg * 0.2) * 10) / 10;
      } else {
        ep.anchorX = Math.round(drag.init.anchorX + (dxSvg / 1000) * comp.width);
        ep.anchorY = Math.round(drag.init.anchorY + (dySvg / 562) * comp.height);
      }
    });
  };

  const onUp = (cancelled = false) => (e: PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  const renderFrame = (
    end: 'start' | 'end',
    f: ReturnType<typeof computeFramePoints>,
    dashed: boolean,
  ) => {
    if (cameraFrameScope !== 'both' && cameraFrameScope !== end) return null;
    const ptsStr = f.corners.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const badgeLabel = end === 'start' ? 'From (Start)' : 'To (End)';
    const [lx, ly] = f.corners[0];

    return (
      <g key={end}>
        {f.isOrbited
          ? f.corners.map(([cx, cy], idx) => (
              <line
                key={`ray-${idx}`}
                x1={f.apex[0]}
                y1={f.apex[1]}
                x2={cx}
                y2={cy}
                stroke="var(--color-camera-zoom)"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
            ))
          : null}

        <polygon
          data-camera-frame={end === 'start' ? 'Start' : 'End'}
          points={ptsStr}
          fill="var(--color-camera-zoom)"
          fillOpacity="0.08"
          stroke="var(--color-camera-zoom)"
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
        <g transform={`translate(${Math.min(900, Math.max(8, lx + 8))}, ${Math.min(535, Math.max(8, ly + 8))})`}>
          <rect
            width={end === 'start' ? 76 : 60}
            height="18"
            rx="4"
            fill="var(--color-camera-zoom)"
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

        <circle cx={f.cx} cy={f.cy} r="2.5" fill="var(--color-camera-zoom)" />

        {f.corners.map(([cx, cy], idx) => (
          <rect
            key={idx}
            data-camera-corner="true"
            x={cx - 4}
            y={cy - 4}
            width="8"
            height="8"
            rx="1.5"
            fill="#ffffff"
            stroke="var(--color-camera-zoom)"
            strokeWidth="1.5"
            className="pointer-events-auto cursor-nwse-resize"
            onPointerDown={onFrameDown(end, activeTool === 'tilt' ? 'roll' : 'zoom')}
          />
        ))}
      </g>
    );
  };

  const showBoth = cameraFrameScope === 'both';
  const linkVisible =
    showBoth &&
    (Math.abs(startFrame.cx - endFrame.cx) > 1 ||
      Math.abs(startFrame.cy - endFrame.cy) > 1 ||
      Math.abs(move.start.zoom - move.end.zoom) > 0.02);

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
                  ? 'bg-[var(--color-camera-zoom)] text-black'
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
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={onMove}
        onPointerUp={onUp(false)}
        onPointerCancel={onUp(true)}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none"
      >
        {linkVisible ? (
          <g data-camera-link="true">
            <line
              x1={startFrame.cx}
              y1={startFrame.cy}
              x2={endFrame.cx}
              y2={endFrame.cy}
              stroke="var(--color-camera-zoom)"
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
                stroke="var(--color-camera-zoom)"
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
