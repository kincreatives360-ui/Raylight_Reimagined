import opentype, { type Font } from 'opentype.js';
import * as THREE from 'three';

const fontCache = new Map<string, Promise<Font | null>>();

/**
 * Loads a TrueType/OpenType font via opentype.js and caches the parsed Font object.
 * Used when `TextLayer.transform.depth > 0` to extrude true 3D glyph geometry.
 */
export function loadOpenTypeFont(fontUrl: string): Promise<Font | null> {
  const existing = fontCache.get(fontUrl);
  if (existing) return existing;

  const promise = new Promise<Font | null>((resolve) => {
    opentype.load(fontUrl, (err, font) => {
      if (err || !font) resolve(null);
      else resolve(font);
    });
  });
  fontCache.set(fontUrl, promise);
  return promise;
}

/**
 * Converts an opentype.js glyph path into Three.js Shape[] suitable for ExtrudeGeometry.
 */
export function textToThreeShapes(font: Font, text: string, fontSize: number): THREE.Shape[] {
  const path = font.getPath(text, 0, 0, fontSize);
  const shapePath = new THREE.ShapePath();

  for (const cmd of path.commands) {
    if (cmd.type === 'M') shapePath.moveTo(cmd.x, -cmd.y);
    else if (cmd.type === 'L') shapePath.lineTo(cmd.x, -cmd.y);
    else if (cmd.type === 'Q') shapePath.quadraticCurveTo(cmd.x1, -cmd.y1, cmd.x, -cmd.y);
    else if (cmd.type === 'C') shapePath.bezierCurveTo(cmd.x1, -cmd.y1, cmd.x2, -cmd.y2, cmd.x, -cmd.y);
  }

  return shapePath.toShapes(true);
}
