import * as THREE from 'three';
import { notifyMediaReady } from '@/engine/media/VideoTexturePool';
import type { LightActor } from '@/model/project-document';

let rectAreaInitStarted = false;
function ensureRectAreaInit(): void {
  if (rectAreaInitStarted) return;
  rectAreaInitStarted = true;
  import('three/examples/jsm/lights/RectAreaLightUniformsLib.js')
    .then(({ RectAreaLightUniformsLib }) => {
      RectAreaLightUniformsLib.init();
      notifyMediaReady();
    })
    .catch(() => {
      // Safe no-op in headless/SSR verification environments
    });
}

/**
 * Converts Kelvin color temperature (1000K..15000K, e.g. 6500K) to linear RGB multiplier.
 */
export function kelvinToColor(kelvin: number): THREE.Color {
  const temp = Math.min(15000, Math.max(1000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return new THREE.Color(
    Math.min(255, Math.max(0, r)) / 255,
    Math.min(255, Math.max(0, g)) / 255,
    Math.min(255, Math.max(0, b)) / 255,
  );
}

/**
 * Creates a Three.js Light (`Spot`, `Point`, `Area`, `Sun`) from a Raylight `LightActor`,
 * combining Kelvin temperature tint, base hex Color, Cone Angle/Soft, Aim At, and Shadows.
 */
export function createThreeLight(actor: LightActor): THREE.Object3D | null {
  if (!actor.visible) return null;

  const baseColor = new THREE.Color(`#${actor.color.replace(/^#/, '')}`);
  const tempColor = kelvinToColor(actor.temperature);
  const finalColor = baseColor.multiply(tempColor);

  const px = actor.position.x * 120;
  const py = -actor.position.y * 120;
  const pz = Math.max(200, actor.position.z * 800);

  if (actor.type === 'Spot') {
    const group = new THREE.Group();
    const spot = new THREE.SpotLight(
      finalColor,
      actor.intensity * 650,
      actor.reach > 0 ? actor.reach * 150 : 0,
      THREE.MathUtils.degToRad(Math.min(85, Math.max(5, actor.coneAngle))),
      actor.coneSoft / 100,
      1.0,
    );
    spot.position.set(px, py, pz);
    spot.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    spot.castShadow = actor.shadows.enabled;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 10;
    spot.shadow.camera.far = 4000;
    spot.shadow.bias = -0.0005;
    spot.shadow.normalBias = 0.02;
    spot.shadow.radius = (actor.shadows.soft / 100) * 8;
    group.add(spot);
    group.add(spot.target);
    return group;
  }

  if (actor.type === 'Point') {
    const pt = new THREE.PointLight(
      finalColor,
      actor.intensity * 600,
      actor.reach > 0 ? actor.reach * 150 : 0,
      1.0,
    );
    pt.position.set(px, py, pz);
    pt.castShadow = actor.shadows.enabled;
    pt.shadow.mapSize.set(512, 512);
    pt.shadow.camera.near = 10;
    pt.shadow.camera.far = 4000;
    pt.shadow.bias = -0.0008;
    pt.shadow.normalBias = 0.02;
    return pt;
  }

  if (actor.type === 'Area') {
    ensureRectAreaInit();
    const area = new THREE.RectAreaLight(finalColor, actor.intensity * 3.5, 640, 640);
    area.position.set(px, py, pz);
    area.lookAt(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    return area;
  }

  // Sun (Directional) — rotates azimuth using actor.angle (°)
  const rad = THREE.MathUtils.degToRad(actor.angle ?? -98);
  const sunDist = Math.max(600, Math.hypot(px, py, pz));
  const sun = new THREE.DirectionalLight(finalColor, actor.intensity);
  sun.position.set(Math.cos(rad) * sunDist, Math.sin(rad) * sunDist * 0.6 + py * 0.25, Math.max(300, pz));
  sun.castShadow = actor.shadows.enabled;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 4000;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.left = -1200;
  sun.shadow.camera.right = 1200;
  sun.shadow.camera.top = 1200;
  sun.shadow.camera.bottom = -1200;
  return sun;
}
