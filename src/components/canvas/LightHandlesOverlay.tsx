import { useEffect, useRef, type PointerEvent } from 'react';
import * as THREE from 'three';
import { evaluateLightAtTime } from '@/engine/lighting/LightActor';
import {
  configureCompCamera,
  projectWorldToViewport,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CompNode, LightActor } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface LightHandlesOverlayProps {
  comp: CompNode;
  orbit: OrbitOffset;
  viewportWidth: number;
  viewportHeight: number;
  fullBleedMatte: boolean;
}

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const LIGHT_WORLD_SCALE = 120;

function lightCoordToWorld(pt: { x: number; y: number; z: number }): THREE.Vector3 {
  return new THREE.Vector3(pt.x * LIGHT_WORLD_SCALE, -pt.y * LIGHT_WORLD_SCALE, pt.z * LIGHT_WORLD_SCALE);
}

function buildViewCamera(
  comp: CompNode,
  orbit: OrbitOffset,
  width: number,
  height: number,
  fullBleed: boolean,
  timeSec: number,
): THREE.PerspectiveCamera {
  const view = new THREE.PerspectiveCamera();
  const frame = resolveCameraFrame(comp, timeSec);
  const viewport = fullBleed ? { width, height, paddingPx: 12 } : undefined;
  configureCompCamera(view, comp.width, comp.height, comp.lensMm, orbit, frame.camera, viewport);
  return view;
}

function intersectPointerOnPlane(
  clientX: number,
  clientY: number,
  svg: SVGSVGElement,
  view: THREE.PerspectiveCamera,
  plane: THREE.Plane,
): THREE.Vector3 | null {
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = viewportToNdc(clientX - rect.left, clientY - rect.top, rect.width, rect.height);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, view);
  return ray.ray.intersectPlane(plane, new THREE.Vector3());
}

/**
 * Interactive `<svg aria-label="Light handles">` 3D Light Gizmo Overlay:
 * - Projects light `position` and `aimAt` through the active or Free Orbit 3D camera
 * - Visible whenever `Room` or a `Light` is selected
 * - Active light: `opacity=1`, `r=7` sun-ray handle (`cursor-grab`) + dashed `4 3` beam
 *   to draggable `r=4` `Aim at` circle (`Spot` / `Area` / `Sun`) or `r=2` target dot (`Point`)
 * - Inactive lights: dimmed `opacity=0.55`, `r=5` position dot
 * - Subscribes imperatively to `subscribePreviewTime` for zero React re-renders at 60fps
 */
export function LightHandlesOverlay({
  comp,
  orbit,
  viewportWidth,
  viewportHeight,
  fullBleedMatte,
}: LightHandlesOverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const viewCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const setCameraHandleDragging = useEditorUIStore((s) => s.setCameraHandleDragging);
  const handlesInteractive = activeTool !== 'orbit' && activeTool !== 'hand';

  const shot = resolveTargetShot(comp, activeShotId, selectedShotId, usePlaybackStore.getState().getPreviewTime());

  const dragRef = useRef<{
    pointerId: number;
    lightId: string;
    target: 'position' | 'aimAt';
    view: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    startHit: THREE.Vector3;
    init: { x: number; y: number; z: number };
  } | null>(null);

  const projectLight = (
    light: LightActor,
    localTimeSec: number,
    view: THREE.PerspectiveCamera,
    width: number,
    height: number,
  ) => {
    const evaluated = evaluateLightAtTime(light, localTimeSec);
    const posPt = projectWorldToViewport(lightCoordToWorld(evaluated.position), view, width, height);
    const aimPt = projectWorldToViewport(lightCoordToWorld(evaluated.aimAt), view, width, height);
    return { posPt, aimPt, evaluated };
  };

  useEffect(() => {
    if (!selectedRoom && !selectedLightId) return;
    if (!shot || shot.lights.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) return;

    const updateDom = (t: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const resolved = resolveTargetShot(comp, activeShotId, selectedShotId, t);
      if (!resolved || resolved.id !== shot.id) {
        svg.style.display = 'none';
        return;
      }
      svg.style.display = '';
      const view = buildViewCamera(comp, orbit, viewportWidth, viewportHeight, fullBleedMatte, t);
      viewCameraRef.current = view;
      const localTimeSec = Math.max(0, t - shot.startTime);

      for (const light of shot.lights) {
        if (!light.visible) continue;
        const group = svg.querySelector<SVGGElement>(`[data-light-group="${light.id}"]`);
        if (!group) continue;
        const { posPt, aimPt } = projectLight(light, localTimeSec, view, viewportWidth, viewportHeight);
        group.style.display = posPt || aimPt ? '' : 'none';
        if (!posPt && !aimPt) continue;

        const [px, py] = posPt ?? [0, 0];
        const [ax, ay] = aimPt ?? [0, 0];

        const beam = group.querySelector<SVGLineElement>('[data-light-beam]');
        if (beam) {
          beam.style.display = posPt && aimPt ? '' : 'none';
          if (posPt && aimPt) {
            beam.setAttribute('x1', String(px));
            beam.setAttribute('y1', String(py));
            beam.setAttribute('x2', String(ax));
            beam.setAttribute('y2', String(ay));
          }
        }
        const aimCircle = group.querySelector<SVGCircleElement>('[data-light-aim]');
        if (aimCircle) {
          aimCircle.style.display = aimPt ? '' : 'none';
          if (aimPt) {
            aimCircle.setAttribute('cx', String(ax));
            aimCircle.setAttribute('cy', String(ay));
          }
        }
        const posGroup = group.querySelector<SVGGElement>('[data-light-pos-group]');
        if (posGroup) {
          posGroup.style.display = posPt ? '' : 'none';
        }
        if (posPt) {
          const posCircle = group.querySelector<SVGCircleElement>('[data-light-circle]');
          if (posCircle) {
            posCircle.setAttribute('cx', String(px));
            posCircle.setAttribute('cy', String(py));
          }
          group.querySelectorAll<SVGLineElement>('[data-light-ray]').forEach((ray, idx) => {
            const rad = (RAY_ANGLES[idx] * Math.PI) / 180;
            ray.setAttribute('x1', String(px + Math.cos(rad) * 10));
            ray.setAttribute('y1', String(py + Math.sin(rad) * 10));
            ray.setAttribute('x2', String(px + Math.cos(rad) * 16));
            ray.setAttribute('y2', String(py + Math.sin(rad) * 16));
          });
        }
      }
    };

    updateDom(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(updateDom);
  }, [comp, shot, activeShotId, selectedShotId, orbit, viewportWidth, viewportHeight, fullBleedMatte, selectedRoom, selectedLightId]);

  useEffect(() => {
    const cancelDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      if (svgRef.current?.hasPointerCapture(drag.pointerId)) {
        svgRef.current.releasePointerCapture(drag.pointerId);
      }
      setCameraHandleDragging(false);
      abortTransaction();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !dragRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      cancelDrag();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      cancelDrag();
    };
  }, [abortTransaction, setCameraHandleDragging]);

  if (!selectedRoom && !selectedLightId) return null;
  if (!shot || shot.lights.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) return null;

  const onDown =
    (light: LightActor, target: 'position' | 'aimAt') =>
    (e: PointerEvent<SVGGElement | SVGCircleElement>) => {
      if (
        e.button !== 0 ||
        dragRef.current ||
        !handlesInteractive ||
        (e.altKey && !e.ctrlKey && !e.metaKey)
      ) {
        return;
      }
      const svg = svgRef.current;
      if (!svg) return;
      const previewTime = usePlaybackStore.getState().getPreviewTime();
      const view =
        viewCameraRef.current ??
        buildViewCamera(comp, orbit, viewportWidth, viewportHeight, fullBleedMatte, previewTime);
      const localTimeSec = Math.max(0, previewTime - shot.startTime);
      const evaluated = evaluateLightAtTime(light, localTimeSec);
      const anchorWorld = lightCoordToWorld(target === 'position' ? evaluated.position : evaluated.aimAt);
      const normal = view.getWorldDirection(new THREE.Vector3());
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, anchorWorld);
      const startHit = intersectPointerOnPlane(e.clientX, e.clientY, svg, view, plane);
      if (!startHit) return;

      e.stopPropagation();
      e.preventDefault();
      selectLight(light.id);
      setCameraHandleDragging(true);
      svg.setPointerCapture(e.pointerId);
      const initPt = target === 'position' ? light.position : light.aimAt;
      dragRef.current = {
        pointerId: e.pointerId,
        lightId: light.id,
        target,
        view,
        plane,
        startHit,
        init: { ...initPt },
      };
      beginTransaction(`Move light ${target}`);
    };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = svgRef.current;
    if (!drag || !svg || drag.pointerId !== e.pointerId) return;
    const hit = intersectPointerOnPlane(e.clientX, e.clientY, svg, drag.view, drag.plane);
    if (!hit) return;
    const delta = hit.sub(drag.startHit);
    const nextX = Math.round((drag.init.x + delta.x / LIGHT_WORLD_SCALE) * 100) / 100;
    const nextY = Math.round((drag.init.y - delta.y / LIGHT_WORLD_SCALE) * 100) / 100;
    const nextZ = Math.round((drag.init.z + delta.z / LIGHT_WORLD_SCALE) * 100) / 100;

    mutate(`Move light ${drag.target}`, (draft) => {
      const targetLight = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id)
        ?.lights.find((l) => l.id === drag.lightId);
      if (!targetLight) return;
      if (drag.target === 'position') {
        targetLight.position.x = nextX;
        targetLight.position.y = nextY;
        targetLight.position.z = nextZ;
      } else {
        targetLight.aimAt.x = nextX;
        targetLight.aimAt.y = nextY;
        targetLight.aimAt.z = nextZ;
      }
    });
  };

  const onUp = (cancelled = false) => (e: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setCameraHandleDragging(false);
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  const initialTime = usePlaybackStore.getState().getPreviewTime();
  const initialView = buildViewCamera(
    comp,
    orbit,
    viewportWidth,
    viewportHeight,
    fullBleedMatte,
    initialTime,
  );
  const initialLocalTime = Math.max(0, initialTime - shot.startTime);

  return (
    <svg
      ref={svgRef}
      aria-label="Light handles"
      viewBox={`0 0 ${Math.max(1, viewportWidth)} ${Math.max(1, viewportHeight)}`}
      preserveAspectRatio="none"
      onPointerMove={onMove}
      onPointerUp={onUp(false)}
      onPointerCancel={onUp(true)}
      onLostPointerCapture={onUp(true)}
      className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none"
    >
      {shot.lights.map((light) => {
        if (!light.visible) return null;
        const { posPt, aimPt } = projectLight(
          light,
          initialLocalTime,
          initialView,
          viewportWidth,
          viewportHeight,
        );
        const isActive = light.id === selectedLightId;
        const [px, py] = posPt ?? [0, 0];
        const [ax, ay] = aimPt ?? [0, 0];
        const supportsAim = light.type === 'Spot' || light.type === 'Area' || light.type === 'Sun';

        return (
          <g
            key={light.id}
            data-light-group={light.id}
            opacity={isActive ? 1 : 0.55}
            style={{ display: posPt && aimPt ? '' : 'none' }}
          >
            {/* Dashed direction / aim beam */}
            <line
              data-light-beam=""
              x1={px}
              y1={py}
              x2={ax}
              y2={ay}
              stroke="var(--color-light-key)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              opacity="0.9"
            />

            {/* Target dot (Point) or draggable hollow Aim-at circle (Spot, Area, Sun) */}
            {isActive ? (
              supportsAim ? (
                <circle
                  data-light-aim=""
                  cx={ax}
                  cy={ay}
                  r="4"
                  fill="var(--background)"
                  stroke="var(--color-light-key)"
                  strokeWidth="1.5"
                  className={handlesInteractive ? 'pointer-events-auto cursor-move' : 'pointer-events-none'}
                  onPointerDown={onDown(light, 'aimAt')}
                />
              ) : (
                <circle
                  data-light-aim=""
                  cx={ax}
                  cy={ay}
                  r="2"
                  fill="var(--color-light-key)"
                  opacity="0.7"
                />
              )
            ) : null}

            {/* Main Light Position Handle */}
            <g
              data-light-pos-group=""
              className={handlesInteractive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'}
              onPointerDown={onDown(light, 'position')}
            >
              {isActive
                ? RAY_ANGLES.map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return (
                      <line
                        key={deg}
                        data-light-ray=""
                        x1={px + Math.cos(rad) * 10}
                        y1={py + Math.sin(rad) * 10}
                        x2={px + Math.cos(rad) * 16}
                        y2={py + Math.sin(rad) * 16}
                        stroke="var(--color-light-key)"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    );
                  })
                : null}
              <circle
                data-light-circle=""
                cx={px}
                cy={py}
                r={isActive ? 7 : 5}
                fill="var(--color-light-key)"
                stroke="var(--background)"
                strokeWidth="1.5"
              />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
