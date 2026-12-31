import { useRef, type PointerEvent } from 'react';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface LightHandlesOverlayProps {
  comp: CompNode;
}

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Interactive `<svg aria-label="Light handles">` 3D Light Gizmo Overlay matching Raylight 1-to-1:
 * - Visible whenever `Room` or a `Light` is selected
 * - Active light: `opacity=1`, `r=7` orange-red sun-ray handle (`cursor-grab`) + dashed `4 3` line
 *   to `r=4` draggable hollow `Aim at` target (`Spot`, `cursor-move`) or `r=2` target dot
 * - Inactive lights: dimmed `opacity=0.55`
 */
export function LightHandlesOverlay({ comp }: LightHandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const currentTime = usePlaybackStore((s) => s.currentTime);

  const dragRef = useRef<{
    lightId: string;
    target: 'position' | 'aimAt';
    startClientX: number;
    startClientY: number;
    initX: number;
    initY: number;
  } | null>(null);

  if (!selectedRoom && !selectedLightId) return null;

  const shot = resolveTargetShot(comp, activeShotId, selectedShotId, currentTime);
  if (!shot || shot.lights.length === 0) return null;

  // Map Raylight normalized light coordinates (~ -10..10) to 0..1000 SVG viewport space
  const toSvgX = (lx: number) => 500 + lx * 36;
  const toSvgY = (ly: number) => 281 + ly * 36;

  const onDown =
    (lightId: string, target: 'position' | 'aimAt', initX: number, initY: number) =>
    (e: PointerEvent<SVGGElement | SVGCircleElement>) => {
      e.stopPropagation();
      selectLight(lightId);
      svgRef.current?.setPointerCapture(e.pointerId);
      dragRef.current = {
        lightId,
        target,
        startClientX: e.clientX,
        startClientY: e.clientY,
        initX,
        initY,
      };
      beginTransaction(`Move light ${target}`);
    };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
    if (!drag || !svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxSvg = ((e.clientX - drag.startClientX) / rect.width) * 1000;
    const dySvg = ((e.clientY - drag.startClientY) / rect.height) * 562;
    const nextX = Math.round((drag.initX + dxSvg / 36) * 100) / 100;
    const nextY = Math.round((drag.initY + dySvg / 36) * 100) / 100;

    mutate(`Move light ${drag.target}`, (draft) => {
      const targetLight = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id)
        ?.lights.find((l) => l.id === drag.lightId);
      if (!targetLight) return;
      if (drag.target === 'position') {
        targetLight.position.x = nextX;
        targetLight.position.y = nextY;
      } else {
        targetLight.aimAt.x = nextX;
        targetLight.aimAt.y = nextY;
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

  return (
    <svg
      ref={svgRef}
      aria-label="Light handles"
      viewBox="0 0 1000 562"
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={onMove}
      onPointerUp={onUp(false)}
      onPointerCancel={onUp(true)}
      className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none"
    >
      {shot.lights.map((light) => {
        if (!light.visible) return null;
        const isActive = light.id === selectedLightId;
        const px = Math.min(960, Math.max(40, toSvgX(light.position.x)));
        const py = Math.min(522, Math.max(40, toSvgY(light.position.y)));
        const ax = Math.min(960, Math.max(40, toSvgX(light.aimAt.x)));
        const ay = Math.min(522, Math.max(40, toSvgY(light.aimAt.y)));

        return (
          <g key={light.id} opacity={isActive ? 1 : 0.55}>
            {/* Dashed direction / aim beam */}
            <line
              x1={px}
              y1={py}
              x2={ax}
              y2={ay}
              stroke="var(--color-light-key)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />

            {/* Target dot (non-Spot) or draggable hollow Aim-at circle (Spot) */}
            {light.type === 'Spot' ? (
              <circle
                cx={ax}
                cy={ay}
                r="6"
                fill="var(--background)"
                stroke="var(--color-light-key)"
                strokeWidth="2"
                className="pointer-events-auto cursor-move"
                onPointerDown={onDown(light.id, 'aimAt', light.aimAt.x, light.aimAt.y)}
              />
            ) : (
              <circle cx={ax} cy={ay} r="3" fill="var(--color-light-key)" opacity="0.7" />
            )}

            {/* Main Light Position Handle */}
            <g
              className="pointer-events-auto cursor-grab active:cursor-grabbing"
              onPointerDown={onDown(light.id, 'position', light.position.x, light.position.y)}
            >
              {isActive
                ? RAY_ANGLES.map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return (
                      <line
                        key={deg}
                        x1={px + Math.cos(rad) * 11}
                        y1={py + Math.sin(rad) * 11}
                        x2={px + Math.cos(rad) * 16}
                        y2={py + Math.sin(rad) * 16}
                        stroke="var(--color-light-key)"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                      />
                    );
                  })
                : null}
              <circle
                cx={px}
                cy={py}
                r={isActive ? 8 : 6}
                fill="var(--color-light-key)"
                stroke="var(--background)"
                strokeWidth="2"
              />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
