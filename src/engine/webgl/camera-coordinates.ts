import { Vector2, Vector3 } from 'three';

/** Document X points right, document Y down, and Three.js world Y up. */
export function documentToWorld(x: number, y: number, z: number): Vector3 {
  return new Vector3(x, -y, z);
}

/** Viewport pixels have a top-left origin. NDC has a bottom-left origin. */
export function viewportToNdc(x: number, y: number, width: number, height: number): Vector2 {
  return new Vector2(2 * x / Math.max(1, width) - 1, 1 - 2 * y / Math.max(1, height));
}
