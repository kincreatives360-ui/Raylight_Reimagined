import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { createMultiStrokeMeshes } from '@/engine/paint/stroke-path';
import { configureCompCamera } from '@/engine/webgl/CameraController';
import { documentToWorld, viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { findCameraMoveAtTime } from '@/engine/webgl/camera-evaluation';
import { cameraRigParameterDelta, evaluateCameraProjection, projectCameraImagePlane, projectTransformBounds, projectWorldToViewport } from '@/engine/webgl/camera-projection';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import {
  computeCornerRadiusFromLocalPoint,
  computeLineEndpointDrag,
  projectLayerOverlayQuad,
} from '@/engine/webgl/shape-overlay-projection';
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
  const framingCamera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 5000);
  framingCamera.position.set(0, 0, 1000);
  framingCamera.lookAt(0, 0, 0);
  framingCamera.updateMatrixWorld(true);
  const editorCamera = new THREE.PerspectiveCamera(55, 4 / 3, 1, 5000);
  editorCamera.position.set(900, 300, 1000);
  editorCamera.lookAt(0, 0, 0);
  editorCamera.updateMatrixWorld(true);
  const rigProjection = projectCameraImagePlane(
    framingCamera, editorCamera, framingCamera.position.distanceTo(new THREE.Vector3(0, 0, 0)),
    800, 600, new THREE.Vector3(0, 0, 0),
  );
  assert.ok(rigProjection?.targetVisible && rigProjection.apexVisible);
  close(rigProjection.center[0], rigProjection.target?.[0] ?? -100);
  close(rigProjection.center[1], rigProjection.target?.[1] ?? -100);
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
  assert.deepEqual(projection.target, [0, 0, 0], 'projection exposes its evaluated point of interest');
  assert.deepEqual(projection, evaluateCameraProjection(1920, 1080, 39), 'pure projection is deterministic');
  const rigState = {
    offsetX: 35, offsetY: -22, offsetZ: 80, targetX: 12, targetY: -8, targetZ: 15,
    yawDeg: 37, pitchDeg: -12, panDeg: 0, tiltDeg: 0, rollDeg: 0, dollyScale: 1.4, zoomScale: 1,
  };
  const rigBefore = evaluateCameraProjection(1920, 1080, 39, undefined, rigState);
  const requestedDelta = new THREE.Vector3(24, -18, 31);
  for (const handle of ['origin', 'target'] as const) {
    const parameterDelta = cameraRigParameterDelta(requestedDelta, rigState, handle);
    assert.ok(parameterDelta);
    const adjusted = {
      ...rigState,
      offsetX: rigState.offsetX + parameterDelta.position[0],
      offsetY: rigState.offsetY + parameterDelta.position[1],
      offsetZ: rigState.offsetZ + parameterDelta.position[2],
      targetX: rigState.targetX + parameterDelta.target[0],
      targetY: rigState.targetY + parameterDelta.target[1],
      targetZ: rigState.targetZ + parameterDelta.target[2],
    };
    const rigAfter = evaluateCameraProjection(1920, 1080, 39, undefined, adjusted);
    const positionDelta = new THREE.Vector3(...rigAfter.position).sub(new THREE.Vector3(...rigBefore.position));
    const targetDelta = new THREE.Vector3(...rigAfter.target).sub(new THREE.Vector3(...rigBefore.target));
    close(positionDelta.x, handle === 'origin' ? requestedDelta.x : 0);
    close(positionDelta.y, handle === 'origin' ? requestedDelta.y : 0);
    close(positionDelta.z, handle === 'origin' ? requestedDelta.z : 0);
    close(targetDelta.x, handle === 'target' ? requestedDelta.x : 0);
    close(targetDelta.y, handle === 'target' ? requestedDelta.y : 0);
    close(targetDelta.z, handle === 'target' ? requestedDelta.z : 0);
  }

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

  // 3D Perspective Shape Overlay Quad, Line Endpoint Drag, Corner Radius Drag & 3D Shape Strokes
  const flatCam = new THREE.PerspectiveCamera();
  configureCompCamera(flatCam, 1920, 1080, 39, { yawDeg: 0, pitchDeg: 0 }, undefined, { width: 1280, height: 720 });
  const tiltedRect = createLayer('rectangle', 'Tilted Rect');
  tiltedRect.transform.width = 800;
  tiltedRect.transform.height = 400;
  tiltedRect.transform.tiltX = 40;
  tiltedRect.transform.depth = 40;
  const tiltedQuad = projectLayerOverlayQuad(tiltedRect.transform, flatCam, 1280, 720, undefined, 25);
  assert.ok(tiltedQuad, '3D-tilted rectangle projects to a valid perspective quad');
  const topWidth = Math.hypot(
    tiltedQuad.corners[1].x - tiltedQuad.corners[0].x,
    tiltedQuad.corners[1].y - tiltedQuad.corners[0].y,
  );
  const bottomWidth = Math.hypot(
    tiltedQuad.corners[2].x - tiltedQuad.corners[3].x,
    tiltedQuad.corners[2].y - tiltedQuad.corners[3].y,
  );
  assert.ok(
    topWidth > bottomWidth + 10,
    `Positive Tilt X produces true 3D perspective foreshortening (top ${topWidth.toFixed(1)} > bottom ${bottomWidth.toFixed(1)}), not 2D skew`,
  );
  assert.equal(tiltedQuad.isTiltedOrRotated, true);
  assert.ok(
    tiltedQuad.radiusDots[0].x > tiltedQuad.corners[0].x && tiltedQuad.radiusDots[0].y > tiltedQuad.corners[0].y,
    '3D-projected corner-radius dot sits inside TL corner',
  );

  // Line endpoint drag keeps opposite endpoint anchored & snaps horizontally within 2 deg
  const lineLayer = createLayer('line', 'Guide Line');
  lineLayer.transform.width = 200;
  lineLayer.transform.x = 0;
  lineLayer.transform.y = 0;
  lineLayer.transform.rotation = 0;
  const draggedEnd = computeLineEndpointDrag(lineLayer.transform, 'end', { x: 200, y: 1 }, false);
  assert.equal(draggedEnd.snappedHorizontal, true, 'Near-horizontal line endpoint drag snaps horizontally');
  assert.equal(draggedEnd.rotation, 0);
  close(draggedEnd.width, 300, 0.5);
  close(draggedEnd.x, 50, 0.5);

  // Corner radius calculation on local plane
  const rPct = computeCornerRadiusFromLocalPoint(200, 100, 100, 'tl', -75, 25);
  assert.equal(rPct, 50, '25px inward from TL corner on 200x100 rect maps to 50% corner radius');

  // Rounded Polygon geometry & 3D-extruded shape-matched contour strokes
  const hexPoly = createLayer('polygon', 'Rounded Hex');
  hexPoly.polygonSides = 6;
  hexPoly.cornerRadius = 25;
  hexPoly.transform.depth = 40;
  hexPoly.stroke.enabled = true;
  hexPoly.stroke.width = 3;
  const polyGeom = buildShapeGeometry('polygon', 200, 200, 25, 40, 6);
  assert.ok(polyGeom.attributes.position.count > 24, 'Rounded 3D extruded hexagon generates beveled curve geometry');
  polyGeom.dispose();
  const polyStrokes = createMultiStrokeMeshes(hexPoly, null);
  assert.equal(polyStrokes.length, 1, 'Polygon stroke renders as shape-matched 3D ribbon mesh');
  assert.ok(polyStrokes[0].position.z > 20, 'Extruded 3D polygon stroke sits in front of depth/2 front face');
  polyStrokes[0].geometry.dispose();
  (polyStrokes[0].material as THREE.Material).dispose();

  assert.equal(lineLayer.fill.enabled, false, 'New Line has fill disabled by default');
  assert.equal(lineLayer.stroke.enabled, true, 'New Line has stroke enabled by default');
  const lineStrokes = createMultiStrokeMeshes(lineLayer, null);
  assert.equal(lineStrokes.length, 1, 'Line renders stroke contour mesh');
  lineStrokes[0].geometry.dispose();
  (lineStrokes[0].material as THREE.Material).dispose();
}
