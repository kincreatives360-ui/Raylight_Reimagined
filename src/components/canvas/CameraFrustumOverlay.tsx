import { useEffect, useRef, type PointerEvent } from 'react';
import * as THREE from 'three';
import {
  cameraRigParameterDelta, configureCompCamera, evaluateCameraAtTime, projectCameraImagePlane,
  type EvaluatedCamera, type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { findCameraMoveAtTime } from '@/engine/webgl/camera-evaluation';
import { viewportToNdc } from '@/engine/webgl/camera-coordinates';
import type { CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

interface ProjectedFrustum {
  center: [number, number];
  corners: [number, number][];
  outline: [number, number][];
  cornerVisible: boolean[];
  apex: [number, number];
  apexVisible: boolean;
  target: [number, number] | null;
  targetVisible: boolean;
}

function writeFrustum(
  group: SVGGElement | null, camera: THREE.PerspectiveCamera, target: THREE.Vector3,
  view: THREE.PerspectiveCamera, width: number, height: number,
): ProjectedFrustum | null {
  if (!group) return null;
  const focusDistance = Math.max(camera.near + 1, camera.position.distanceTo(target));
  const projected = projectCameraImagePlane(camera, view, focusDistance, width, height, target);
  group.style.display = projected ? '' : 'none';
  if (!projected) return null;
  group.querySelector('polygon')?.setAttribute('points', projected.outline.map((p) => p.join(',')).join(' '));
  const axis = group.querySelector<SVGLineElement>('[data-frustum-axis]');
  if (axis && projected.target) {
    const visible = projected.apexVisible && projected.targetVisible;
    axis.setAttribute('visibility', visible ? 'visible' : 'hidden');
    axis.setAttribute('x1', String(projected.apex[0]));
    axis.setAttribute('y1', String(projected.apex[1]));
    axis.setAttribute('x2', String(projected.target[0]));
    axis.setAttribute('y2', String(projected.target[1]));
  }
  group.querySelectorAll<SVGLineElement>('[data-frustum-corner]').forEach((line, i) => {
    const visible = projected.apexVisible && projected.cornerVisible[i];
    line.setAttribute('visibility', visible ? 'visible' : 'hidden');
    const [x, y] = projected.corners[i];
    line.setAttribute('x1', String(projected.apex[0]));
    line.setAttribute('y1', String(projected.apex[1]));
    line.setAttribute('x2', String(x));
    line.setAttribute('y2', String(y));
  });
  const origin = group.querySelector<SVGGElement>('[data-frustum-origin]');
  if (origin) {
    origin.setAttribute('transform', `translate(${projected.apex[0]} ${projected.apex[1]})`);
    origin.setAttribute('visibility', projected.apexVisible ? 'visible' : 'hidden');
  }
  const targetHandle = group.querySelector<SVGCircleElement>('[data-frustum-target]');
  if (targetHandle && projected.target) {
    targetHandle.setAttribute('cx', String(projected.target[0]));
    targetHandle.setAttribute('cy', String(projected.target[1]));
    targetHandle.setAttribute('visibility', projected.targetVisible ? 'visible' : 'hidden');
  }
  for (const handle of group.querySelectorAll<SVGCircleElement>('[data-camera-rig-handle]')) {
    const isOrigin = handle.getAttribute('data-camera-rig-handle') === 'origin';
    const point = isOrigin ? projected.apex : projected.target;
    handle.setAttribute('cx', String(point?.[0] ?? 0));
    handle.setAttribute('cy', String(point?.[1] ?? 0));
    handle.setAttribute('visibility', (isOrigin ? projected.apexVisible : projected.targetVisible) ? 'visible' : 'hidden');
  }
  return projected;
}

interface CameraRigProjection {
  compId: string;
  shotId: string;
  view: THREE.PerspectiveCamera;
  origin: THREE.Vector3;
  target: THREE.Vector3;
  evaluated: EvaluatedCamera;
}

interface CameraRigDrag {
  pointerId: number;
  handle: 'origin' | 'target';
  compId: string;
  shotId: string;
  view: THREE.PerspectiveCamera;
  plane: THREE.Plane;
  startHit: THREE.Vector3;
  evaluated: EvaluatedCamera;
  initialPosition: { x: number; y: number; z: number };
  initialTarget: { x: number; y: number; z: number };
}

function intersectPointer(
  event: PointerEvent<SVGSVGElement>, svg: SVGSVGElement,
  view: THREE.PerspectiveCamera, plane: THREE.Plane,
): THREE.Vector3 | null {
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = viewportToNdc(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, view);
  return ray.ray.intersectPlane(plane, new THREE.Vector3());
}

export function CameraFrustumOverlay({ comp, orbit, width, height, fullBleed }: {
  comp: CompNode; orbit: OrbitOffset; width: number; height: number; fullBleed: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const rigRef = useRef<CameraRigProjection | null>(null);
  const dragRef = useRef<CameraRigDrag | null>(null);
  const moveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const moveShotId = useEditorUIStore((s) => s.selectedCameraMoveShotId);
  const setCameraHandleDragging = useEditorUIStore((s) => s.setCameraHandleDragging);

  useEffect(() => {
    const update = (time: number) => {
      const svg = ref.current;
      if (!svg || width <= 0 || height <= 0) return;
      const frame = resolveCameraFrame(comp, time);
      const view = new THREE.PerspectiveCamera();
      const authored = new THREE.PerspectiveCamera();
      const viewport = fullBleed ? { width, height, paddingPx: 12 } : undefined;
      configureCompCamera(view, comp.width, comp.height, comp.lensMm, orbit, frame.camera, viewport);
      const target = configureCompCamera(authored, comp.width, comp.height, comp.lensMm, undefined, frame.camera);
      const current = writeFrustum(
        svg.querySelector<SVGGElement>('[data-frustum="current"]'), authored, target, view, width, height,
      );
      if (frame.shot && current) {
        rigRef.current = {
          compId: comp.id, shotId: frame.shot.id, view,
          origin: authored.position.clone(), target: target.clone(), evaluated: frame.camera,
        };
      } else {
        rigRef.current = null;
      }

      const shot = comp.shots.find((item) => item.id === moveShotId) ?? frame.shot;
      const move = shot?.camera.moves?.find((item) => item.id === moveId)
        ?? findCameraMoveAtTime(shot?.camera.moves, frame.localTimeSec);
      const writeEndpoint = (end: 'start' | 'end') => {
        const group = svg.querySelector<SVGGElement>(`[data-frustum="${end}"]`);
        if (!shot || !move) {
          if (group) group.style.display = 'none';
          return;
        }
        const at = end === 'start' ? move.startTime : move.startTime + move.duration;
        const evaluated = evaluateCameraAtTime({ ...shot.camera, moves: [move] }, at);
        const endpoint = new THREE.PerspectiveCamera();
        const endpointTarget = configureCompCamera(endpoint, comp.width, comp.height, comp.lensMm, undefined, evaluated);
        writeFrustum(group, endpoint, endpointTarget, view, width, height);
      };
      writeEndpoint('start');
      writeEndpoint('end');
    };
    update(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(update);
  }, [comp, orbit, width, height, fullBleed, moveId, moveShotId]);

  const cancelDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const svg = ref.current;
    if (svg?.hasPointerCapture(drag.pointerId)) svg.releasePointerCapture(drag.pointerId);
    useDocumentStore.getState().abortTransaction();
    setCameraHandleDragging(false);
  };

  useEffect(() => {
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
  }, []);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || dragRef.current || useEditorUIStore.getState().cameraViewMode !== 'free-inspection') return;
    const targetElement = (event.target as Element).closest<SVGCircleElement>('[data-camera-rig-handle]');
    const rig = rigRef.current;
    const svg = ref.current;
    const handle = targetElement?.getAttribute('data-camera-rig-handle');
    if (!targetElement || (handle !== 'origin' && handle !== 'target') || !rig || !svg) return;
    const shot = useDocumentStore.getState().document.canvas.comps
      .find((item) => item.id === rig.compId)?.shots.find((item) => item.id === rig.shotId);
    if (!shot) return;
    const node = handle === 'origin' ? rig.origin : rig.target;
    const normal = rig.view.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, node);
    const startHit = intersectPointer(event, svg, rig.view, plane);
    if (!startHit) return;
    event.preventDefault();
    event.stopPropagation();
    useDocumentStore.getState().beginTransaction(`Move camera ${handle}`);
    svg.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId, handle, compId: rig.compId, shotId: rig.shotId,
      view: rig.view, plane, startHit,
      initialPosition: { ...shot.camera.position }, initialTarget: { ...shot.camera.target },
      evaluated: rig.evaluated,
    };
    setCameraHandleDragging(true);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const svg = ref.current;
    if (!drag || !svg || drag.pointerId !== event.pointerId) return;
    const hit = intersectPointer(event, svg, drag.view, drag.plane);
    if (!hit) return;
    const delta = hit.sub(drag.startHit);
    const parameterDelta = cameraRigParameterDelta(delta, drag.evaluated, drag.handle);
    if (!parameterDelta) return;
    useDocumentStore.getState().mutate(`Move camera ${drag.handle}`, (draft) => {
      const targetShot = draft.canvas.comps.find((item) => item.id === drag.compId)
        ?.shots.find((item) => item.id === drag.shotId);
      if (!targetShot) return;
      targetShot.camera.position.x = Number((drag.initialPosition.x + parameterDelta.position[0]).toFixed(2));
      targetShot.camera.position.y = Number((drag.initialPosition.y + parameterDelta.position[1]).toFixed(2));
      targetShot.camera.position.z = Number((drag.initialPosition.z + parameterDelta.position[2]).toFixed(2));
      targetShot.camera.target.x = Number((drag.initialTarget.x + parameterDelta.target[0]).toFixed(2));
      targetShot.camera.target.y = Number((drag.initialTarget.y + parameterDelta.target[1]).toFixed(2));
      targetShot.camera.target.z = Number((drag.initialTarget.z + parameterDelta.target[2]).toFixed(2));
    });
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const svg = ref.current;
    if (svg?.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    if (cancelled) useDocumentStore.getState().abortTransaction();
    else useDocumentStore.getState().commitTransaction();
    setCameraHandleDragging(false);
  };

  const lineSet = (key: string, handles = false) => <g key={key}>
    <line data-frustum-axis strokeDasharray="2 4" strokeLinecap="round" />
    {[0, 1, 2, 3].map((i) => <line data-frustum-corner key={i} />)}
    <polygon fill="none" strokeWidth="1.5" />
    <g data-frustum-origin>
      <circle r="5.5" fill="none" stroke="#00E676" strokeWidth="1" />
      <circle r="2.7" fill="#00E676" stroke="none" />
    </g>
    <circle data-frustum-target r="3" fill="#00E676" stroke="none" />
    {handles ? <g data-rig-hit-targets>
      <circle data-camera-rig-handle="origin" aria-label="Camera origin" r="8" fill="transparent" className="pointer-events-auto cursor-move" />
      <circle data-camera-rig-handle="target" aria-label="Camera target" r="8" fill="transparent" className="pointer-events-auto cursor-move" />
    </g> : null}
  </g>;

  return (
    <svg ref={ref} aria-label="Camera frustum and two-node rig"
      className="pointer-events-none absolute inset-0 z-15 h-full w-full select-none"
      viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`} preserveAspectRatio="none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => onPointerUp(event)}
      onPointerCancel={(event) => onPointerUp(event, true)}
      onLostPointerCapture={(event) => onPointerUp(event, true)}>
      <g data-frustum="current" stroke="#00E676" strokeWidth="1.2" strokeOpacity="0.95" fill="none">
        {lineSet('current-lines', true)}
      </g>
      <g data-frustum="start" stroke="#00E676" strokeWidth="1" strokeOpacity="0.34" fill="none" strokeDasharray="5 4">
        {lineSet('start-lines')}
      </g>
      <g data-frustum="end" stroke="#00E676" strokeWidth="1.2" strokeOpacity="0.62" fill="none">
        {lineSet('end-lines')}
      </g>
    </svg>
  );
}
