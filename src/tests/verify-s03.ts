import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ALL_BACKGROUND_SHADERS, BACKGROUND_SHADER_MAP } from '@/engine/shaders/backgrounds';
import {
  configureCompCamera,
  lensMmToVerticalFov,
  previewResolutionToScale,
} from '@/engine/webgl/CameraController';
import { computeGizmoDragDelta, raycastOntoTiltedPlane } from '@/engine/webgl/GizmoController';
import { applyLayerTransform, getLayerPlaneNormal, projectPointOntoPlane } from '@/engine/webgl/TransformEngine';
import { createLayer } from '@/model/factories';

export function runStageS03Verification() {
  // 1. Camera Lens F 39mm FOV & Preview Resolution Scale (F-022)
  const fov39 = lensMmToVerticalFov(39);
  assert.ok(fov39 > 34 && fov39 < 35, `Expected ~34.2 deg for 39mm lens, got ${fov39}`);
  assert.equal(previewResolutionToScale('full'), 1.0);
  assert.equal(previewResolutionToScale('half'), 0.5);
  assert.equal(previewResolutionToScale('quarter'), 0.25);

  const cam = new THREE.PerspectiveCamera();
  configureCompCamera(cam, 1920, 1080, 39);
  assert.ok(cam.position.z > 1000, 'camera positioned back along +Z');

  // 2. TransformEngine Flat vs 3D Stacking & Plane Projection (F-023)
  const layer = createLayer('rectangle');
  layer.transform.tiltX = -38;
  layer.transform.tiltY = 20;
  layer.transform.stacking = 'flat';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial());
  applyLayerTransform(mesh, layer, 3);
  assert.equal(mesh.material.depthTest, false, 'flat stacking disables depthTest');
  assert.equal(mesh.renderOrder, 3);

  layer.transform.stacking = '3d';
  applyLayerTransform(mesh, layer, 3);
  assert.equal(mesh.material.depthTest, true, '3d stacking enables depthTest');

  const normal = getLayerPlaneNormal(-38, 20);
  const projected = projectPointOntoPlane(new THREE.Vector3(10, 20, 100), new THREE.Vector3(0, 0, 0), normal);
  assert.ok(Math.abs(projected.dot(normal)) < 1e-5, 'projected point lies on tilted plane');

  // 3. GizmoController Tilted-Plane Raycast & Tool Deltas (F-024)
  const hit = raycastOntoTiltedPlane(new THREE.Vector2(0, 0), cam, new THREE.Vector3(0, 0, 0), -38, 20);
  assert.ok(hit !== null, 'center ray intersects tilted plane');
  const tiltDelta = computeGizmoDragDelta('tilt', layer.transform, 100, -50, null);
  assert.ok(typeof tiltDelta.tiltX === 'number' && typeof tiltDelta.tiltY === 'number');

  // 4. All 18 Procedural Background Shaders Registered & Valid GLSL (F-025..F-028)
  assert.equal(ALL_BACKGROUND_SHADERS.length, 18, 'all 18 observed Raylight shaders present');
  for (const s of ALL_BACKGROUND_SHADERS) {
    assert.ok(BACKGROUND_SHADER_MAP[s.id], `shader ${s.id} in map`);
    assert.ok(s.fragmentShader.includes('void main()'), `shader ${s.id} has GLSL main`);
    assert.ok(s.params.some((p) => p.key === 'speed'), `shader ${s.id} has Speed param`);
  }

  return 'ALL STAGE S03 ASSERTIONS PASSED';
}
