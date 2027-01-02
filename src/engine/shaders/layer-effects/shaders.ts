export const SDF_SOFT_FIELD_VERT = /* glsl */ `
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
export const SDF_SOFT_FIELD_FRAG = /* glsl */ `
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
export const LAYER_SURFACE_FX_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uHasMap;
uniform vec4 uUvRect; // (uMin, vMin, uMax, vMax) for non-destructive image crop/fit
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
  vec2 mappedUv = mix(uUvRect.xy, uUvRect.zw, clamp(uv, 0.0, 1.0));
  vec4 tex = uHasMap > 0.5 ? texture2D(tMap, clamp(mappedUv, 0.001, 0.999)) : vec4(uFillColor, 1.0);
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

