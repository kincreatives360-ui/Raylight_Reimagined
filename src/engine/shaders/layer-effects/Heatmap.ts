import * as THREE from 'three';

export interface HeatmapParams {
  colorBack: string; // Hex base color inside shape (default '000000')
  colorCount: number; // 1..10 (default 7)
  speed: number; // 0..10 (default 1)
  contour: number; // 0..3 (default 0.5)
  angle: number; // -360..360 deg (default 0)
  noise: number; // 0..2 (default 0)
  innerGlow: number; // 0..3 (default 0.5)
  outerGlow: number; // 0..3 (default 0.5)
  scale: number; // 0.05..8 (default 0.75)
  rotation: number; // -360..360 deg (default 0)
  offsetX: number; // -1..1 (default 0)
  offsetY: number; // -1..1 (default 0)
  color1: string;
  color2: string;
  color3: string;
  color4: string;
  color5: string;
  color6: string;
  color7: string;
  color8: string;
  color9: string;
  color10: string;
}

export interface HeatmapOptions {
  opacity?: number;
  width?: number;
  height?: number;
  pad?: number;
  cornerRadiusPct?: number;
  isEllipse?: boolean;
  isPolygon?: boolean;
  polygonSides?: number;
  isText?: boolean;
  tMap?: THREE.Texture | null;
  tFieldMap?: THREE.DataTexture | null;
  alphaMap?: THREE.Texture | null;
  timeSec?: number;
}

export const HEATMAP_DEFAULTS: HeatmapParams = {
  colorBack: '000000',
  colorCount: 7,
  speed: 1,
  contour: 0.5,
  angle: 0,
  noise: 0,
  innerGlow: 0.5,
  outerGlow: 0.5,
  scale: 0.75,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  color1: '112069',
  color2: '1F3CA3',
  color3: '3265E7',
  color4: '6BD8FF',
  color5: 'FFE77A',
  color6: 'FF9A1F',
  color7: 'FF4D00',
  color8: '9933CC',
  color9: 'CC3399',
  color10: 'CC3333',
};

const HEATMAP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HEATMAP_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uColorBack;
  uniform int uColorCount;
  uniform float uContour;
  uniform float uAngle;
  uniform float uNoise;
  uniform float uInnerGlow;
  uniform float uOuterGlow;
  uniform float uScale;
  uniform float uRotation;
  uniform vec2 uOffset;
  uniform float uOpacity;
  uniform vec2 uShapeSize;
  uniform float uPad;
  uniform float uCornerRadius;
  uniform float uIsEllipse;
  uniform float uIsPolygon;
  uniform float uPolygonSides;
  uniform float uIsText;
  uniform sampler2D tMap;
  uniform float uHasMap;
  uniform sampler2D tFieldMap;
  uniform float uHasFieldMap;
  uniform sampler2D uAlphaMap;
  uniform float uHasAlphaMap;
  uniform vec3 uColors[10];

  varying vec2 vUv;

  #define PI 3.14159265358979323846

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  float sdRoundedBoxPx(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float sdEllipsePx(vec2 p, vec2 ab) {
    vec2 n = p / max(ab, vec2(1.0));
    return (length(n) - 1.0) * min(ab.x, ab.y);
  }

  float sdPolygonPx(vec2 p, vec2 halfSize, float sides) {
    float n = max(3.0, sides);
    vec2 q = p / max(halfSize, vec2(1.0));
    float a = atan(q.x, q.y) + PI;
    float r = 6.28318530718 / n;
    float d = cos(floor(0.5 + a / r) * r - a) * length(q) - cos(r * 0.5);
    return d * min(halfSize.x, halfSize.y);
  }

  float shapeSdfPx(vec2 p) {
    vec2 halfSize = max(uShapeSize * 0.5, vec2(2.0));
    if (uIsEllipse > 0.5) return sdEllipsePx(p, halfSize);
    if (uIsPolygon > 0.5) return sdPolygonPx(p, halfSize, uPolygonSides);
    float maxR = min(halfSize.x, halfSize.y);
    float r = clamp(uCornerRadius / 100.0, 0.0, 1.0) * maxR;
    return sdRoundedBoxPx(p, halfSize, r);
  }

  float sampleAlphaClamped(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    return texture2D(tMap, uv).a;
  }

  void main() {
    vec2 totalSize = uShapeSize + vec2(uPad * 2.0);
    vec2 baseUv = (vUv * totalSize - vec2(uPad)) / max(uShapeSize, vec2(1.0));

    float insideMask = 1.0;
    float innerBlur = 0.0;
    float outerBlur = 0.0;
    float contourBand = 0.0;

    if (uIsText > 0.5 && uHasMap > 0.5) {
      float rawA = sampleAlphaClamped(baseUv);
      float w = max(0.02, fwidth(rawA) * 0.75);
      insideMask = mix(rawA, smoothstep(0.5 - w, 0.5 + w, rawA), 0.55);

      if (uHasFieldMap > 0.5) {
        vec4 field = texture2D(tFieldMap, vUv);
        innerBlur = field.r;
        outerBlur = field.g;
        float quadMarginX = 1.0 - smoothstep(0.55, 0.98, abs(vUv.x - 0.5) * 2.0);
        float quadMarginY = 1.0 - smoothstep(0.55, 0.98, abs(vUv.y - 0.5) * 2.0);
        outerBlur *= min(quadMarginX, quadMarginY);
      } else {
        innerBlur = insideMask;
        outerBlur = 0.0;
      }
      contourBand = insideMask * (1.0 - smoothstep(0.0, 0.45, innerBlur));
    } else {
      vec2 p = (baseUv - 0.5) * uShapeSize;
      float d = shapeSdfPx(p);
      insideMask = 1.0 - smoothstep(-1.5, 1.5, d);

      float maxInner = clamp(min(uShapeSize.x, uShapeSize.y) * 0.28, 12.0, 72.0);
      innerBlur = clamp(-d / maxInner, 0.0, 1.0) * insideMask;

      if (uPad > 1.0 && uOuterGlow > 0.005) {
        float glowRadius = max(8.0, uPad * (0.16 + 0.26 * clamp(uOuterGlow, 0.0, 3.0)));
        outerBlur = exp(-max(0.0, d) / glowRadius);
        float edgeFade = 1.0 - smoothstep(uPad * 0.48, uPad * 0.96, max(0.0, d));
        outerBlur *= edgeFade;
      } else {
        outerBlur = 0.0;
      }

      contourBand = exp(-abs(d) / 8.0) * insideMask;
    }

    float maskMul = 1.0;
    if (uHasAlphaMap > 0.5 && baseUv.x >= 0.0 && baseUv.x <= 1.0 && baseUv.y >= 0.0 && baseUv.y <= 1.0) {
      maskMul = texture2D(uAlphaMap, baseUv).g;
    }

    // Apply Paper Design scale, rotation, offsetX/offsetY, and wave angle
    vec2 aspectUv = (baseUv - 0.5 - uOffset) * vec2(uShapeSize.x / max(uShapeSize.y, 1.0), 1.0) / max(0.05, uScale);
    float totalAngleRad = -(uAngle + uRotation) * PI / 180.0;
    float cosA = cos(totalAngleRad);
    float sinA = sin(totalAngleRad);
    vec2 flowUv = vec2(aspectUv.x * cosA - aspectUv.y * sinA, aspectUv.x * sinA + aspectUv.y * cosA);

    float flowT = uTime * 0.45;
    float organicWarp = fbm(flowUv * 1.45 + vec2(0.0, -flowT * 0.55));
    float wave1 = sin(flowUv.y * 3.4 - flowT * 1.8 + organicWarp * 2.2) * 0.5 + 0.5;
    float wave2 = sin(flowUv.y * 2.1 + flowUv.x * 1.3 - flowT * 1.25 - organicWarp * 1.6) * 0.5 + 0.5;
    float thermalFlow = mix(wave1, wave2, 0.42);

    float inner = mix(0.28, 0.92, thermalFlow * (0.45 + 0.55 * innerBlur));
    inner *= max(0.0, uInnerGlow * 1.15);
    inner += (uContour * 0.92) * contourBand * (0.55 + 0.45 * thermalFlow);
    inner = pow(clamp(inner, 0.0, 1.0), 1.15) * insideMask;

    float bouncePhase = fract(flowUv.y * 0.55 - flowT * 1.35);
    float bounceMask = 0.35 + 0.65 * (smoothstep(0.15, 0.5, bouncePhase) * (1.0 - smoothstep(0.5, 0.85, bouncePhase)));
    float outerGlowAmt = clamp(outerBlur * bounceMask * clamp(uOuterGlow, 0.0, 3.0) * 0.88, 0.0, 1.0);

    float heat = clamp(mix(outerGlowAmt, inner, insideMask), 0.0, 1.0);
    if (uNoise > 0.001) {
      float n = hash21(vUv * 420.0) - 0.5;
      float activeMask = clamp(insideMask + outerGlowAmt * 1.5, 0.0, 1.0);
      heat = clamp(heat + (0.28 * uNoise) * n * activeMask, 0.0, 1.0);
    }

    int count = clamp(uColorCount, 1, 10);
    float outerHeat = count >= 3 ? mix(0.28, 0.92, outerGlowAmt) : outerGlowAmt;
    float sampleHeat = mix(outerHeat, heat, insideMask);

    float mixer = sampleHeat * float(count);
    vec3 gradient = uColors[0];
    float outerShape = clamp(mixer, 0.0, 1.0);
    for (int i = 2; i <= 10; i++) {
      if (i > count) break;
      float m = clamp(mixer - float(i - 1), 0.0, 1.0);
      gradient = mix(gradient, uColors[i - 1], m);
    }

    vec3 interiorColor = mix(uColorBack, gradient, outerShape);
    vec3 finalColor = mix(gradient, interiorColor, insideMask);
    float outsideAlpha = pow(outerGlowAmt, 1.25);
    float finalAlpha = max(insideMask, outsideAlpha * (1.0 - insideMask)) * clamp(uOpacity, 0.0, 1.0) * maskMul;

    if (finalAlpha < 0.004) discard;
    gl_FragColor = vec4(finalColor, finalAlpha);
  }
`;

function hexToColor(hex: string | undefined, fallback: string): THREE.Color {
  const clean = String(hex ?? fallback).replace(/^#/, '') || fallback;
  return new THREE.Color(`#${clean}`);
}

export function computeHeatmapPad(_outerGlow: number, depth = 0): number {
  if (depth > 0.5) return 0;
  return 72;
}

export function createHeatmapMaterial(
  params: Partial<HeatmapParams> = {},
  opts: HeatmapOptions = {},
): THREE.ShaderMaterial {
  const colorBack = hexToColor(params.colorBack, HEATMAP_DEFAULTS.colorBack);
  const colorCount = Math.max(1, Math.min(10, Math.round(params.colorCount ?? HEATMAP_DEFAULTS.colorCount)));
  const speed = params.speed ?? HEATMAP_DEFAULTS.speed;
  const contour = params.contour ?? HEATMAP_DEFAULTS.contour;
  const angle = params.angle ?? HEATMAP_DEFAULTS.angle;
  const noise = params.noise ?? HEATMAP_DEFAULTS.noise;
  const innerGlow = params.innerGlow ?? HEATMAP_DEFAULTS.innerGlow;
  const outerGlow = params.outerGlow ?? HEATMAP_DEFAULTS.outerGlow;
  const scale = params.scale ?? HEATMAP_DEFAULTS.scale;
  const rotation = params.rotation ?? HEATMAP_DEFAULTS.rotation;
  const offsetX = params.offsetX ?? HEATMAP_DEFAULTS.offsetX;
  const offsetY = params.offsetY ?? HEATMAP_DEFAULTS.offsetY;

  const colors = [
    hexToColor(params.color1, HEATMAP_DEFAULTS.color1),
    hexToColor(params.color2, HEATMAP_DEFAULTS.color2),
    hexToColor(params.color3, HEATMAP_DEFAULTS.color3),
    hexToColor(params.color4, HEATMAP_DEFAULTS.color4),
    hexToColor(params.color5, HEATMAP_DEFAULTS.color5),
    hexToColor(params.color6, HEATMAP_DEFAULTS.color6),
    hexToColor(params.color7, HEATMAP_DEFAULTS.color7),
    hexToColor(params.color8, HEATMAP_DEFAULTS.color8),
    hexToColor(params.color9, HEATMAP_DEFAULTS.color9),
    hexToColor(params.color10, HEATMAP_DEFAULTS.color10),
  ];

  const mat = new THREE.ShaderMaterial({
    vertexShader: HEATMAP_VERT,
    fragmentShader: HEATMAP_FRAG,
    uniforms: {
      uTime: { value: (opts.timeSec ?? 0) * speed },
      uColorBack: { value: colorBack },
      uColorCount: { value: colorCount },
      uContour: { value: contour },
      uAngle: { value: angle },
      uNoise: { value: noise },
      uInnerGlow: { value: innerGlow },
      uOuterGlow: { value: outerGlow },
      uScale: { value: scale },
      uRotation: { value: rotation },
      uOffset: { value: new THREE.Vector2(offsetX, offsetY) },
      uOpacity: { value: opts.opacity ?? 1 },
      uShapeSize: { value: new THREE.Vector2(Math.max(4, opts.width ?? 200), Math.max(4, opts.height ?? 200)) },
      uPad: { value: opts.pad ?? 0 },
      uCornerRadius: { value: opts.cornerRadiusPct ?? 0 },
      uIsEllipse: { value: opts.isEllipse ? 1.0 : 0.0 },
      uIsPolygon: { value: opts.isPolygon ? 1.0 : 0.0 },
      uPolygonSides: { value: opts.polygonSides ?? 3 },
      uIsText: { value: opts.isText ? 1.0 : 0.0 },
      tMap: { value: opts.tMap ?? null },
      uHasMap: { value: opts.tMap ? 1.0 : 0.0 },
      tFieldMap: { value: opts.tFieldMap ?? null },
      uHasFieldMap: { value: opts.tFieldMap ? 1.0 : 0.0 },
      uAlphaMap: { value: opts.alphaMap ?? null },
      uHasAlphaMap: { value: opts.alphaMap ? 1.0 : 0.0 },
      uColors: { value: colors },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  mat.userData.isHeatmap = true;
  mat.userData.baseOpacityAt100 = 1;
  return mat;
}
