import * as THREE from 'three';
import type { StrokeConfig } from '@/model/project-document';

const SDF_STROKE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * GPU Analytical SDF Rounded-Rect Stroke Shader (matches raylight.app uSdfBox / uStrokeDashes):
 * - Sub-pixel anti-aliased edges via fwidth(d) (razor-sharp at 4K and any 3D tilt/zoom)
 * - Exact Inside / Center / Outside stroke alignment
 * - Optional dashed stroke pattern (uDashLen / uDashGap) & per-side visibility (uSides: T,R,B,L)
 */
const SDF_STROKE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uQuadSize;
uniform vec2 uHalfBox;
uniform float uRadius;
uniform float uStrokeWidth;
uniform float uAlignMode; // 0=Inside, 1=Center, 2=Outside
uniform vec3 uColor;
uniform float uOpacity;
uniform float uDashLen;
uniform float uDashGap;
uniform vec4 uSides; // top, right, bottom, left (1=on, 0=off)

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 p = (vUv - 0.5) * uQuadSize;
  float r = min(uRadius, min(uHalfBox.x, uHalfBox.y));
  float d = sdRoundedBox(p, uHalfBox, r);

  float innerEdge;
  float outerEdge;
  if (uAlignMode < 0.5) {
    // Inside
    innerEdge = -uStrokeWidth;
    outerEdge = 0.0;
  } else if (uAlignMode < 1.5) {
    // Center
    innerEdge = -uStrokeWidth * 0.5;
    outerEdge = uStrokeWidth * 0.5;
  } else {
    // Outside
    innerEdge = 0.0;
    outerEdge = uStrokeWidth;
  }

  float aa = max(0.75, fwidth(d));
  float band = smoothstep(innerEdge - aa, innerEdge + aa, d) *
               (1.0 - smoothstep(outerEdge - aa, outerEdge + aa, d));

  // Optional per-side masking (top, right, bottom, left)
  vec2 normP = p / max(vec2(1.0), uHalfBox);
  float sideMask = 1.0;
  if (abs(normP.y) >= abs(normP.x)) {
    sideMask = p.y >= 0.0 ? uSides.x : uSides.z;
  } else {
    sideMask = p.x >= 0.0 ? uSides.y : uSides.w;
  }
  band *= sideMask;

  // Optional perimeter dashed stroke
  if (uDashLen > 0.5 && uDashGap > 0.5) {
    float ang = atan(p.y, p.x);
    float perim = (uHalfBox.x + uHalfBox.y) * 4.0;
    float arcPos = ((ang / 6.2831853) + 0.5) * perim;
    float cycle = uDashLen + uDashGap;
    float modPos = mod(arcPos, cycle);
    float dashAlpha = 1.0 - smoothstep(uDashLen - aa, uDashLen + aa, modPos);
    band *= dashAlpha;
  }

  float alpha = clamp(band * uOpacity, 0.0, 1.0);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Builds a crisp GPU Analytical SDF stroke mesh around a rectangular/rounded layer matching
 * Raylight's Inside / Center / Outside alignment, width, color, opacity, and optional dashes/sides.
 */
export function createStrokeMesh(
  width: number,
  height: number,
  cornerRadiusPct: number,
  stroke: StrokeConfig,
): THREE.Mesh | null {
  if (!stroke.enabled || stroke.width <= 0 || stroke.opacity <= 0) return null;

  const sw = stroke.width;
  const expand = stroke.alignment === 'Outside' ? sw : stroke.alignment === 'Center' ? sw * 0.5 : 0;
  const pad = expand + 4;
  const quadW = width + pad * 2;
  const quadH = height + pad * 2;
  const radius = Math.min(width, height) * 0.5 * Math.min(1, Math.max(0, cornerRadiusPct) / 100);
  const alignMode = stroke.alignment === 'Outside' ? 2 : stroke.alignment === 'Center' ? 1 : 0;

  const extStroke = stroke as Omit<StrokeConfig, 'sides'> & {
    dashLength?: number;
    dashGap?: number;
    sides?: StrokeConfig['sides'] | [number, number, number, number];
  };
  const rawSides = extStroke.sides;
  const sides: [number, number, number, number] = Array.isArray(rawSides)
    ? rawSides
    : rawSides
      ? [rawSides.top ? 1 : 0, rawSides.right ? 1 : 0, rawSides.bottom ? 1 : 0, rawSides.left ? 1 : 0]
      : [1, 1, 1, 1];

  const geom = new THREE.PlaneGeometry(quadW, quadH);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SDF_STROKE_VERT,
    fragmentShader: SDF_STROKE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uQuadSize: { value: new THREE.Vector2(quadW, quadH) },
      uHalfBox: { value: new THREE.Vector2(Math.max(1, width * 0.5), Math.max(1, height * 0.5)) },
      uRadius: { value: radius },
      uStrokeWidth: { value: sw },
      uAlignMode: { value: alignMode },
      uColor: { value: new THREE.Color(`#${stroke.color.replace(/^#/, '')}`) },
      uOpacity: { value: stroke.opacity / 100 },
      uDashLen: { value: extStroke.dashLength ?? 0 },
      uDashGap: { value: extStroke.dashGap ?? 0 },
      uSides: { value: new THREE.Vector4(sides[0], sides[1], sides[2], sides[3]) },
    },
  });

  const mesh = new THREE.Mesh(geom, mat);
  mat.userData.nativeShaderKind = 'stroke';
  mesh.position.z = 0.5;
  return mesh;
}
