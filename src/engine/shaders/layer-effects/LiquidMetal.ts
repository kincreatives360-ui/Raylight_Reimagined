import * as THREE from 'three';

export interface LiquidMetalParams {
  colorTint: string; // Hex color (default 'FFFFFF')
  speed: number; // 0..5 (default 1)
  repetition: number; // 1..10 (default 2)
  contour: number; // 0..1 (default 0.4)
  distortion: number; // 0..1 (default 0.07)
  softness: number; // 0..1 (default 0.1)
  angle: number; // -360..360 deg (default 70)
  shiftRed: number; // -1..1 (default 0.3)
  shiftBlue: number; // -1..1 (default 0.3)
  scale: number; // 0.1..4 (default 1)
}

export interface LiquidMetalOptions {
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

export const LIQUID_METAL_DEFAULTS: LiquidMetalParams = {
  colorTint: 'FFFFFF',
  speed: 1,
  repetition: 2,
  contour: 0.4,
  distortion: 0.07,
  softness: 0.1,
  angle: 70,
  shiftRed: 0.3,
  shiftBlue: 0.3,
  scale: 1,
};

const LIQUID_METAL_VERT = /* glsl */ `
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

/**
 * Exact Paper Design (`paper-design/shaders` -> `liquid-metal.ts`) fragment shader
 * adapted for 3D WebGL2 Text & Shape layers with SDF contour field + 3D view-angle shading.
 */
const LIQUID_METAL_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uColorTint;
  uniform float uRepetition;
  uniform float uSoftness;
  uniform float uShiftRed;
  uniform float uShiftBlue;
  uniform float uDistortion;
  uniform float uContour;
  uniform float uAngle;
  uniform float uScale;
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

  #define PI 3.14159265358979323846

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289_2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289_2(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  vec2 rotate2(vec2 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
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

  float getColorChanges(float c1, float c2, float stripe_p, vec3 w, float blur, float bump, float tint) {
    float ch = mix(c2, c1, smoothstep(0.0, 2.0 * blur, stripe_p));

    float border = w.x;
    ch = mix(ch, c2, smoothstep(border, border + 2.0 * blur, stripe_p));

    bump = smoothstep(0.2, 0.8, bump);
    border = w.x + 0.4 * (1.0 - bump) * w.y;
    ch = mix(ch, c1, smoothstep(border, border + 2.0 * blur, stripe_p));

    border = w.x + 0.5 * (1.0 - bump) * w.y;
    ch = mix(ch, c2, smoothstep(border, border + 2.0 * blur, stripe_p));

    border = w.x + w.y;
    ch = mix(ch, c1, smoothstep(border, border + 2.0 * blur, stripe_p));

    float gradient_t = (stripe_p - w.x - w.y) / max(0.0001, w.z);
    float gradient = mix(c1, c2, smoothstep(0.0, 1.0, gradient_t));
    ch = mix(ch, gradient, smoothstep(border, border + 0.5 * blur, stripe_p));

    // Tint color applied with color burn blending
    ch = 1.0 - min(1.0, (1.0 - ch) / max(tint, 0.0001));
    return ch;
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

    const float firstFrameOffset = 2.8;
    float t = 0.3 * (uTime + firstFrameOffset);

    vec2 uv = (vec2(vUv.x, 1.0 - vUv.y) - 0.5) / max(0.1, uScale) + 0.5;
    float cycleWidth = max(1.0, uRepetition);

    // Compute normalized edge gradient [0 at center -> 1 at outer border]
    float edge = 0.0;
    if (uHasFieldMap > 0.5) {
      float contourH = texture2D(tFieldMap, vUv).r;
      edge = pow(clamp(1.0 - contourH, 0.0, 1.0), 1.6);
      edge *= mix(0.0, 1.0, smoothstep(0.0, 0.4, uContour));
    } else {
      vec2 p = (vUv - 0.5) * uShapeSize;
      float d = shapeSdfPx(p);
      float band = clamp(min(uShapeSize.x, uShapeSize.y) * 0.35, 12.0, 90.0);
      float contourH = clamp(-d / band, 0.0, 1.0);
      edge = pow(1.0 - contourH, 1.6);
      edge *= mix(0.0, 1.0, smoothstep(0.0, 0.4, uContour));
    }

    // 3D view-angle contribution so 3D camera orbit & layer tilt shift metallic reflections
    vec3 N3D = normalize(vViewNormal);
    if (!gl_FrontFacing) N3D = -N3D;
    vec3 V = normalize(-vViewPos);
    vec3 R = reflect(-V, N3D);

    vec2 rotatedUV = rotate2(uv - 0.5, (-uAngle + 70.0) * PI / 180.0) + 0.5;
    float diagBLtoTR = rotatedUV.x - rotatedUV.y;
    float diagTLtoBR = rotatedUV.x + rotatedUV.y;

    vec3 color1 = vec3(0.98, 0.98, 1.0);
    vec3 color2 = vec3(0.1, 0.1, 0.1 + 0.1 * smoothstep(0.7, 1.3, diagTLtoBR));

    vec2 grad_uv = uv - 0.5;
    float dist = length(grad_uv + vec2(0.0, 0.2 * diagBLtoTR));
    grad_uv = rotate2(grad_uv, (0.25 - 0.2 * diagBLtoTR) * PI);
    float direction = grad_uv.x + (R.x * 0.15 + R.y * 0.1);

    float bump = 1.0 - pow(1.8 * dist, 1.2);
    bump *= pow(max(0.001, uv.y), 0.3);

    float thin_strip_1_ratio = 0.12 / cycleWidth * (1.0 - 0.4 * bump);
    float thin_strip_2_ratio = 0.07 / cycleWidth * (1.0 + 0.4 * bump);
    float wide_strip_ratio = 1.0 - thin_strip_1_ratio - thin_strip_2_ratio;

    float thin_strip_1_width = cycleWidth * thin_strip_1_ratio;
    float thin_strip_2_width = cycleWidth * thin_strip_2_ratio;

    float noise = snoise(uv - t);
    edge += (1.0 - edge) * uDistortion * noise;

    direction += diagBLtoTR;
    direction -= 2.0 * noise * diagBLtoTR * (smoothstep(0.0, 1.0, edge) * (1.0 - smoothstep(0.0, 1.0, edge)));
    direction *= mix(1.0, 1.0 - edge, smoothstep(0.5, 1.0, uContour));
    direction -= 1.7 * edge * smoothstep(0.5, 1.0, uContour);
    direction += 0.2 * pow(uContour, 4.0) * (1.0 - smoothstep(0.0, 1.0, edge));

    bump *= clamp(pow(max(0.001, uv.y), 0.1), 0.3, 1.0);
    direction *= (0.1 + (1.1 - edge) * bump);
    direction *= (0.4 + 0.6 * (1.0 - smoothstep(0.5, 1.0, edge)));
    direction += 0.18 * (smoothstep(0.1, 0.2, uv.y) * (1.0 - smoothstep(0.2, 0.4, uv.y)));
    direction += 0.03 * (smoothstep(0.1, 0.2, 1.0 - uv.y) * (1.0 - smoothstep(0.2, 0.4, 1.0 - uv.y)));
    direction *= (0.5 + 0.5 * pow(max(0.0, uv.y), 2.0));
    direction *= cycleWidth;
    direction -= t;

    float colorDispersion = clamp(1.0 - bump, 0.0, 1.0);
    float dispersionRed = colorDispersion + 0.03 * bump * noise +
      5.0 * (smoothstep(-0.1, 0.2, uv.y) * (1.0 - smoothstep(0.1, 0.5, uv.y))) *
            (smoothstep(0.4, 0.6, bump) * (1.0 - smoothstep(0.4, 1.0, bump))) - diagBLtoTR;
    float dispersionBlue = colorDispersion * 1.3 +
      (smoothstep(0.0, 0.4, uv.y) * (1.0 - smoothstep(0.1, 0.8, uv.y))) *
      (smoothstep(0.4, 0.6, bump) * (1.0 - smoothstep(0.4, 0.8, bump))) - 0.2 * edge;

    dispersionRed *= (uShiftRed / 20.0);
    dispersionBlue *= (uShiftBlue / 20.0);

    float softness = 0.05 * max(0.0, uSoftness);
    float blur = softness + 0.12 * smoothstep(1.0, 10.0, uRepetition) * smoothstep(0.0, 1.0, edge);
    float rExtraBlur = softness * (0.05 + 0.1 * (uShiftRed / 20.0) * bump);
    float gExtraBlur = softness * 0.05 / max(0.001, abs(1.0 - diagBLtoTR));

    vec3 w = vec3(thin_strip_1_width, thin_strip_2_width, wide_strip_ratio);
    w.y -= 0.02 * smoothstep(0.0, 1.0, edge + bump);

    float stripe_r = fract(direction + dispersionRed);
    float r = getColorChanges(color1.r, color2.r, stripe_r, w, blur + fwidth(stripe_r) + rExtraBlur, bump, uColorTint.r);
    float stripe_g = fract(direction);
    float g = getColorChanges(color1.g, color2.g, stripe_g, w, blur + fwidth(stripe_g) + gExtraBlur, bump, uColorTint.g);
    float stripe_b = fract(direction - dispersionBlue);
    float b = getColorChanges(color1.b, color2.b, stripe_b, w, blur + fwidth(stripe_b), bump, uColorTint.b);

    vec3 col = vec3(r, g, b);
    // Subtle 3D scene specular accent
    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N3D, H), 0.0), 64.0) * 0.12;
    col = clamp(col + vec3(spec), 0.0, 1.0);

    gl_FragColor = vec4(col, clamp(uOpacity, 0.0, 1.0) * alpha);
  }
`;

export function createLiquidMetalMaterial(
  params: Partial<LiquidMetalParams> = {},
  opts: LiquidMetalOptions = {},
): THREE.ShaderMaterial {
  const colorTintHex = String(params.colorTint ?? LIQUID_METAL_DEFAULTS.colorTint).replace(/^#/, '');
  const speed = params.speed ?? LIQUID_METAL_DEFAULTS.speed;
  const repetition = params.repetition ?? LIQUID_METAL_DEFAULTS.repetition;
  const contour = params.contour ?? LIQUID_METAL_DEFAULTS.contour;
  const distortion = params.distortion ?? LIQUID_METAL_DEFAULTS.distortion;
  const softness = params.softness ?? LIQUID_METAL_DEFAULTS.softness;
  const angle = params.angle ?? LIQUID_METAL_DEFAULTS.angle;
  const shiftRed = params.shiftRed ?? LIQUID_METAL_DEFAULTS.shiftRed;
  const shiftBlue = params.shiftBlue ?? LIQUID_METAL_DEFAULTS.shiftBlue;
  const scale = params.scale ?? LIQUID_METAL_DEFAULTS.scale;

  const mat = new THREE.ShaderMaterial({
    vertexShader: LIQUID_METAL_VERT,
    fragmentShader: LIQUID_METAL_FRAG,
    uniforms: {
      uTime: { value: (opts.timeSec ?? 0) * speed },
      uColorTint: { value: new THREE.Color(`#${colorTintHex || 'FFFFFF'}`) },
      uRepetition: { value: repetition },
      uSoftness: { value: softness },
      uShiftRed: { value: shiftRed },
      uShiftBlue: { value: shiftBlue },
      uDistortion: { value: distortion },
      uContour: { value: contour },
      uAngle: { value: angle },
      uScale: { value: scale },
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

  mat.userData.isLiquidMetal = true;
  mat.userData.baseOpacityAt100 = 1;
  return mat;
}
