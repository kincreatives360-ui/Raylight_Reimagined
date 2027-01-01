import assert from 'node:assert/strict';
import * as THREE from 'three';
import { configureCompCamera } from '@/engine/webgl/CameraController';
import { documentToWorld, viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { findCameraMoveAtTime } from '@/engine/webgl/camera-evaluation';
import { evaluateCameraProjection, projectCameraImagePlane, projectTransformBounds, projectWorldToViewport } from '@/engine/webgl/camera-projection';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { createCameraMoveBlock, createEffectNode, createEmptyComp, createLayer } from '@/model/factories';

function close(actual: number, expected: number, tolerance = 1e-5) {
  assert.ok(Math.abs(actual - expected) < tolerance, `Expected ${expected}, got ${actual}`);
}

export function verifyCameraProjection() {
  assert.deepEqual(documentToWorld(12, 34, 56).toArray(), [12, -34, 56]);
  assert.deepEqual(viewportToNdc(0, 0, 800, 600).toArray(), [-1, 1]);
  assert.deepEqual(viewportToNdc(800, 600, 800, 600).toArray(), [1, -1]);
  const camera = new THREE.PerspectiveCamera();
  configureCompCamera(camera, 1920, 1080, 39, { yawDeg: 27, pitchDeg: -14, panX: 20 }, undefined, { width: 800, height: 600 });
  const point = new THREE.Vector3(80, -40, 0);
  const screen = projectWorldToViewport(point, camera, 800, 600);
  assert.ok(screen);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(viewportToNdc(screen[0], screen[1], 800, 600), camera);
  close(ray.ray.distanceToPoint(point), 0);
  assert.equal(projectWorldToViewport(camera.position.clone().add(new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion)), camera, 800, 600), null);
  const ownPlane = projectCameraImagePlane(camera, camera, 1000, 800, 600);
  assert.ok(ownPlane);
  assert.equal(ownPlane.apexVisible, false, 'camera apex is behind its own near plane');
  const axisCamera = new THREE.PerspectiveCamera(60, 1, 1, 1000);
  axisCamera.position.set(0, 0, 0);
  axisCamera.lookAt(0, 0, -1);
  axisCamera.updateMatrixWorld(true);
  const inspectionCamera = new THREE.PerspectiveCamera(60, 4 / 3, 1, 1000);
  inspectionCamera.position.set(100, 0, 0);
  inspectionCamera.lookAt(0, 0, -100);
  inspectionCamera.updateMatrixWorld(true);
  const axisProjection = projectCameraImagePlane(axisCamera, inspectionCamera, 100, 800, 600);
  assert.ok(axisProjection?.apexVisible);
  assert.ok(Math.hypot(
    axisProjection.center[0] - axisProjection.apex[0],
    axisProjection.center[1] - axisProjection.apex[1],
  ) > 1, 'projected camera axis runs from the apex to the frame center');
  const endpoint = new THREE.PerspectiveCamera(90, 1, 1, 100);
  endpoint.updateMatrixWorld(true);
  const clippingView = new THREE.PerspectiveCamera(90, 1, 1, 100);
  clippingView.position.set(0, 0, -5);
  clippingView.rotation.y = Math.PI / 3;
  clippingView.updateMatrixWorld(true);
  const clipped = projectCameraImagePlane(endpoint, clippingView, 10, 800, 600);
  assert.ok(clipped && clipped.outline.length >= 3, 'partially clipped image plane remains visible');
  assert.ok(clipped.cornerVisible.some((visible) => !visible), 'clipped corners are not editable');
  const projection = evaluateCameraProjection(1920, 1080, 39);
  assert.deepEqual(projection, evaluateCameraProjection(1920, 1080, 39), 'pure projection is deterministic');

  const comp = createEmptyComp();
  const shot = comp.shots[0];
  const move = createCameraMoveBlock(0, 1);
  move.end.orbitX = 45;
  move.end.anchorY = 100;
  shot.camera.moves = [move];
  const start = resolveCameraFrame(comp, 0);
  const end = resolveCameraFrame(comp, 1);
  assert.equal(findCameraMoveAtTime(shot.camera.moves, 0.5)?.id, move.id);
  assert.equal(findCameraMoveAtTime(shot.camera.moves, 1.5)?.id, move.id, 'the final camera move holds after its end');
  close(start.camera.yawDeg, 0);
  close(end.camera.yawDeg, 45);
  close(end.camera.targetY, -100);
  const absolute = {
    yawDeg: 28, pitchDeg: 14, absoluteAngles: true,
    relativeToYawDeg: start.camera.yawDeg, relativeToPitchDeg: start.camera.pitchDeg,
  };
  assert.deepEqual(
    evaluateCameraProjection(1920, 1080, 39, absolute, start.camera),
    evaluateCameraProjection(1920, 1080, 39, absolute, { ...start.camera }),
    'preset orientation is world-relative at the time it is selected',
  );
  assert.notDeepEqual(
    evaluateCameraProjection(1920, 1080, 39, absolute, start.camera),
    evaluateCameraProjection(1920, 1080, 39, absolute, { ...start.camera, yawDeg: 60, pitchDeg: 40 }),
    'camera move start/end rotation continues to animate on top of a preset',
  );
  const pinned = { yawDeg: 0, pitchDeg: 0, pinnedCamera: start.camera };
  assert.deepEqual(
    evaluateCameraProjection(1920, 1080, 39, pinned, start.camera),
    evaluateCameraProjection(1920, 1080, 39, pinned, end.camera),
    'pin freezes the evaluated camera while the timeline moves',
  );
  const ui = useEditorUIStore.getState();
  ui.returnToAuthoredCamera();
  ui.setActiveTool('orbit');
  ui.toggleOrbitPin(start.camera);
  assert.deepEqual(useEditorUIStore.getState().pinnedCamera, start.camera);
  ui.toggleOrbitPin(end.camera);
  assert.equal(useEditorUIStore.getState().pinnedCamera, null);
  ui.toggleOrbitPin(start.camera);
  ui.returnToAuthoredCamera();
  assert.equal(useEditorUIStore.getState().pinnedCamera, null);
  const effects = createLayer('effects');
  effects.adjustmentEffects = [createEffectNode('Stop motion')];
  shot.layers.unshift(effects);
  close(resolveCameraFrame(comp, 0.19).evalTimeSec, 0.1);

  const group = createLayer('group');
  group.transform.x = 100;
  group.transform.y = 50;
  const child = createLayer('rectangle');
  child.transform.x = 20;
  group.children = [child];
  const resolved = resolveProjectedLayer([group], child.id, 0);
  assert.ok(resolved);
  const origin = documentToWorld(child.transform.x, child.transform.y, child.transform.z).applyMatrix4(resolved.parentWorld);
  close(origin.x, 120);
  close(origin.y, -50);
  const parent = new THREE.Matrix4().makeRotationZ(Math.PI / 2).scale(new THREE.Vector3(2, 2, 2));
  const delta = worldDeltaToParent(new THREE.Vector3(0, 20, 0), parent);
  close(delta.x, 10);
  close(delta.y, 0);
  const plane = layerDragPlane(child.transform, parent);
  close(plane.distanceToPoint(documentToWorld(child.transform.x, child.transform.y, child.transform.z).applyMatrix4(parent)), 0);
  assert.ok(projectTransformBounds(resolved.layer.transform, camera, 800, 600, resolved.parentWorld));
}
