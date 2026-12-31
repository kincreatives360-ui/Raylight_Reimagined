import * as THREE from 'three';
import { normalizeBgHex } from '@/engine/shaders/backgrounds/types';
import type { LayerNode } from '@/model/project-document';
import { LOOK_PRESETS, useVideoGradeStore, type GradeLookId } from '@/stores/video-grade-store';

const SPECTRUM_PALETTES: Record<string, [string, string, string]> = {
  'Retro Pop': ['#FF5F6D', '#FFC371', '#38BDF8'],
  Sage: ['#14532D', '#4ADE80', '#D9F99D'],
  Blush: ['#9D174D', '#F472B6', '#FDE68A'],
  'Deep Space': ['#0F172A', '#4F46E5', '#22D3EE'],
  Electric: ['#1D4ED8', '#06B6D4', '#A3E635'],
  Ultraviolet: ['#3B0764', '#9333EA', '#F472B6'],
  Lagoon: ['#083344', '#0D9488', '#67E8F9'],
  Sunset: ['#7C2D12', '#F97316', '#FDE047'],
  'Pride Rainbow': ['#EF4444', '#22C55E', '#3B82F6'],
  Candy: ['#EC4899', '#A855F7', '#38BDF8'],
};

const SDF_SOFT_FIELD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Analytical SDF rounded-box / ellipse soft Gaussian field shader.
 * Renders completely smooth, artifact-free soft shadows & glows with ZERO bounding-box edges!
 */
const SDF_SOFT_FIELD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uQuadSize;
uniform vec2 uHalfBox;
uniform float uRadius;
uniform float uBlur;
uniform float uIsEllipse;
uniform float uIsRing;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSweepAngle;
uniform float uSweepStrength;

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdEllipseApprox(vec2 p, vec2 ab) {
  vec2 pn = p / max(vec2(1.0), ab);
  return (length(pn) - 1.0) * min(ab.x, ab.y);
}

void main() {
  vec2 p = (vUv - 0.5) * uQuadSize;
  float r = min(uRadius, min(uHalfBox.x, uHalfBox.y));
  float d = uIsEllipse > 0.5
    ? sdEllipseApprox(p, uHalfBox)
    : sdRoundedBox(p, uHalfBox, r);

  float sigma = max(1.0, uBlur * 0.55);
  float field;
  if (uIsRing > 0.5) {
    // Soft luminous rim/halo peaking around d = 0 and decaying smoothly outward
    field = exp(-abs(d) / sigma) * smoothstep(-sigma * 1.5, 0.0, d);
  } else {
    // Smooth error-function-like Gaussian drop shadow falloff
    field = 0.5 * (1.0 - tanh(d / (sigma * 1.25)));
  }

  // Optional animated Agent glow angular sweep
  if (uSweepStrength > 0.01) {
    float ang = atan(p.y, p.x);
    float sweep = 0.55 + 0.45 * cos(ang - uSweepAngle);
    field *= mix(1.0, sweep, uSweepStrength);
  }

  float alpha = clamp(field * uOpacity, 0.0, 1.0);
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

/**
 * Per-layer 16-tap Vogel-disk Layer Blur + Filters + Color Grade + Screen + Spectrum surface shader.
 * Renders on a padded quad when blurred so object edges feather smoothly with zero clipping boundary.
 */
const LAYER_SURFACE_FX_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uHasMap;
uniform vec3 uFillColor;
uniform float uOpacity;
uniform vec2 uQuadSize;
uniform vec2 uContentSize;
uniform float uCornerRadius;
uniform float uIsEllipse;
uniform float uIsPolygon;
uniform float uPolygonSides;
uniform float uBlurPx;
uniform float uBlurMode; // 0=Uniform, 1=Progressive, 2=Directional, 3=Radial
uniform float uBlurAngle;

// GPU Analytical SDF Feathered Mask (resolution-independent 4K crispness)
uniform float uMaskEnabled;
uniform float uMaskEllipse;
uniform float uMaskGrow;
uniform float uMaskFeather;
uniform float uMaskInvert;
uniform float uMaskOpacity;

// Filters & Color Grade
uniform float uBrightness;
uniform float uContrast;
uniform float uSaturate;
uniform float uHueRad;
uniform float uExposure;
uniform float uTemp;
uniform float uTint;

// Screen overlay (LCD/OLED/CRT/LED)
uniform float uScreenEnabled;
uniform float uPixelSize;
uniform float uScanlines;

// Spectrum overlay
uniform float uSpectrumAmt;
uniform float uSpectrumAngle;
uniform float uSpectrumRepeats;
uniform float uSpectrumOffset;
uniform vec3 uSpec0;
uniform vec3 uSpec1;
uniform vec3 uSpec2;
uniform float uBackdropAmount;

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdRegularPolygon(vec2 p, float radius, float sides) {
  float sector = 6.28318530718 / max(3.0, sides);
  float angle = atan(p.y, p.x);
  return cos(floor(0.5 + angle / sector) * sector - angle) * length(p) - radius;
}

vec4 sampleLayerAt(vec2 localPos) {
  vec2 halfC = uContentSize * 0.5;
  float r = min(uCornerRadius, min(halfC.x, halfC.y));
  float d = uIsEllipse > 0.5
    ? (length(localPos / max(vec2(1.0), halfC)) - 1.0) * min(halfC.x, halfC.y)
    : uIsPolygon > 0.5
      ? sdRegularPolygon(localPos, min(halfC.x, halfC.y), uPolygonSides)
      : sdRoundedBox(localPos, halfC, r);
  float edgeAlpha = 1.0 - smoothstep(-0.75, 0.75, d);
  if (edgeAlpha <= 0.001) return vec4(0.0);

  vec2 uv = (localPos / max(vec2(1.0), uContentSize)) + 0.5;
  vec4 tex = uHasMap > 0.5 ? texture2D(tMap, clamp(uv, 0.001, 0.999)) : vec4(uFillColor, 1.0);
  return vec4(tex.rgb, tex.a * edgeAlpha);
}

void main() {
  vec2 localPos = (vUv - 0.5) * uQuadSize;
  vec4 col;

  if (uBlurPx < 0.25) {
    col = sampleLayerAt(localPos);
  } else {
    float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
    float effectiveBlur = uBlurPx;
    vec2 blurDir = vec2(cos(uBlurAngle), sin(uBlurAngle));

    if (uBlurMode > 0.5 && uBlurMode < 1.5) {
      // Progressive gradient blur along uBlurAngle
      vec2 normUv = localPos / max(vec2(1.0), uContentSize);
      float ramp = clamp(dot(normUv, blurDir) + 0.5, 0.0, 1.0);
      effectiveBlur = uBlurPx * smoothstep(0.05, 0.95, ramp);
    } else if (uBlurMode > 2.5) {
      // Radial blur increasing from center to edges
      vec2 normUv = localPos / max(vec2(1.0), uContentSize * 0.5);
      effectiveBlur = uBlurPx * clamp(length(normUv), 0.0, 1.0);
    }

    if (effectiveBlur < 0.25) {
      col = sampleLayerAt(localPos);
    } else {
      vec4 acc = vec4(0.0);
      float totalW = 0.0;
      if (uBlurMode > 1.5 && uBlurMode < 2.5) {
        // Directional 16-tap linear streak blur along uBlurAngle
        float jitter = (ign(gl_FragCoord.xy) - 0.5) / 8.0;
        for (int i = 0; i < 16; i++) {
          float t = ((float(i) + 0.5) / 16.0 - 0.5) * 2.0 + jitter;
          float w = exp(-2.2 * t * t);
          vec4 s = sampleLayerAt(localPos + blurDir * (t * effectiveBlur));
          acc += vec4(s.rgb * s.a, s.a) * w;
          totalW += w;
        }
      } else {
        // Uniform / Progressive / Radial 16-tap IGN-rotated Vogel disk
        for (int i = 0; i < 16; i++) {
          float fi = float(i);
          float rad = sqrt((fi + 0.5) / 16.0) * effectiveBlur;
          float theta = fi * 2.39996323 + angleOffset;
          float w = exp(-1.6 * (fi / 16.0));
          vec4 s = sampleLayerAt(localPos + vec2(cos(theta), sin(theta)) * rad);
          acc += vec4(s.rgb * s.a, s.a) * w;
          totalW += w;
        }
      }
      float outA = acc.a / max(0.0001, totalW);
      col = vec4(outA > 0.0005 ? (acc.rgb / max(0.0001, acc.a)) : vec3(0.0), outA);
    }
  }

  // GPU Analytical SDF Feathered Layer Mask (zero 256x256 Canvas2D pixelation)
  if (uMaskEnabled > 0.5) {
    vec2 halfM = max(vec2(2.0), uContentSize * 0.5 + vec2(uMaskGrow));
    float md = uMaskEllipse > 0.5
      ? (length(localPos / halfM) - 1.0) * min(halfM.x, halfM.y)
      : sdRoundedBox(localPos, halfM, min(uCornerRadius, min(halfM.x, halfM.y)));
    float feather = max(0.75, uMaskFeather);
    float mAlpha = 1.0 - smoothstep(-feather, feather, md);
    if (uMaskInvert > 0.5) mAlpha = 1.0 - mAlpha;
    col.a *= mix(1.0 - uMaskOpacity, 1.0, mAlpha);
  }

  if (col.a < 0.002) discard;

  // Exposure + Brightness + Contrast + Temp/Tint + Saturation + Hue rotate
  vec3 rgb = col.rgb * pow(2.0, uExposure) * uBrightness;
  rgb = (rgb - 0.5) * uContrast + 0.5;
  rgb.r += uTemp * 0.18;
  rgb.b -= uTemp * 0.18;
  rgb.g += uTint * 0.12;
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(vec3(lum), rgb, uSaturate);
  if (abs(uHueRad) > 0.001) {
    float c = cos(uHueRad), s = sin(uHueRad);
    vec3 k = vec3(0.57735);
    rgb = rgb * c + cross(k, rgb) * s + k * dot(k, rgb) * (1.0 - c);
  }

  // Spectrum iridescent gradient overlay
  if (uSpectrumAmt > 0.001) {
    vec2 contentUv = (localPos / max(vec2(1.0), uContentSize)) + 0.5;
    vec2 dir = vec2(cos(uSpectrumAngle), sin(uSpectrumAngle));
    float t = fract(dot(contentUv - 0.5, dir) * uSpectrumRepeats + 0.5 + uSpectrumOffset);
    vec3 spec = t < 0.5
      ? mix(uSpec0, uSpec1, t * 2.0)
      : mix(uSpec1, uSpec2, (t - 0.5) * 2.0);
    rgb = mix(rgb, spec, uSpectrumAmt);
  }

  // Screen (LCD/OLED/CRT/LED) pixel grid & scanlines
  if (uScreenEnabled > 0.5) {
    float px = max(2.0, uPixelSize);
    vec2 cell = fract((localPos + uContentSize * 0.5) / px);
    float scan = 1.0 - uScanlines * 0.45 * smoothstep(0.65, 0.95, cell.y);
    float sub = 0.85 + 0.15 * smoothstep(0.0, 0.2, cell.x) * (1.0 - smoothstep(0.8, 1.0, cell.x));
    rgb *= scan * sub;
  }

  // Frosted-glass tint remains active when other surface effects share this shader.
  rgb = mix(rgb, vec3(1.0), uBackdropAmount);

  gl_FragColor = vec4(clamp(rgb, 0.0, 2.0), col.a * uOpacity);
}
`;

function createSoftFieldMesh(opts: {
  w: number;
  h: number;
  cornerRadius: number;
  isEllipse: boolean;
  blur: number;
  spread: number;
  colorHex: string;
  opacity: number;
  isRing?: boolean;
  additive?: boolean;
  sweepAngle?: number;
  sweepStrength?: number;
}): THREE.Mesh {
  const blur = Math.max(2, opts.blur);
  const pad = blur * 2.6 + Math.max(0, opts.spread) * 2 + 12;
  const quadW = opts.w + pad * 2;
  const quadH = opts.h + pad * 2;

  const geom = new THREE.PlaneGeometry(quadW, quadH);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SDF_SOFT_FIELD_VERT,
    fragmentShader: SDF_SOFT_FIELD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uQuadSize: { value: new THREE.Vector2(quadW, quadH) },
      uHalfBox: {
        value: new THREE.Vector2(
          Math.max(2, opts.w * 0.5 + opts.spread),
          Math.max(2, opts.h * 0.5 + opts.spread),
        ),
      },
      uRadius: { value: Math.max(0, opts.cornerRadius + opts.spread * 0.5) },
      uBlur: { value: blur },
      uIsEllipse: { value: opts.isEllipse ? 1 : 0 },
      uIsRing: { value: opts.isRing ? 1 : 0 },
      uColor: { value: new THREE.Color(normalizeBgHex(opts.colorHex)) },
      uOpacity: { value: opts.opacity },
      uSweepAngle: { value: opts.sweepAngle ?? 0 },
      uSweepStrength: { value: opts.sweepStrength ?? 0 },
    },
  });

  return new THREE.Mesh(geom, mat);
}

/**
 * Applies Warp (Bulge/Ripple/Bend/Curl) or Fabric cloth vertex displacement to a 2D mesh.
 */
function applyVertexDeformation(
  mesh: THREE.Mesh,
  layer: LayerNode,
  quadW: number,
  quadH: number,
  contentW: number,
  contentH: number,
  timeSec: number,
): void {
  const warpFx = layer.layerEffects.find((fx) => fx.effectId === 'Warp' && fx.visible);
  const fabricFx = layer.layerEffects.find((fx) => fx.effectId === 'Fabric' && fx.visible);
  if (!warpFx && !fabricFx) return;

  // Replace simple 1x1 plane with subdivided 24x24 grid for smooth vertex deformation
  mesh.geometry.dispose();
  const geom = new THREE.PlaneGeometry(quadW, quadH, 24, 24);
  const pos = geom.attributes.position;
  const halfW = Math.max(1, contentW * 0.5);
  const halfH = Math.max(1, contentH * 0.5);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / halfW;
    const ny = y / halfH;

    if (warpFx) {
      const mode = String(warpFx.params.mode ?? 'Bulge');
      const force = Number(warpFx.params.amount ?? 50) / 100;
      const size = Math.max(0.1, Number(warpFx.params.size ?? 39) / 50);
      const r = Math.hypot(nx, ny);
      if (mode === 'Bulge') {
        const lift = Math.exp(-(r * r) / (size * size)) * force * Math.min(contentW, contentH) * 0.22;
        z += lift;
      } else if (mode === 'Ripple') {
        z += Math.sin(r * 10.0 / size - timeSec * 2.5) * force * 24;
      } else if (mode === 'Bend') {
        z += nx * nx * force * 65;
      } else {
        // Curl
        const angle = nx * force * 1.1;
        z += Math.sin(angle) * halfW * 0.35;
      }
    }

    if (fabricFx) {
      const folds = Number(fabricFx.params.folds ?? 6);
      const depth = Number(fabricFx.params.depth ?? 30) / 100;
      const wind = Number(fabricFx.params.wind ?? 25) / 100;
      const speed = Number(fabricFx.params.speed ?? 1);
      const wave =
        Math.sin(nx * folds + timeSec * speed * 2.2) * Math.cos(ny * folds * 0.6 + timeSec * speed) *
        (depth * 28 + wind * 18);
      z += wave;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  mesh.geometry = geom;
}

/**
 * Shared Per-Layer Effects applier for ShapeActor, MediaActor, and TextActor.
 * Implements all 15 Raylight per-layer effects cleanly with zero bounding-box blur edges.
 */
export function applyPerLayerEffects(
  group: THREE.Group,
  primaryMesh: THREE.Mesh,
  layer: LayerNode,
  opts: {
    width: number;
    height: number;
    texture?: THREE.Texture | null;
    fillHex?: string;
    isEllipse?: boolean;
    timeSec?: number;
  },
): void {
  const visibleFx = layer.layerEffects.filter((fx) => fx.visible);
  const hasGpuMask = Boolean(layer.mask.enabled && layer.mask.visible);
  if (visibleFx.length === 0 && !hasGpuMask) return;

  const { width: w, height: h, texture = null, fillHex = layer.fill.color, isEllipse = false, timeSec = 0 } = opts;
  const layerOpacity = layer.opacity / 100;
  const depthZ = Math.max(0, layer.transform.depth) * 0.5;

  // 1. Soft GPU-Feathered Drop Shadow (zero hard edge)
  const shadowFx = visibleFx.find((fx) => fx.effectId === 'Shadow');
  if (shadowFx) {
    const sOpacity = Math.min(1, Math.max(0, Number(shadowFx.params.opacity ?? 45) / 100)) * layerOpacity;
    const shadowMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(shadowFx.params.blur ?? 24),
      spread: Number(shadowFx.params.spread ?? 0),
      colorHex: String(shadowFx.params.color ?? '000000'),
      opacity: sOpacity,
    });
    shadowMesh.position.set(
      Number(shadowFx.params.x ?? 0),
      -Number(shadowFx.params.y ?? 8),
      -(depthZ + 4),
    );
    group.add(shadowMesh);
  }

  // 2. Soft GPU-Feathered Glow / Bloom / Agent glow (expanded additive halo, zero box edge)
  const glowFx = visibleFx.find((fx) => fx.effectId === 'Glow');
  if (glowFx) {
    const glowMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(glowFx.params.blur ?? glowFx.params.radius ?? 64),
      spread: 2,
      colorHex: String(glowFx.params.color ?? '1651FD'),
      opacity: Math.min(1, Number(glowFx.params.intensity ?? 1) * 0.65) * layerOpacity,
      isRing: String(glowFx.params.mode ?? 'Edge') === 'Edge',
      additive: String(glowFx.params.blend ?? 'Add') === 'Add',
    });
    glowMesh.position.set(0, 0, -(depthZ + 2));
    group.add(glowMesh);
  }

  const bloomFx = visibleFx.find((fx) => fx.effectId === 'Bloom');
  if (bloomFx) {
    const bloomMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Math.min(220, Number(bloomFx.params.radius ?? 120) * 0.65),
      spread: 6,
      colorHex: String(bloomFx.params.color ?? 'FFFFFF'),
      opacity: Math.min(1, Number(bloomFx.params.intensity ?? 1) * 0.5) * layerOpacity,
      additive: true,
    });
    bloomMesh.position.set(0, 0, -(depthZ + 3));
    group.add(bloomMesh);
  }

  const agentGlowFx = visibleFx.find((fx) => fx.effectId === 'Agent glow');
  if (agentGlowFx) {
    const speed = Number(agentGlowFx.params.speed ?? 1);
    const agMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(agentGlowFx.params.spread ?? 40) * 1.4,
      spread: 4,
      colorHex: String(agentGlowFx.params.color ?? '0085F1'),
      opacity: Math.min(1, (Number(agentGlowFx.params.intensity ?? 100) / 100) * 0.85) * layerOpacity,
      isRing: true,
      additive: true,
      sweepAngle: timeSec * speed * 2.4,
      sweepStrength: 0.85,
    });
    agMesh.position.set(0, 0, -(depthZ + 2.5));
    agMesh.userData.fxAnim = { kind: 'agentGlow', speed };
    group.add(agMesh);
  }

  // 3. Surface Shader Effects (Layer blur, Filters, Color grade, Screen, Spectrum)
  const blurFx = visibleFx.find((fx) => fx.effectId === 'Layer blur');
  const filtersFx = visibleFx.find((fx) => fx.effectId === 'Filters' || fx.effectId === 'Backdrop filters');
  const gradeFx = useVideoGradeStore.getState().bypassGrade
    ? undefined
    : visibleFx.find((fx) => fx.effectId === 'Color grade');
  const screenFx = visibleFx.find((fx) => fx.effectId === 'Screen');
  const spectrumFx = visibleFx.find((fx) => fx.effectId === 'Spectrum');
  const backdropBlurFx = visibleFx.find((fx) => fx.effectId === 'Backdrop blur');
  let activeQuadW = w;
  let activeQuadH = h;

  if (blurFx || filtersFx || gradeFx || screenFx || spectrumFx || backdropBlurFx || hasGpuMask) {
    const blurPx = blurFx ? Number(blurFx.params.radius ?? 16) : 0;
    const blurModeStr = blurFx ? String(blurFx.params.mode ?? 'Uniform') : 'Uniform';
    const blurMode =
      blurModeStr === 'Progressive' ? 1 : blurModeStr === 'Directional' ? 2 : blurModeStr === 'Radial' ? 3 : 0;
    const blurAngleRad = blurFx ? THREE.MathUtils.degToRad(Number(blurFx.params.angle ?? 0)) : 0;
    const maskPad = hasGpuMask ? Math.max(0, layer.mask.grow) + Math.max(0, layer.mask.feather) : 0;
    const pad = blurPx > 0.25 ? blurPx * 2.5 + 8 + maskPad : maskPad;
    const quadW = w + pad * 2;
    const quadH = h + pad * 2;
    activeQuadW = quadW;
    activeQuadH = quadH;

    const lookId = gradeFx ? (String(gradeFx.params.look ?? 'None') as GradeLookId) : 'None';
    const lookPreset = LOOK_PRESETS[lookId];
    const exposure = (gradeFx ? Number(gradeFx.params.exposure ?? 0) : 0) + (lookPreset?.exposure ?? 0);
    const brightness = filtersFx ? Number(filtersFx.params.brightness ?? 100) / 100 : 1;
    const contrast =
      (filtersFx ? Number(filtersFx.params.contrast ?? 100) / 100 : 1) *
      (gradeFx ? Number(gradeFx.params.contrast ?? 100) / 100 : 1) *
      ((lookPreset?.contrast ?? 100) / 100);
    const saturate =
      (filtersFx ? Number(filtersFx.params.saturate ?? 100) / 100 : 1) *
      (gradeFx ? Number(gradeFx.params.saturation ?? 100) / 100 : 1) *
      ((lookPreset?.saturation ?? 100) / 100);
    const hueRad = filtersFx ? THREE.MathUtils.degToRad(Number(filtersFx.params.hueRotate ?? 0)) : 0;
    const temp = ((gradeFx ? Number(gradeFx.params.temp ?? 0) : 0) + (lookPreset?.temp ?? 0)) / 100;
    const tint = ((gradeFx ? Number(gradeFx.params.tint ?? 0) : 0) + (lookPreset?.tint ?? 0)) / 100;

    const specKey = spectrumFx ? String(spectrumFx.params.preset ?? 'Retro Pop') : 'Retro Pop';
    const [sc0, sc1, sc2] = SPECTRUM_PALETTES[specKey] ?? SPECTRUM_PALETTES['Retro Pop'];
    const specFlow = spectrumFx ? Number(spectrumFx.params.flow ?? 0) * timeSec : 0;

    const surfaceMat = new THREE.ShaderMaterial({
      vertexShader: SDF_SOFT_FIELD_VERT,
      fragmentShader: LAYER_SURFACE_FX_FRAG,
      transparent: true,
      depthWrite: blurPx < 0.25 && layerOpacity >= 1,
      side: THREE.DoubleSide,
      uniforms: {
        tMap: { value: texture },
        uHasMap: { value: texture ? 1 : 0 },
        uFillColor: { value: new THREE.Color(normalizeBgHex(fillHex)) },
        uOpacity: { value: layerOpacity * (layer.type === 'rectangle' || layer.type === 'ellipse' || layer.type === 'polygon' ? (layer.fill.enabled ? layer.fill.opacity / 100 : 0) : 1) },
        uQuadSize: { value: new THREE.Vector2(quadW, quadH) },
        uContentSize: { value: new THREE.Vector2(w, h) },
        uCornerRadius: { value: layer.cornerRadius },
        uIsEllipse: { value: isEllipse ? 1 : 0 },
        uIsPolygon: { value: layer.type === 'polygon' ? 1 : 0 },
        uPolygonSides: { value: Math.max(3, layer.polygonSides ?? 3) },
        uBlurPx: { value: blurPx },
        uBlurMode: { value: blurMode },
        uBlurAngle: { value: blurAngleRad },
        uMaskEnabled: { value: hasGpuMask ? 1 : 0 },
        uMaskEllipse: { value: layer.mask.shape === 'ellipse' ? 1 : 0 },
        uMaskGrow: { value: layer.mask.grow },
        uMaskFeather: { value: layer.mask.feather },
        uMaskInvert: { value: layer.mask.invert ? 1 : 0 },
        uMaskOpacity: { value: Math.min(1, Math.max(0, layer.mask.opacity / 100)) },
        uBrightness: { value: brightness },
        uContrast: { value: contrast },
        uSaturate: { value: saturate },
        uHueRad: { value: hueRad },
        uExposure: { value: exposure },
        uTemp: { value: temp },
        uTint: { value: tint },
        uScreenEnabled: { value: screenFx ? 1 : 0 },
        uPixelSize: { value: screenFx ? Number(screenFx.params.pixelSize ?? 4) : 4 },
        uScanlines: { value: screenFx ? Number(screenFx.params.scanlines ?? 40) / 100 : 0 },
        uSpectrumAmt: { value: spectrumFx ? Number(spectrumFx.params.amount ?? 100) / 100 : 0 },
        uSpectrumAngle: { value: spectrumFx ? THREE.MathUtils.degToRad(Number(spectrumFx.params.angle ?? 0)) : 0 },
        uSpectrumRepeats: { value: spectrumFx ? Number(spectrumFx.params.repeats ?? 0.6) : 1 },
        uSpectrumOffset: { value: (spectrumFx ? Number(spectrumFx.params.offset ?? 0) / 100 : 0) + specFlow },
        uSpec0: { value: new THREE.Color(sc0) },
        uSpec1: { value: new THREE.Color(sc1) },
        uSpec2: { value: new THREE.Color(sc2) },
        uBackdropAmount: { value: backdropBlurFx ? Math.min(0.4, Number(backdropBlurFx.params.radius ?? 24) / 160) : 0 },
      },
    });

    if (pad > 0) {
      primaryMesh.geometry.dispose();
      primaryMesh.geometry = new THREE.PlaneGeometry(quadW, quadH);
    }
    if (Array.isArray(primaryMesh.material)) {
      primaryMesh.material.forEach((m) => m.dispose());
    } else {
      primaryMesh.material.dispose();
    }
    primaryMesh.material = surfaceMat;
    if (spectrumFx) {
      primaryMesh.userData.fxAnim = {
        kind: 'spectrum',
        baseOffset: Number(spectrumFx.params.offset ?? 0) / 100,
        flow: Number(spectrumFx.params.flow ?? 0),
      };
    }
  }

  // 4. Warp & Fabric smooth vertex deformation
  applyVertexDeformation(primaryMesh, layer, activeQuadW, activeQuadH, w, h, timeSec);

  // 5. Trails (multi-echo decaying trail meshes)
  const trailsFx = visibleFx.find((fx) => fx.effectId === 'Trails');
  if (trailsFx) {
    const count = Math.min(16, Math.max(1, Math.round(Number(trailsFx.params.count ?? 6))));
    const decay = Math.min(0.98, Math.max(0.1, Number(trailsFx.params.decay ?? 80) / 100));
    const offsetPx = Number(trailsFx.params.offset ?? 12);
    const isColorSplit = String(trailsFx.params.look ?? '') === 'Color split';
    const splitColors = ['#ef4444', '#22c55e', '#3b82f6'];

    for (let i = 1; i <= count; i++) {
      const alpha = Math.pow(decay, i) * 0.45 * layerOpacity;
      if (alpha < 0.02) break;
      const echoMat = new THREE.MeshBasicMaterial({
        map: texture ?? null,
        color: isColorSplit
          ? new THREE.Color(splitColors[(i - 1) % 3])
          : texture
            ? new THREE.Color('#ffffff')
            : new THREE.Color(normalizeBgHex(fillHex)),
        transparent: true,
        opacity: alpha,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const echo = new THREE.Mesh(primaryMesh.geometry, echoMat);
      echo.position.set(-offsetPx * i, 0, -(depthZ + 1 + i * 0.5));
      group.add(echo);
    }
  }
}
