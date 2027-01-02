import * as THREE from 'three';
import { evaluateEasing } from '@/engine/animation/easing';
import { notifyMediaReady } from '@/engine/media/VideoTexturePool';
import type { LightActor, ShotNode } from '@/model/project-document';

/**
 * Removes a light from `shot.lights` and disables `shot.room` when the last light is removed
 * so the shot returns to neutral fallback lighting (matches raylight.app).
 */
export function removeLightFromShot(shot: ShotNode, lightId: string): void {
  shot.lights = shot.lights.filter((l) => l.id !== lightId);
  if (shot.lights.length === 0) {
    shot.room.enabled = false;
  }
}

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
 * Converts Kelvin color temperature (2000K..10000K, e.g. 6500K) to linear RGB multiplier.
 */
export function kelvinToColor(kelvin: number): THREE.Color {
  const temp = Math.min(10000, Math.max(2000, kelvin)) / 100;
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
 * Evaluates a `LightActor`'s declarative `animations` (`position`, `power`, `temp`)
 * at shot-local time `localTimeSec` using absolute targets (`lerp(rest, target, factor)`).
 */
export function evaluateLightAtTime(actor: LightActor, localTimeSec: number): LightActor {
  const animations = actor.animations;
  if (!animations || animations.length === 0) return actor;

  const position = { ...actor.position };
  let intensity = actor.intensity;
  let temperature = actor.temperature;

  for (const block of animations) {
    const dur = Math.max(0.001, block.duration);
    const end = block.startTime + dur;
    const rawProgress =
      localTimeSec <= block.startTime ? 0 : localTimeSec >= end ? 1 : (localTimeSec - block.startTime) / dur;
    const eased = evaluateEasing(block.easing, rawProgress, block.duration);
    const factor = block.direction === 'settle-into-rest' ? 1 - eased : eased;
    const v = block.values;

    if (block.property === 'position') {
      const tx = typeof v.x === 'number' ? v.x : position.x;
      const ty = typeof v.y === 'number' ? v.y : position.y;
      const tz = typeof v.z === 'number' ? v.z : position.z;
      position.x = position.x + (tx - position.x) * factor;
      position.y = position.y + (ty - position.y) * factor;
      position.z = position.z + (tz - position.z) * factor;
    } else if (block.property === 'power') {
      const tp = typeof v.power === 'number' ? v.power : intensity;
      intensity = Math.max(0, intensity + (tp - intensity) * factor);
    } else if (block.property === 'temp') {
      const tt = typeof v.temp === 'number' ? v.temp : temperature;
      temperature = Math.min(10000, Math.max(2000, temperature + (tt - temperature) * factor));
    }
  }

  return { ...actor, position, intensity, temperature };
}

function computeLightColor(actor: LightActor): THREE.Color {
  const baseColor = new THREE.Color(`#${actor.color.replace(/^#/, '')}`);
  return baseColor.multiply(kelvinToColor(actor.temperature));
}

function computeLightWorldPosition(actor: LightActor): [number, number, number] {
  return [actor.position.x * 120, -actor.position.y * 120, Math.max(200, actor.position.z * 800)];
}

function computeSunWorldPosition(actor: LightActor, px: number, py: number, pz: number): [number, number, number] {
  const rad = THREE.MathUtils.degToRad(actor.angle ?? -98);
  const sunDist = Math.max(600, Math.hypot(px, py, pz));
  return [Math.cos(rad) * sunDist, Math.sin(rad) * sunDist * 0.6 + py * 0.25, Math.max(300, pz)];
}

function syncShadowStrengthAndSoft(
  light: THREE.SpotLight | THREE.PointLight | THREE.DirectionalLight,
  actor: LightActor,
): void {
  light.castShadow = actor.shadows.enabled;
  light.shadow.intensity = Math.min(1, Math.max(0, actor.shadows.strength / 100));
  light.shadow.radius = (Math.min(100, Math.max(0, actor.shadows.soft)) / 100) * 8;
}

function applyShadowSettings(
  light: THREE.SpotLight | THREE.PointLight | THREE.DirectionalLight,
  actor: LightActor,
  mapSize: number,
  bias: number,
): void {
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.camera.near = 10;
  light.shadow.camera.far = 4000;
  light.shadow.bias = bias;
  light.shadow.normalBias = 0.02;
  syncShadowStrengthAndSoft(light, actor);
}

/**
 * Creates a Three.js Light (`Spot`, `Point`, `Area`, `Sun`) from a Raylight `LightActor`,
 * combining Kelvin temperature tint, base hex Color, Cone Angle/Soft, Aim At, and Shadows.
 */
export function createThreeLight(actor: LightActor): THREE.Object3D | null {
  if (!actor.visible) return null;

  const finalColor = computeLightColor(actor);
  const [px, py, pz] = computeLightWorldPosition(actor);

  if (actor.type === 'Spot') {
    const group = new THREE.Group();
    const spot = new THREE.SpotLight(
      finalColor,
      actor.intensity * 650,
      actor.reach > 0 ? actor.reach * 150 : 0,
      THREE.MathUtils.degToRad(Math.min(89, Math.max(5, actor.coneAngle))),
      actor.coneSoft / 100,
      1.0,
    );
    spot.position.set(px, py, pz);
    spot.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    applyShadowSettings(spot, actor, 1024, -0.0005);
    group.add(spot);
    group.add(spot.target);
    group.userData.lightId = actor.id;
    group.userData.lightType = actor.type;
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
    applyShadowSettings(pt, actor, 512, -0.0008);
    pt.userData.lightId = actor.id;
    pt.userData.lightType = actor.type;
    return pt;
  }

  if (actor.type === 'Area') {
    ensureRectAreaInit();
    const areaW = Math.max(0.1, actor.size?.w ?? 4) * 120;
    const areaH = Math.max(0.1, actor.size?.h ?? 6) * 120;
    const area = new THREE.RectAreaLight(finalColor, actor.intensity * 3.5, areaW, areaH);
    area.position.set(px, py, pz);
    area.lookAt(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    area.userData.lightId = actor.id;
    area.userData.lightType = actor.type;
    return area;
  }

  // Sun (Directional) — Key light uses azimuth angle; standard Sun aims at actor.aimAt
  const sun = new THREE.DirectionalLight(finalColor, actor.intensity);
  if (actor.isKeyLight) {
    const [sx, sy, sz] = computeSunWorldPosition(actor, px, py, pz);
    sun.position.set(sx, sy, sz);
  } else {
    sun.position.set(px, py, pz);
    sun.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    sun.target.updateMatrixWorld();
  }
  applyShadowSettings(sun, actor, 1024, -0.0005);
  sun.shadow.camera.left = -1200;
  sun.shadow.camera.right = 1200;
  sun.shadow.camera.top = 1200;
  sun.shadow.camera.bottom = -1200;
  sun.userData.lightId = actor.id;
  sun.userData.lightType = actor.type;
  return sun;
}

/**
 * Updates an existing Three.js light Object3D in place from an evaluated `LightActor`.
 */
export function updateThreeLightInPlace(obj: THREE.Object3D, actor: LightActor): void {
  const finalColor = computeLightColor(actor);
  const [px, py, pz] = computeLightWorldPosition(actor);

  if (actor.type === 'Spot' && obj instanceof THREE.Group) {
    const spot = obj.children[0];
    if (spot instanceof THREE.SpotLight) {
      spot.color.copy(finalColor);
      spot.intensity = actor.intensity * 650;
      spot.position.set(px, py, pz);
      spot.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
      spot.target.updateMatrixWorld();
      syncShadowStrengthAndSoft(spot, actor);
    }
    return;
  }

  if (actor.type === 'Point' && obj instanceof THREE.PointLight) {
    obj.color.copy(finalColor);
    obj.intensity = actor.intensity * 600;
    obj.position.set(px, py, pz);
    syncShadowStrengthAndSoft(obj, actor);
    return;
  }

  if (actor.type === 'Area' && obj instanceof THREE.RectAreaLight) {
    obj.color.copy(finalColor);
    obj.intensity = actor.intensity * 3.5;
    obj.width = Math.max(0.1, actor.size?.w ?? 4) * 120;
    obj.height = Math.max(0.1, actor.size?.h ?? 6) * 120;
    obj.position.set(px, py, pz);
    obj.lookAt(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    return;
  }

  if (actor.type === 'Sun' && obj instanceof THREE.DirectionalLight) {
    obj.color.copy(finalColor);
    obj.intensity = actor.intensity;
    if (actor.isKeyLight) {
      const [sx, sy, sz] = computeSunWorldPosition(actor, px, py, pz);
      obj.position.set(sx, sy, sz);
    } else {
      obj.position.set(px, py, pz);
      obj.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
      obj.target.updateMatrixWorld();
    }
    syncShadowStrengthAndSoft(obj, actor);
  }
}
