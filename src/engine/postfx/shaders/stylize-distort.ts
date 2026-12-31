import { GLSL_EDGE_SAMPLER } from '@/engine/postfx/blur-engine';
import type { PostEffectId } from '@/model/project-document';

const HDR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uTime;
uniform float uMix;
uniform float uP0;
uniform float uP1;
uniform float uP2;
uniform float uP3;
uniform float uP4;
uniform float uP5;
uniform float uMode0;
uniform float uMode1;
uniform float uFlag0;
uniform vec3 uColor0;
uniform vec3 uColor1;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

float mapEdgesCombo(float idx) {
  if (idx < 0.5) return 2.0; // Mirror
  if (idx < 1.5) return 0.0; // Stretch edge (Clamp)
  if (idx < 2.5) return 3.0; // Repeat
  return 1.0; // Transparent
}

${GLSL_EDGE_SAMPLER}
`;

export const STYLIZE_DISTORT_SHADERS: Partial<Record<PostEffectId, string>> = {
  /**
   * Film grain with 7 stock profiles (`uMode0`), Size (`uP1`), Amount (`uP0`), and Monochrome (`uFlag0`).
   */
  'Film grain': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float stockScale = mix(0.65, 1.55, clamp(uMode0 / 6.0, 0.0, 1.0));
  vec2 cell = floor(vUv * uResolution / max(0.5, uP1 * stockScale));
  float t = floor(uTime * 24.0) * 0.137;
  float gMono = hash(cell + vec2(t, t * 1.7)) - 0.5;
  vec3 gCol = vec3(
    gMono,
    hash(cell + vec2(t + 17.3, t * 2.1)) - 0.5,
    hash(cell + vec2(t + 43.1, t * 0.9)) - 0.5
  );
  vec3 grain = mix(gCol, vec3(gMono), uFlag0 > 0.5 ? 1.0 : 0.6);
  float lum = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
  float toneWeight = mix(0.45, 1.0, smoothstep(0.05, 0.45, lum)) * mix(1.0, 0.55, smoothstep(0.75, 1.0, lum));
  vec3 outCol = base.rgb + grain * 0.22 * (uP0 / 100.0) * stockScale * toneWeight;
  gl_FragColor = vec4(mix(base.rgb, outCol, uMix), base.a);
}`,
  /**
   * Atmosphere: combines Amount (uP0), Fog (uP1), Mist (uP2), and Haze (uP3) tinted by uColor0.
   */
  Atmosphere: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float amt = clamp(uP0 / 100.0, 0.0, 1.0);
  float fog = clamp(uP1 / 100.0, 0.0, 1.0);
  float mist = clamp(uP2 / 100.0, 0.0, 1.0);
  float haze = clamp(uP3 / 100.0, 0.0, 1.0);

  vec3 fogTint = uColor0 + vec3(0.12);
  // Fog: vertical depth veil stronger toward horizon/bottom
  float fogMask = mix(0.35, 1.0, 1.0 - vUv.y) * fog * 0.55;
  vec3 col = mix(base.rgb, fogTint, fogMask * amt);

  // Mist: soft upper-mid organic procedural veil
  float mistNoise = fbm(vUv * 3.5 + vec2(uTime * 0.05, 0.0));
  float mistMask = smoothstep(0.15, 0.95, vUv.y * 0.7 + mistNoise * 0.5) * mist * 0.45;
  col = mix(col, fogTint + vec3(0.18), mistMask * amt);

  // Haze: lifts shadows and lowers contrast slightly
  col = mix(col, col * (1.0 - haze * 0.22) + (fogTint + vec3(0.08)) * haze * 0.35, amt);
  gl_FragColor = vec4(mix(base.rgb, col, uMix), base.a);
}`,
  Glitch: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float band = floor(vUv.y * 24.0);
  float n = hash(vec2(band, floor(uTime * max(1.0, uP1) * 8.0)));
  float shift = (n - 0.5) * 0.04 * (uP0 / 100.0) * step(0.75, n);
  vec3 c = vec3(
    sampleEdge(tDiffuse, vUv + vec2(shift, 0.0), 0.0).r,
    base.g,
    sampleEdge(tDiffuse, vUv - vec2(shift, 0.0), 0.0).b
  );
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  /**
   * 16-tap smooth Vogel-disk blurred trailing Ghost (respects Opacity, Offset, and Blur).
   */
  Ghost: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  vec2 trailCenter = vUv - vec2(uP1 * 3.0 * invRes.x, 0.0);
  float blurPx = max(0.0, uP2 * 1.4);
  vec4 trail = vec4(0.0);
  if (blurPx < 0.25) {
    trail = sampleEdge(tDiffuse, trailCenter, 0.0);
  } else {
    float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
    float totalW = 0.0;
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 16.0) * blurPx;
      float theta = fi * 2.39996323 + angleOffset;
      float w = exp(-1.8 * (fi / 16.0));
      trail += sampleEdge(tDiffuse, trailCenter + vec2(cos(theta), sin(theta)) * r * invRes, 0.0) * w;
      totalW += w;
    }
    trail /= max(0.0001, totalW);
  }
  gl_FragColor = mix(base, mix(base, trail, clamp(uP0 / 100.0, 0.0, 1.0)), uMix);
}`,
  'Stop motion': `${HDR}
void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
}`,
  /**
   * Smooth procedural fBm Displace with Mode (Brightness vs Red and green) & Edges.
   */
  Displace: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float edgeMode = mapEdgesCombo(uMode1);
  vec2 p = vUv * vec2(uResolution.x / max(1.0, uResolution.y), 1.0) * 4.0;
  vec2 off;
  if (uMode0 < 0.5) {
    float rad = radians(uP1);
    float n = (fbm(p) - 0.5) * 2.0;
    off = vec2(cos(rad), sin(rad)) * n * uP0 * invRes;
  } else {
    float nx = (fbm(p + vec2(3.1, 1.7)) - 0.5) * 2.0;
    float ny = (fbm(p + vec2(8.4, 5.2)) - 0.5) * 2.0;
    off = vec2(nx, ny) * uP0 * invRes;
  }
  gl_FragColor = mix(base, sampleEdge(tDiffuse, vUv + off, edgeMode), uMix);
}`,
  /**
   * Procedural fBm Glass refraction + 16-tap frosted Vogel-disk Softness blur + directional Shine + Rainbow.
   * uP0=bend(px), uP1=softness(px), uP2=shine, uP3=lightDirection(°), uP4=rainbow(%), uColor0=lightColor, uMode0=edges
   */
  Glass: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float edgeMode = mapEdgesCombo(uMode0);

  // Smooth procedural surface heightmap gradient (normal)
  vec2 p = vUv * vec2(uResolution.x / max(1.0, uResolution.y), 1.0) * 4.5;
  float eps = 0.025;
  float hC = fbm(p);
  float hX = fbm(p + vec2(eps, 0.0));
  float hY = fbm(p + vec2(0.0, eps));
  vec2 grad = vec2(hX - hC, hY - hC) / eps;

  vec2 refractUv = vUv + grad * (uP0 * 0.45) * invRes;
  float softPx = max(0.0, uP1);
  float rainbowOff = (uP4 / 100.0) * 6.0 * invRes.x;

  vec3 glassCol = vec3(0.0);
  if (softPx < 0.25) {
    glassCol.r = sampleEdge(tDiffuse, refractUv + vec2(rainbowOff, 0.0), edgeMode).r;
    glassCol.g = sampleEdge(tDiffuse, refractUv, edgeMode).g;
    glassCol.b = sampleEdge(tDiffuse, refractUv - vec2(rainbowOff, 0.0), edgeMode).b;
  } else {
    float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
    float totalW = 0.0;
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 16.0) * softPx;
      float theta = fi * 2.39996323 + angleOffset;
      vec2 jitterUv = vec2(cos(theta), sin(theta)) * r * invRes;
      float w = exp(-1.6 * (fi / 16.0));
      vec2 sUv = refractUv + jitterUv;
      glassCol.r += sampleEdge(tDiffuse, sUv + vec2(rainbowOff, 0.0), edgeMode).r * w;
      glassCol.g += sampleEdge(tDiffuse, sUv, edgeMode).g * w;
      glassCol.b += sampleEdge(tDiffuse, sUv - vec2(rainbowOff, 0.0), edgeMode).b * w;
      totalW += w;
    }
    glassCol /= max(0.0001, totalW);
  }

  // Directional specular shine along glass normal
  float lightRad = radians(uP3);
  vec2 lightDir = vec2(cos(lightRad), sin(lightRad));
  float spec = pow(max(0.0, dot(normalize(vec3(grad * 1.5, 1.0)), normalize(vec3(lightDir, 0.65)))), 14.0);
  glassCol += uColor0 * spec * uP2 * 0.65;

  gl_FragColor = vec4(mix(base.rgb, glassCol, uMix), base.a);
}`,
  Transform: `${HDR}
void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vUv - 0.5;
  p -= vec2(uP0, -uP1) / max(vec2(1.0), uResolution);
  p.x *= aspect;
  float a = radians(-uP3);
  float c = cos(a), s = sin(a);
  p = mat2(c, -s, s, c) * p / max(0.05, uP2);
  p.x /= aspect;
  gl_FragColor = mix(texture2D(tDiffuse, vUv), sampleEdge(tDiffuse, p + 0.5, 0.0), uMix);
}`,
  /**
   * RGB split: Mode (0=Straight directional, 1=From center radial) + Edges (uMode1).
   */
  'RGB split': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float edgeMode = mapEdgesCombo(uMode1);
  vec2 off;
  if (uMode0 < 0.5) {
    float rad = radians(uP1);
    off = vec2(cos(rad), sin(rad)) * uP0 * invRes;
  } else {
    off = (vUv - 0.5) * 2.0 * uP0 * invRes;
  }
  vec3 c = vec3(
    sampleEdge(tDiffuse, vUv + off, edgeMode).r,
    base.g,
    sampleEdge(tDiffuse, vUv - off, edgeMode).b
  );
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  /**
   * Gradient wipe: Completion (uP0%), Softness (uP1%), Bright first (uFlag0), Order (uMode0: 0=Gradient, 1=Noise).
   */
  'Gradient wipe': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float comp = clamp(uP0 / 100.0, 0.0, 1.0);
  float soft = max(0.005, uP1 / 100.0);
  float orderVal = uMode0 < 0.5 ? vUv.x : fbm(vUv * 5.0);
  if (uFlag0 > 0.5) orderVal = 1.0 - orderVal;
  float alpha = smoothstep(comp - soft, comp + soft, orderVal);
  gl_FragColor = vec4(base.rgb * mix(1.0, alpha, uMix), base.a * mix(1.0, alpha, uMix));
}`,
};
