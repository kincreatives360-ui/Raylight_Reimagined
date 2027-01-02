import * as THREE from 'three';

export const SURFACE_SHADER_PRESETS = [
  'Liquid holo',
  'Ruby',
  'Black ice',
  'Molten gold',
  'Prism glass',
  'Gem smoke',
  'Pearl',
  'Neon',
  'Water',
  'Fluted glass',
  'Satin nickel',
  'Opal foil',
  'Polarizer',
  'Indigo glaze',
  'Flux lines',
  'Facet',
] as const;

export type SurfaceShaderPreset = (typeof SURFACE_SHADER_PRESETS)[number];

export interface SurfaceShaderParams {
  preset: string;
  speed: string;
  repetition: number; // 50..800 %
  contour: number; // 0..100 %
  distortion: number; // 0..100 %
  intensity: number; // 0..100 % (4th shader-specific parameter)
  angle: number; // -180..180 deg
  polish: number; // 0..100 %
  phase: number; // 0..360 deg
}

export interface SurfaceShaderOptions {
  opacity?: number;
  width?: number;
  height?: number;
  cornerRadiusPct?: number;
  isEllipse?: boolean;
  isText?: boolean;
  tMap?: THREE.Texture | null;
  tFieldMap?: THREE.DataTexture | null;
  alphaMap?: THREE.Texture | null;
  timeSec?: number;
}

export const SURFACE_SHADER_DEFAULTS: SurfaceShaderParams = {
  preset: 'Liquid holo',
  speed: '1×',
  repetition: 200,
  contour: 71,
  distortion: 7,
  intensity: 20,
  angle: 70,
  polish: 90,
  phase: 256,
};

export function resolveSurfaceShaderPresetIndex(preset: string): number {
  const idx = SURFACE_SHADER_PRESETS.indexOf(preset as SurfaceShaderPreset);
  return idx >= 0 ? idx : 0;
}

export function resolveSurfaceShaderSpeed(speed: string): number {
  if (speed === 'Still') return 0;
  if (speed === '0.5×') return 0.5;
  if (speed === '1.5×') return 1.5;
  if (speed === '2×') return 2.0;
  return 1.0;
}

const SURFACE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mvPos.xyz;
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SURFACE_FRAG = /* glsl */ `
  precision highp float;

  uniform int uPreset;
  uniform float uTime;
  uniform float uRepetition;
  uniform float uContour;
  uniform float uDistortion;
  uniform float uIntensity;
  uniform float uAngle;
  uniform float uPolish;
  uniform float uPhase;
  uniform float uOpacity;
  uniform vec2 uShapeSize;
  uniform float uCornerRadius;
  uniform float uIsEllipse;
  uniform float uIsText;
  uniform sampler2D tMap;
  uniform float uHasMap;
  uniform sampler2D tFieldMap;
  uniform float uHasFieldMap;
  uniform sampler2D uAlphaMap;
  uniform float uHasAlphaMap;
  uniform vec3 uLightDir;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;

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
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  vec3 spectrum(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  float sdRoundedBoxPx(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float sdEllipsePx(vec2 p, vec2 ab) {
    vec2 n = p / max(ab, vec2(1.0));
    return (length(n) - 1.0) * min(ab.x, ab.y);
  }

  float shapeSdfPx(vec2 p) {
    vec2 halfSize = max(uShapeSize * 0.5, vec2(2.0));
    if (uIsEllipse > 0.5) return sdEllipsePx(p, halfSize);
    float maxR = min(halfSize.x, halfSize.y);
    float r = max(clamp(uCornerRadius / 100.0, 0.0, 1.0) * maxR, min(6.0, maxR * 0.2));
    return sdRoundedBoxPx(p, halfSize, r);
  }

  void main() {
    float alpha = 1.0;
    if (uIsText > 0.5 && uHasMap > 0.5) {
      float rawA = texture2D(tMap, vUv).a;
      float w = max(0.02, fwidth(rawA) * 0.75);
      alpha = mix(rawA, smoothstep(0.5 - w, 0.5 + w, rawA), 0.55);
      if (alpha < 0.01) discard;
    }
    if (uHasAlphaMap > 0.5) {
      alpha *= texture2D(uAlphaMap, vUv).g;
      if (alpha < 0.01) discard;
    }

    float contourH = 0.5;
    vec2 n2D = vec2(0.0);
    if (uHasFieldMap > 0.5) {
      vec4 fieldSample = texture2D(tFieldMap, vUv);
      contourH = fieldSample.r;
      n2D = (fieldSample.ba - 0.5) * 2.0;
    } else {
      vec2 p = (vUv - 0.5) * uShapeSize;
      float d = shapeSdfPx(p);
      float maxBand = clamp(min(uShapeSize.x, uShapeSize.y) * 0.32, 10.0, 72.0);
      float t = clamp(-d / maxBand, 0.0, 1.0);
      float inv = 1.0 - t;
      contourH = sqrt(max(0.0, 1.0 - inv * inv));

      float eps = 1.5;
      float dR = shapeSdfPx(p + vec2(eps, 0.0));
      float dL = shapeSdfPx(p - vec2(eps, 0.0));
      float dU = shapeSdfPx(p + vec2(0.0, eps));
      float dD = shapeSdfPx(p - vec2(0.0, eps));
      float hR = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(-dR / maxBand, 0.0, 1.0), 2.0)));
      float hL = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(-dL / maxBand, 0.0, 1.0), 2.0)));
      float hU = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(-dU / maxBand, 0.0, 1.0), 2.0)));
      float hD = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(-dD / maxBand, 0.0, 1.0), 2.0)));
      n2D = vec2(hL - hR, hD - hU) * 1.4;
    }

    float rep = clamp(uRepetition / 100.0, 0.5, 8.0);
    float contourAmt = clamp(uContour / 100.0, 0.0, 1.0);
    float distAmt = clamp(uDistortion / 100.0, 0.0, 1.0);
    float customAmt = clamp(uIntensity / 100.0, 0.0, 1.0);
    float polishAmt = clamp(uPolish / 100.0, 0.0, 1.0);
    float angleRad = radians(uAngle);
    float phaseRad = radians(uPhase);

    mat2 rot = mat2(cos(angleRad), -sin(angleRad), sin(angleRad), cos(angleRad));
    vec2 aspectUv = (vUv - 0.5) * vec2(uShapeSize.x / max(uShapeSize.y, 1.0), 1.0);
    vec2 pRot = rot * aspectUv * rep * 2.2;

    float flow = fbm(pRot + vec2(uTime * 0.32 + phaseRad * 0.25, -uTime * 0.24));
    vec2 warpedP = pRot + (flow - 0.5) * (0.4 + distAmt * 3.2);
    float folds = sin(warpedP.x * 2.8 + flow * 4.5 + phaseRad + uTime * 0.85) * 0.5 + 0.5;
    float folds2 = cos(warpedP.y * 3.1 - flow * 3.8 + uTime * 0.65) * 0.5 + 0.5;

    vec3 N3D = normalize(vViewNormal);
    if (!gl_FrontFacing) N3D = -N3D;
    vec3 V = normalize(-vViewPos);
    vec2 flowGrad = vec2(folds - 0.5, folds2 - 0.5) * (0.25 + distAmt * 0.85);
    vec3 N = normalize(N3D + vec3(n2D * (contourAmt * 1.45) + flowGrad * 0.55, 0.0));

    vec3 L = normalize(mix(normalize(uLightDir), vec3(cos(angleRad) * 0.7, sin(angleRad) * 0.7, 0.7), 0.55));
    vec3 H = normalize(L + V);
    vec3 R = reflect(-V, N);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.5);
    float shininess = mix(12.0, 128.0, polishAmt);
    float spec = pow(max(dot(N, H), 0.0), shininess) * (0.35 + polishAmt * 0.95);
    float envBand = smoothstep(-0.4, 0.6, R.y * cos(angleRad) + R.x * sin(angleRad) + (folds - 0.5) * 0.7);

    vec3 col = vec3(0.5);

    if (uPreset == 0) {
      // Liquid holo
      vec3 baseChrome = mix(vec3(0.14, 0.16, 0.22), vec3(0.94, 0.96, 1.0), envBand);
      vec3 holo = spectrum(folds * 1.3 + R.x * 0.6 + fresnel * 0.9 + uTime * 0.18 + phaseRad * 0.16);
      col = mix(baseChrome, holo, 0.25 + customAmt * 0.72) + vec3(0.98, 0.99, 1.0) * spec * 0.55;
    } else if (uPreset == 1) {
      // Ruby
      vec3 deepRuby = vec3(0.22, 0.01, 0.05);
      vec3 brightRuby = mix(vec3(0.85, 0.12, 0.22), vec3(1.0, 0.06, 0.18), customAmt);
      col = mix(deepRuby, brightRuby, envBand * 0.75 + contourH * 0.35);
      col += vec3(1.0, 0.55, 0.65) * spec * 0.65 + fresnel * vec3(0.95, 0.2, 0.35) * 0.5;
    } else if (uPreset == 2) {
      // Black ice
      vec3 obsidian = mix(vec3(0.02, 0.03, 0.06), vec3(0.16, 0.22, 0.32), envBand);
      vec3 blueGlow = vec3(0.18, 0.62, 1.0) * (fresnel * 1.2 + (1.0 - contourH) * 0.45) * customAmt;
      col = obsidian + blueGlow + vec3(0.85, 0.94, 1.0) * spec * 0.65;
    } else if (uPreset == 3) {
      // Molten gold
      vec3 bronze = vec3(0.26, 0.14, 0.03);
      vec3 gold = mix(vec3(0.92, 0.76, 0.34), vec3(1.0, 0.72, 0.18), customAmt);
      col = mix(bronze, gold, envBand * 0.85 + folds * 0.2);
      col += vec3(1.0, 0.92, 0.65) * spec * 0.7;
    } else if (uPreset == 4) {
      // Prism glass
      vec3 glass = mix(vec3(0.76, 0.86, 0.98), vec3(0.98, 0.99, 1.0), envBand);
      vec3 prism = spectrum(fresnel * 1.6 + folds * 0.8 + contourH * 0.5 + phaseRad * 0.16);
      col = mix(glass, prism, (0.2 + fresnel * 0.75) * customAmt) + vec3(1.0) * spec * 0.75;
    } else if (uPreset == 5) {
      // Gem smoke
      float wisp = fbm(warpedP * 1.5 + vec2(uTime * 0.22));
      col = mix(vec3(0.05, 0.05, 0.08), vec3(0.42, 0.44, 0.52), wisp * customAmt + envBand * 0.35);
      col += vec3(0.85, 0.88, 0.95) * spec * 0.6;
    } else if (uPreset == 6) {
      // Pearl
      vec3 nacre = vec3(0.86, 0.88, 0.92);
      vec3 irid = spectrum(ndotv * 1.2 + folds * 0.45 + phaseRad * 0.16) * 0.35 + 0.65;
      col = mix(nacre, nacre * irid, customAmt) * (0.72 + 0.28 * envBand) + vec3(1.0) * spec * 0.55;
    } else if (uPreset == 7) {
      // Neon
      float edgeBand = pow(1.0 - contourH, 1.8) + fresnel * 0.8;
      vec3 neonCol = mix(vec3(0.1, 0.85, 1.0), vec3(0.95, 0.2, 1.0), folds);
      col = vec3(0.04, 0.05, 0.09) + neonCol * edgeBand * (0.6 + customAmt * 1.35) + vec3(1.0) * spec * 0.35;
    } else if (uPreset == 8) {
      // Water
      float caustic = pow(abs(sin(warpedP.x * 3.5 + warpedP.y * 2.5 + uTime * 1.4)), 4.0);
      vec3 aqua = mix(vec3(0.04, 0.32, 0.58), vec3(0.28, 0.84, 0.96), envBand * 0.7 + contourH * 0.3);
      col = aqua + vec3(0.65, 0.95, 1.0) * caustic * customAmt * 0.85 + vec3(1.0) * spec * 0.65;
    } else if (uPreset == 9) {
      // Fluted glass
      float flute = sin(pRot.x * 10.0 + phaseRad);
      float fluteBand = smoothstep(-0.8, 0.8, flute + (contourH - 0.5) * 0.6);
      col = mix(vec3(0.18, 0.24, 0.34), vec3(0.88, 0.94, 1.0), fluteBand * (0.5 + customAmt * 0.5));
      col += vec3(1.0) * pow(max(0.0, flute), 4.0) * polishAmt * 0.45 + spec * 0.4;
    } else if (uPreset == 10) {
      // Satin nickel
      float brush = noise2(vec2(pRot.x * 28.0, pRot.y * 2.5 + uTime * 0.1));
      vec3 nickel = mix(vec3(0.32, 0.33, 0.36), vec3(0.84, 0.85, 0.88), envBand * 0.7 + brush * customAmt * 0.35);
      col = nickel + vec3(0.96, 0.97, 1.0) * spec * 0.55;
    } else if (uPreset == 11) {
      // Opal foil
      float grating = sin(pRot.x * 7.5 + pRot.y * 3.0 + phaseRad + uTime * 0.5);
      vec3 foil = spectrum(grating * 0.45 + R.x * 0.5 + fresnel * 0.6);
      col = mix(vec3(0.78, 0.82, 0.88), foil, 0.35 + customAmt * 0.65) * (0.7 + 0.3 * envBand) + vec3(1.0) * spec * 0.6;
    } else if (uPreset == 12) {
      // Polarizer
      float pol = abs(sin((R.x - R.y) * 3.2 + contourH * 2.4 + phaseRad + uTime * 0.4));
      vec3 polCol = mix(vec3(0.04, 0.04, 0.09), vec3(0.45, 0.75, 1.0), pow(pol, 1.0 + customAmt * 2.5));
      col = polCol + spectrum(pol * 0.6 + 0.2) * 0.25 * customAmt + vec3(1.0) * spec * 0.65;
    } else if (uPreset == 13) {
      // Indigo glaze
      vec3 deepIndigo = vec3(0.05, 0.07, 0.26);
      vec3 cobalt = mix(vec3(0.18, 0.30, 0.78), vec3(0.28, 0.42, 0.98), customAmt);
      col = mix(deepIndigo, cobalt, envBand * 0.75 + contourH * 0.35) + vec3(0.92, 0.96, 1.0) * spec * 0.8;
    } else if (uPreset == 14) {
      // Flux lines
      float lines = abs(sin((contourH * 8.0 + folds * 2.5 - uTime * 0.9 + phaseRad)));
      float lineMask = 1.0 - smoothstep(0.08, 0.35, lines);
      vec3 fluxCol = mix(vec3(0.12, 0.45, 1.0), vec3(0.35, 0.95, 0.85), folds);
      col = vec3(0.06, 0.08, 0.14) + fluxCol * lineMask * (0.5 + customAmt * 0.9) + vec3(1.0) * spec * 0.45;
    } else {
      // Facet (15)
      vec2 cell = floor(pRot * 2.4);
      float facetTone = hash21(cell);
      float cut = mix(envBand, facetTone, 0.35 + customAmt * 0.55);
      col = mix(vec3(0.14, 0.18, 0.25), vec3(0.90, 0.95, 1.0), cut) + vec3(1.0) * spec * 0.75;
    }

    gl_FragColor = vec4(col, clamp(uOpacity, 0.0, 1.0) * alpha);
  }
`;

export function createSurfaceShaderMaterial(
  params: Partial<SurfaceShaderParams> = {},
  opts: SurfaceShaderOptions = {},
): THREE.ShaderMaterial {
  const preset = params.preset ?? SURFACE_SHADER_DEFAULTS.preset;
  const speed = params.speed ?? SURFACE_SHADER_DEFAULTS.speed;
  const repetition = params.repetition ?? SURFACE_SHADER_DEFAULTS.repetition;
  const contour = params.contour ?? SURFACE_SHADER_DEFAULTS.contour;
  const distortion = params.distortion ?? SURFACE_SHADER_DEFAULTS.distortion;
  const intensity = params.intensity ?? SURFACE_SHADER_DEFAULTS.intensity;
  const angle = params.angle ?? SURFACE_SHADER_DEFAULTS.angle;
  const polish = params.polish ?? SURFACE_SHADER_DEFAULTS.polish;
  const phase = params.phase ?? SURFACE_SHADER_DEFAULTS.phase;
  const speedMult = resolveSurfaceShaderSpeed(speed);

  const mat = new THREE.ShaderMaterial({
    vertexShader: SURFACE_VERT,
    fragmentShader: SURFACE_FRAG,
    uniforms: {
      uPreset: { value: resolveSurfaceShaderPresetIndex(preset) },
      uTime: { value: (opts.timeSec ?? 0) * speedMult },
      uRepetition: { value: repetition },
      uContour: { value: contour },
      uDistortion: { value: distortion },
      uIntensity: { value: intensity },
      uAngle: { value: angle },
      uPolish: { value: polish },
      uPhase: { value: phase },
      uOpacity: { value: opts.opacity ?? 1 },
      uShapeSize: { value: new THREE.Vector2(Math.max(4, opts.width ?? 200), Math.max(4, opts.height ?? 200)) },
      uCornerRadius: { value: opts.cornerRadiusPct ?? 0 },
      uIsEllipse: { value: opts.isEllipse ? 1.0 : 0.0 },
      uIsText: { value: opts.isText ? 1.0 : 0.0 },
      tMap: { value: opts.tMap ?? null },
      uHasMap: { value: opts.tMap ? 1.0 : 0.0 },
      tFieldMap: { value: opts.tFieldMap ?? null },
      uHasFieldMap: { value: opts.tFieldMap ? 1.0 : 0.0 },
      uAlphaMap: { value: opts.alphaMap ?? null },
      uHasAlphaMap: { value: opts.alphaMap ? 1.0 : 0.0 },
      uLightDir: { value: new THREE.Vector3(0.45, 0.72, 0.65).normalize() },
    },
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  mat.userData.isSurfaceShader = true;
  mat.userData.baseOpacityAt100 = 1;
  return mat;
}
