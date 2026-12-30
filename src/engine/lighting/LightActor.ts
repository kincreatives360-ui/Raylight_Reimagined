import * as THREE from 'three';
import type { LightActor } from '@/model/project-document';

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
      actor.intensity * 900,
      actor.reach > 0 ? actor.reach * 100 : 0,
      THREE.MathUtils.degToRad(Math.min(85, Math.max(5, actor.coneAngle))),
      actor.coneSoft / 100,
      1.2,
    );
    spot.position.set(px, py, pz);
    spot.target.position.set(actor.aimAt.x * 120, -actor.aimAt.y * 120, actor.aimAt.z * 120);
    spot.castShadow = actor.shadows.enabled;
    spot.shadow.radius = (actor.shadows.soft / 100) * 8;
    group.add(spot);
    group.add(spot.target);
    return group;
  }

  if (actor.type === 'Point') {
    const pt = new THREE.PointLight(finalColor, actor.intensity * 700, actor.reach > 0 ? actor.reach * 100 : 0);
    pt.position.set(px, py, pz);
    pt.castShadow = actor.shadows.enabled;
    return pt;
  }

  if (actor.type === 'Area') {
    const area = new THREE.RectAreaLight(finalColor, actor.intensity * 2.5, 420, 420);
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
  return sun;
}
