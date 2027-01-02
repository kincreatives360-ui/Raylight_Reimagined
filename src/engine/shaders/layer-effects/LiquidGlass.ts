import * as THREE from 'three';

export interface LiquidGlassParams {
  frost: number; // default 27 (0..100)
  refract: number; // default 50 (0..100%)
  disperse: number; // default 40 (0..100%)
  shine: number; // default 100 (0..100%)
}

export const LIQUID_GLASS_DEFAULTS: LiquidGlassParams = {
  frost: 27,
  refract: 50,
  disperse: 40,
  shine: 100,
};

export type LiquidGlassShapeKind = 'rectangle' | 'ellipse' | 'polygon';

export interface LiquidGlassShaderOptions {
  params?: Partial<LiquidGlassParams>;
  opacity?: number;
  width: number;
  height: number;
  cornerRadius?: number;
  shapeKind?: LiquidGlassShapeKind;
  tintColor?: string;
  tintMix?: number;
  layerMap?: THREE.Texture | null;
  layerMapMix?: number;
  alphaMap?: THREE.Texture | null;
}

const LIQUID_GLASS_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec2 vLocalPos;
varying vec3 vViewNormal;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vLocalPos = position.xy;
  vViewNormal = normalize(normalMatrix * normal);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = mvPos.xyz;
  gl_Position = projectionMatrix * mvPos;
}
`;

const LIQUID_GLASS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;
varying vec2 vLocalPos;
varying vec3 vViewNormal;
varying vec3 vViewPos;

uniform sampler2D tBackdrop;
uniform float uHasBackdrop;
uniform vec2 uResolution;

uniform float uFrost;
uniform float uRefract;
uniform float uDisperse;
uniform float uShine;
uniform float uOpacity;

uniform vec2 uSize;
uniform float uCornerRadius;
uniform float uShapeKind; // 0 = rect, 1 = ellipse, 2 = polygon

uniform vec3 uTintColor;
uniform float uTintMix;
uniform sampler2D tLayerMap;
uniform float uHasLayerMap;
uniform float uLayerMapMix;
uniform sampler2D tAlphaMap;
uniform float uHasAlphaMap;

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

// Exact signed distance and outward unit gradient for rounded rect / ellipse
void evalShapeSdf(vec2 p, vec2 halfSize, float radius, out float sd, out vec2 grad) {
  if (uShapeKind > 0.5 && uShapeKind < 1.5) {
    vec2 safeHalf = max(halfSize, vec2(1.0));
    vec2 q = p / safeHalf;
    float lenQ = max(0.0001, length(q));
    sd = (lenQ - 1.0) * min(safeHalf.x, safeHalf.y);
    grad = normalize(p / (safeHalf * safeHalf));
    return;
  }

  float r = clamp(radius, 0.0, min(halfSize.x, halfSize.y) - 0.5);
  vec2 b = max(halfSize - vec2(r), vec2(0.5));
  vec2 q = abs(p) - b;
  vec2 qPos = max(q, 0.0);
  float outDist = length(qPos);
  float inDist = min(max(q.x, q.y), 0.0);
  sd = outDist + inDist - r;

  vec2 s = vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0);
  if (outDist > 0.0001) {
    grad = s * (qPos / outDist);
  } else {
    grad = q.x > q.y ? vec2(s.x, 0.0) : vec2(0.0, s.y);
  }
}

// Apple / noreal-liquid-glass zoom + fold optical curve:
// Inside bevel (s >= bevel): 0 displacement (1:1 flat interior).
// Outer bevel (s < bevel): smoothly bends background toward edge, then folds back inward near outer rim.
float evalGlassLens(float depthPx, float bevelPx, float zoom, float fold, float edgeFold, float strength) {
  float u = 1.0 - clamp(depthPx / max(1.0, bevelPx), 0.0, 1.0);
  if (u <= 0.0001) return 0.0;
  float k = clamp((u - 1.0 + fold) / max(0.01, fold), 0.0, 1.0);
  float S = k * k;
  float denom = pow(pow(zoom, 5.0) + pow(u / 0.96, 5.0), 0.2);
  float curve = u - (u / max(0.0001, denom)) * (1.0 - S) - edgeFold * S;
  return bevelPx * curve * strength;
}

vec3 sampleBackdropDispersion(
  vec2 uvBase,
  vec2 uvDir,
  float dispR,
  float dispG,
  float dispB,
  vec2 frostStep,
  float frostActive
) {
  vec2 uvR = clamp(uvBase + uvDir * dispR, vec2(0.001), vec2(0.999));
  vec2 uvG = clamp(uvBase + uvDir * dispG, vec2(0.001), vec2(0.999));
  vec2 uvB = clamp(uvBase + uvDir * dispB, vec2(0.001), vec2(0.999));

  if (frostActive < 0.5) {
    return vec3(
      texture2D(tBackdrop, uvR).r,
      texture2D(tBackdrop, uvG).g,
      texture2D(tBackdrop, uvB).b
    );
  }

  float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 acc = vec3(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float rad = sqrt((fi + 0.5) / 16.0);
    float theta = fi * 2.39996323 + angleOffset;
    vec2 jitter = vec2(cos(theta), sin(theta)) * rad * frostStep;
    float w = exp(-1.35 * (fi / 16.0));
    float r = texture2D(tBackdrop, clamp(uvR + jitter, vec2(0.001), vec2(0.999))).r;
    float g = texture2D(tBackdrop, clamp(uvG + jitter, vec2(0.001), vec2(0.999))).g;
    float b = texture2D(tBackdrop, clamp(uvB + jitter, vec2(0.001), vec2(0.999))).b;
    acc += vec3(r, g, b) * w;
    totalW += w;
  }
  return acc / max(0.0001, totalW);
}

void main() {
  float alphaMask = 1.0;
  if (uHasAlphaMap > 0.5) {
    alphaMask = texture2D(tAlphaMap, vUv).r;
    if (alphaMask <= 0.002) discard;
  }

  vec2 res = max(uResolution, vec2(1.0));
  vec2 screenUv = gl_FragCoord.xy / res;
  vec2 halfSize = max(uSize * 0.5, vec2(4.0));

  float sd;
  vec2 grad;
  evalShapeSdf(vLocalPos, halfSize, uCornerRadius, sd, grad);
  float depthPx = max(0.0, -sd);

  // Tight, realistic Apple Liquid Glass bevel width (24..34px, clamped to half short side)
  float minHalf = min(halfSize.x, halfSize.y);
  float bevelPx = min(minHalf, minHalf < 90.0 ? 24.0 + 0.22 * minHalf : 34.0);

  float refractNorm = clamp(uRefract / 50.0, 0.0, 2.2); // 50% -> 1.0 natural strength
  float disperseNorm = clamp(uDisperse / 100.0, 0.0, 1.5);
  float frostNorm = clamp(uFrost / 100.0, 0.0, 1.0);
  float shineNorm = clamp(uShine / 100.0, 0.0, 1.5);

  float dispPx = evalGlassLens(depthPx, bevelPx, 0.72, 0.34, 0.32, refractNorm);

  // Screen-space inward refraction direction (+ subtle 3D view-normal tilt when rotated)
  vec3 viewN = normalize(vViewNormal);
  vec2 aspectCorr = vec2(res.y / res.x, 1.0);
  vec2 uvDir = (-grad / res) * (res.y / 720.0);
  vec2 tiltShift = viewN.xy * 18.0 * refractNorm * aspectCorr / res;

  // Real optical chromatic dispersion: red refracts less, blue refracts more
  float dispSpread = disperseNorm * 0.42;
  float dispR = dispPx * (1.0 - dispSpread * 0.35);
  float dispG = dispPx;
  float dispB = dispPx * (1.0 + dispSpread * 0.55);

  // Frost blur kernel radius in screen UV space
  vec2 frostStep = vec2(frostNorm * 0.022) * aspectCorr;
  float frostActive = step(0.5, uFrost);

  vec3 refracted = uHasBackdrop > 0.5
    ? sampleBackdropDispersion(screenUv + tiltShift, uvDir, dispR, dispG, dispB, frostStep, frostActive)
    : vec3(0.14, 0.17, 0.22);

  // Optical glass saturation boost (keeps glass crystal clear & vibrant like Apple Liquid Glass)
  float luma = dot(refracted, vec3(0.299, 0.587, 0.114));
  refracted = mix(vec3(luma), refracted, 1.28);

  // Optional layer image texture (for Image/Video layers with Liquid glass)
  if (uHasLayerMap > 0.5) {
    vec2 mapUv = clamp(vUv + uvDir * dispG * 2.0, vec2(0.001), vec2(0.999));
    vec4 texCol = texture2D(tLayerMap, mapUv);
    refracted = mix(refracted, texCol.rgb, clamp(uLayerMapMix, 0.0, 0.85) * texCol.a);
  }

  // Subtle physical glass tint only if explicitly tinted
  if (uTintMix > 0.001) {
    refracted = mix(refracted, uTintColor, clamp(uTintMix * 0.35, 0.0, 0.25));
  }

  // Subtle inner edge depth shadow so glass reads cleanly even over bright/white areas
  float innerDepth = exp(-depthPx * 0.18) * 0.07;
  refracted *= (1.0 - innerDepth);

  // Razor-sharp 1.3px specular rim (two opposing arcs at ~158deg, quiet flanks)
  vec2 arcKey = normalize(vec2(-0.37, 0.93));
  vec2 arcCounter = normalize(vec2(0.37, -0.93));
  float keyArc = pow(max(0.0, dot(grad, arcKey)), 2.2);
  float counterArc = pow(max(0.0, dot(grad, arcCounter)), 2.8) * 0.68;
  float hairlineMask = smoothstep(1.8, 0.0, depthPx);
  float innerGlow = exp(-depthPx * 0.35) * 0.12 * (keyArc + counterArc);

  vec3 viewDir = normalize(-vViewPos);
  float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewDir)), 0.0, 1.0), 3.2) * 0.28;

  float spec = (hairlineMask * (0.14 + 0.62 * keyArc + 0.42 * counterArc) + innerGlow + fresnel) * shineNorm;
  vec3 glassColor = refracted + vec3(0.96, 0.98, 1.0) * spec;

  float finalAlpha = clamp(uOpacity * alphaMask, 0.0, 1.0);
  gl_FragColor = vec4(glassColor, finalAlpha);
  #include <colorspace_fragment>
}
`;

/**
 * Physical MeshPhysicalMaterial factory preserved for 3D PBR inspection & verification tests.
 */
export function createLiquidGlassMaterial(
  params: Partial<LiquidGlassParams> = {},
  opacity = 1,
): THREE.MeshPhysicalMaterial {
  const frost = params.frost ?? LIQUID_GLASS_DEFAULTS.frost;
  const refract = params.refract ?? LIQUID_GLASS_DEFAULTS.refract;
  const disperse = params.disperse ?? LIQUID_GLASS_DEFAULTS.disperse;
  const shine = params.shine ?? LIQUID_GLASS_DEFAULTS.shine;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transmission: Math.min(0.98, 0.55 + (refract / 100) * 0.42),
    ior: 1.15 + (refract / 100) * 0.65,
    thickness: 24 + (refract / 100) * 40,
    attenuationColor: new THREE.Color('#f4f8ff'),
    attenuationDistance: 240,
    roughness: Math.min(0.85, Math.max(0.02, frost / 100)),
    metalness: 0.02,
    clearcoat: Math.min(1, shine / 100),
    clearcoatRoughness: 0.08,
    dispersion: (disperse / 100) * 4.5,
    specularIntensity: Math.min(1, shine / 100),
    transparent: opacity < 0.99,
    opacity: Math.max(0.15, opacity),
    side: THREE.DoubleSide,
  });
}

/**
 * Real-time WebGL2 Liquid Glass shader material with backdrop refraction,
 * curved SDF meniscus edge bevel, chromatic RGB dispersion, 16-tap Vogel frost blur,
 * and directional studio rim shine.
 */
export function createLiquidGlassShaderMaterial(options: LiquidGlassShaderOptions): THREE.ShaderMaterial {
  const params = options.params ?? {};
  const frost = params.frost ?? LIQUID_GLASS_DEFAULTS.frost;
  const refract = params.refract ?? LIQUID_GLASS_DEFAULTS.refract;
  const disperse = params.disperse ?? LIQUID_GLASS_DEFAULTS.disperse;
  const shine = params.shine ?? LIQUID_GLASS_DEFAULTS.shine;
  const opacity = options.opacity ?? 1;

  const w = Math.max(4, options.width);
  const h = Math.max(4, options.height);
  const cornerPct = Math.max(0, options.cornerRadius ?? 0);
  const cornerPx = Math.min(w, h) * 0.5 * (cornerPct / 100);
  const shapeKindNum = options.shapeKind === 'ellipse' ? 1 : options.shapeKind === 'polygon' ? 2 : 0;
  const tintHex = options.tintColor ? `#${options.tintColor.replace(/^#/, '')}` : '#ffffff';

  const mat = new THREE.ShaderMaterial({
    vertexShader: LIQUID_GLASS_VERTEX_SHADER,
    fragmentShader: LIQUID_GLASS_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      tBackdrop: { value: null },
      uHasBackdrop: { value: 0 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uFrost: { value: frost },
      uRefract: { value: refract },
      uDisperse: { value: disperse },
      uShine: { value: shine },
      uOpacity: { value: Math.max(0.05, opacity) },
      uSize: { value: new THREE.Vector2(w, h) },
      uCornerRadius: { value: cornerPx },
      uShapeKind: { value: shapeKindNum },
      uTintColor: { value: new THREE.Color(tintHex) },
      uTintMix: { value: options.tintMix ?? 0 },
      tLayerMap: { value: options.layerMap ?? null },
      uHasLayerMap: { value: options.layerMap ? 1 : 0 },
      uLayerMapMix: { value: options.layerMapMix ?? 0.35 },
      tAlphaMap: { value: options.alphaMap ?? null },
      uHasAlphaMap: { value: options.alphaMap ? 1 : 0 },
    },
  });
  mat.userData.isLiquidGlass = true;
  return mat;
}
