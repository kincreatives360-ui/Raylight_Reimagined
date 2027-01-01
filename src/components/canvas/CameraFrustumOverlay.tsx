import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  configureCompCamera, evaluateCameraAtTime, lensMmToVerticalFov, projectCameraImagePlane, type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { findCameraMoveAtTime } from '@/engine/webgl/camera-evaluation';
import type { CompNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

function writeFrustum(
  group: SVGGElement | null, camera: THREE.PerspectiveCamera, view: THREE.PerspectiveCamera,
  distance: number, width: number, height: number,
) {
  if (!group) return;
  const projected = projectCameraImagePlane(camera, view, distance, width, height);
  group.style.display = projected ? '' : 'none';
  if (!projected) return;
  group.querySelector('polygon')?.setAttribute('points', projected.outline.map((p) => p.join(',')).join(' '));
  const axis = group.querySelector<SVGLineElement>('[data-frustum-axis]');
  if (axis) {
    axis.setAttribute('visibility', projected.apexVisible ? 'visible' : 'hidden');
    axis.setAttribute('x1', String(projected.apex[0]));
    axis.setAttribute('y1', String(projected.apex[1]));
    axis.setAttribute('x2', String(projected.center[0]));
    axis.setAttribute('y2', String(projected.center[1]));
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
  const marker = group.querySelector<SVGCircleElement>('[data-frustum-apex]');
  if (marker) {
    marker.setAttribute('cx', String(projected.apex[0]));
    marker.setAttribute('cy', String(projected.apex[1]));
    marker.setAttribute('visibility', projected.apexVisible ? 'visible' : 'hidden');
  }
}

export function CameraFrustumOverlay({ comp, orbit, width, height, fullBleed }: {
  comp: CompNode; orbit: OrbitOffset; width: number; height: number; fullBleed: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const moveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const moveShotId = useEditorUIStore((s) => s.selectedCameraMoveShotId);

  useEffect(() => {
    const update = (time: number) => {
      const svg = ref.current;
      if (!svg || width <= 0 || height <= 0) return;
      const frame = resolveCameraFrame(comp, time);
      const view = new THREE.PerspectiveCamera();
      const authored = new THREE.PerspectiveCamera();
      const viewport = fullBleed ? { width, height, paddingPx: 12 } : undefined;
      configureCompCamera(view, comp.width, comp.height, comp.lensMm, orbit, frame.camera, viewport);
      configureCompCamera(authored, comp.width, comp.height, comp.lensMm, undefined, frame.camera);
      const distance = comp.height / 2 / Math.tan(THREE.MathUtils.degToRad(lensMmToVerticalFov(comp.lensMm) / 2));
      writeFrustum(svg.querySelector<SVGGElement>('[data-frustum="current"]'), authored, view, distance, width, height);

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
        configureCompCamera(endpoint, comp.width, comp.height, comp.lensMm, undefined, evaluated);
        writeFrustum(group, endpoint, view, distance, width, height);
      };
      writeEndpoint('start');
      writeEndpoint('end');
    };
    update(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(update);
  }, [comp, orbit, width, height, fullBleed, moveId, moveShotId]);

  const lineSet = (key: string) => <g key={key}>
    <line data-frustum-axis strokeDasharray="1 4" strokeLinecap="round" />
    {[0, 1, 2, 3].map((i) => <line data-frustum-corner key={i} />)}
    <polygon fillOpacity="0.035" />
    <circle data-frustum-apex r="4" fill="var(--canvas, #171717)" />
  </g>;
  return (
    <svg ref={ref} aria-label="Camera view and start/end framing pointers"
      className="pointer-events-none absolute inset-0 z-15 h-full w-full"
      viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`} preserveAspectRatio="none">
      <g data-frustum="current" stroke="var(--color-camera-zoom)" strokeWidth="1.1" strokeOpacity="0.62" fill="none">
        {lineSet('current-lines')}
      </g>
      <g data-frustum="start" stroke="#67e8a5" strokeWidth="1" strokeOpacity="0.38" fill="none" strokeDasharray="5 3">
        {lineSet('start-lines')}
      </g>
      <g data-frustum="end" stroke="#67e8a5" strokeWidth="1.15" strokeOpacity="0.72" fill="none">
        {lineSet('end-lines')}
      </g>
    </svg>
  );
}
