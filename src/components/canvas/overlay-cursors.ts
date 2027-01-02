/**
 * Dynamic 32x32 white-haloed dark SVG cursors matching live Raylight's rotated resize
 * arrows and outside-corner curved rotation cursors across arbitrary 2D rotations and 3D tilts.
 */

function encodeSvgCursor(svg: string, fallback: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, ${fallback}`;
}

/**
 * Returns native resize cursors when un-rotated & un-tilted, and a crisp dynamically rotated
 * double-headed straight arrow SVG cursor whenever the shape is rotated or tilted in 3D space.
 */
export function getDynamicResizeCursor(
  angleDeg: number,
  isTiltedOrRotated: boolean,
  nativeFallback: 'nwse-resize' | 'nesw-resize' | 'ns-resize' | 'ew-resize',
): string {
  if (!isTiltedOrRotated) return nativeFallback;
  const deg = Math.round(angleDeg);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">` +
    `<g transform="rotate(${deg} 16 16)">` +
    `<path d="M5 16 L11 11 L11 14 L21 14 L21 11 L27 16 L21 21 L21 18 L11 18 L11 21 Z" ` +
    `fill="#111111" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/>` +
    `</g></svg>`;
  return encodeSvgCursor(svg, nativeFallback);
}

/**
 * Returns a dynamically rotated 32x32 double-headed curved arc rotation cursor for outside-corner
 * rotation hit zones (matching Raylight's empirical cursor geometry).
 */
export function getDynamicRotateCursor(outwardAngleDeg: number): string {
  // Base arc curves around the bottom-right corner (+45deg); rotate relative to that
  const deg = Math.round(outwardAngleDeg - 45);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">` +
    `<g transform="rotate(${deg} 16 16)">` +
    `<path d="M9.5 18.5 A9 9 0 0 0 18.5 9.5" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/>` +
    `<path d="M9.5 18.5 A9 9 0 0 0 18.5 9.5" fill="none" stroke="#111111" stroke-width="2" stroke-linecap="round"/>` +
    `<polygon points="6.5,17 11.5,16 9,21" fill="#111111" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<polygon points="17,6.5 21,9 16,11.5" fill="#111111" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>` +
    `</g></svg>`;
  return encodeSvgCursor(svg, 'grab');
}
