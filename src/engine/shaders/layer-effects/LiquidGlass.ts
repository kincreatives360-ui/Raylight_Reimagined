import * as THREE from 'three';

export interface LiquidGlassParams {
  frost: number; // default 8 (0..100)
  refract: number; // default 50 % (0..100)
  disperse: number; // default 40 % (0..100)
  shine: number; // default 100 % (0..100)
  sheenThickness: number; // default 3.5 px (1..10) — rim sheen band thickness
  specular: number; // default 1.55 (0..2.5) — specular highlight gain
  depth: number; // default 95 % (0..100) — inward reach of refraction & curvature gate
  curvature: number; // default 50 % (0..100) — convex dome magnification across interior
  bend: number; // default 40 % (0..100) — concentrated liquid-lip rim refraction
  bendWidth: number; // default 12 % (5..60) — rim bend band width
  sheenAngle: number; // default -45 deg (-180..180) — directional highlight angle
  glow: number; // default 15 % (0..100) — soft inner contour glow
  veil: number; // default 0 % (0..100) — translucent surface veil
}

export interface LiquidGlassBackdropOptions {
  opacity?: number;
  depth?: number;
  width?: number;
  height?: number;
  cornerRadiusPct?: number;
  isEllipse?: boolean;
  alphaMap?: THREE.Texture | null;
}

export const LIQUID_GLASS_DEFAULTS: LiquidGlassParams = {
  frost: 8,
  refract: 50,
  disperse: 40,
  shine: 100,
  sheenThickness: 3.5,
  specular: 1.55,
  depth: 95,
  curvature: 50,
  bend: 40,
  bendWidth: 12,
  sheenAngle: -45,
  glow: 15,
  veil: 0,
};

const LIQUID_GLASS_VERT = /* glsl */ `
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
 * 3D Liquid Glass fragment shader modeled after samasante/liquid-glass:
 * - Bounded Convex Squircle height profile h(t) = (1 - (1 - t)^4)^(1/4) (singularity-clamped at rim)
 * - Smooth Snell's Law ray refraction (refrRay.xy) without edge tearing
 * - Multi-scale per-channel R/G/B chromatic dispersion
 * - Crisp thin perimeter sheen + 360-deg sheenAngle pooling (zero interior glare wedges)
 * - 16-tap Vogel-disk frost, inner contour glow, and translucent veil
 */
const LIQUID_GLASS_FRAG = /* glsl */ `
  uniform sampler2D uBackdropTex;
  uniform float uHasBackdrop;
  uniform vec2 uResolution;
  uniform float uFrost;
  uniform float uRefract;
  uniform float uDisperse;
  uniform float uShine;
  uniform float uSheenThickness;
  uniform float uSpecular;
  uniform float uLensDepth;
  uniform float uCurvature;
  uniform float uBend;
  uniform float uBendWidth;
  uniform float uSheenAngle;
  uniform float uGlow;
  uniform float uVeil;
  uniform float uOpacity;
  uniform float uDepth;
  uniform float uFlatRim;
  uniform vec2 uShapeSize;
  uniform float uCornerRadius;
  uniform float uIsEllipse;
  uniform vec3 uLightDir;
  uniform sampler2D uAlphaMap;
  uniform float uHasAlphaMap;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;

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
    if (uIsEllipse > 0.5) {
      return sdEllipsePx(p, halfSize);
    }
    float maxR = min(halfSize.x, halfSize.y);
    float r = max(clamp(uCornerRadius / 100.0, 0.0, 1.0) * maxR, min(10.0, maxR * 0.25));
    return sdRoundedBoxPx(p, halfSize, r);
  }

  float squircleHeight(float t) {
    // Clamp slightly above 0.0 to avoid infinite derivative / pixel tearing at the outer contour
    float tc = clamp(t, 0.025, 1.0);
    float u = 1.0 - tc;
    float u4 = u * u * u * u;
    return pow(max(0.0, 1.0 - u4), 0.25);
  }

  vec3 sampleBackdrop(vec2 uv, float blurRadius) {
    vec2 clampedUv = clamp(uv, vec2(0.001), vec2(0.999));
    if (blurRadius <= 0.0003) {
      return texture2D(uBackdropTex, clampedUv).rgb;
    }

    vec3 acc = vec3(0.0);
    float golden = 2.39996323;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 rad = vec2(blurRadius / max(aspect, 0.25), blurRadius);

    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 16.0);
      float theta = fi * golden;
      vec2 offset = vec2(cos(theta), sin(theta)) * r * rad;
      acc += texture2D(uBackdropTex, clamp(clampedUv + offset, vec2(0.001), vec2(0.999))).rgb;
    }
    return acc / 16.0;
  }

  void main() {
    float maskAlpha = 1.0;
    if (uHasAlphaMap > 0.5) {
      maskAlpha = texture2D(uAlphaMap, vUv).g;
      if (maskAlpha < 0.02) discard;
    }

    vec3 N = normalize(vViewNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(-vViewPos);

    float lensDepthNorm = clamp(uLensDepth / 100.0, 0.0, 1.0);
    float curvatureNorm = clamp(uCurvature / 100.0, 0.0, 1.0) * lensDepthNorm;
    float bendNorm = clamp(uBend / 100.0, 0.0, 1.5);
    float bendWidthNorm = clamp(uBendWidth / 100.0, 0.04, 0.6);

    vec2 p = (vUv - 0.5) * uShapeSize;
    vec2 halfSize = max(uShapeSize * 0.5, vec2(2.0));
    float d = shapeSdfPx(p);
    float minDim = min(uShapeSize.x, uShapeSize.y);

    float rimSlope = 0.0;
    float thinSheenMask = 0.0;
    float innerGlowMask = 0.0;
    vec2 rimDir2D = vec2(0.0);

    if (uFlatRim > 0.5) {
      float distIn = max(0.0, -d);

      // Crisp thin outer perimeter sheen mask controlled by uSheenThickness (1px-10px)
      float sheenThickness = clamp(uSheenThickness, 1.0, 12.0);
      thinSheenMask = 1.0 - smoothstep(0.0, sheenThickness, distIn);

      // Soft inner glow band
      float glowThickness = clamp(minDim * 0.14, 10.0, 38.0);
      innerGlowMask = pow(1.0 - clamp(distIn / glowThickness, 0.0, 1.0), 2.4);

      float eps = 1.5;
      float dR = shapeSdfPx(p + vec2(eps, 0.0));
      float dL = shapeSdfPx(p - vec2(eps, 0.0));
      float dU = shapeSdfPx(p + vec2(0.0, eps));
      float dD = shapeSdfPx(p - vec2(0.0, eps));

      vec2 sdfGrad = vec2(dR - dL, dU - dD);
      float sdfGradLen = length(sdfGrad);
      if (sdfGradLen > 1e-5) {
        rimDir2D = sdfGrad / sdfGradLen;
      }

      vec2 tiltXY = vec2(0.0);

      // 1. Inward bezel refraction controlled by uLensDepth
      float depthWidth = clamp(minDim * (0.04 + lensDepthNorm * 0.42), 6.0, minDim * 0.48);
      if (lensDepthNorm > 0.005 && distIn < depthWidth) {
        vec2 dhDepth = vec2(
          squircleHeight(-dR / depthWidth) - squircleHeight(-dL / depthWidth),
          squircleHeight(-dU / depthWidth) - squircleHeight(-dD / depthWidth)
        ) / (2.0 * eps);
        tiltXY += -dhDepth * depthWidth * (0.38 * lensDepthNorm);
      }

      // 2. Concentrated outer liquid-lip rim refraction (works even when Depth = 0%)
      float lipWidth = clamp(minDim * bendWidthNorm, 6.0, minDim * 0.45);
      if (bendNorm > 0.005 && distIn < lipWidth) {
        vec2 dhLip = vec2(
          squircleHeight(-dR / lipWidth) - squircleHeight(-dL / lipWidth),
          squircleHeight(-dU / lipWidth) - squircleHeight(-dD / lipWidth)
        ) / (2.0 * eps);
        tiltXY += -dhLip * lipWidth * (0.55 * bendNorm);
      }

      // 3. Convex dome magnification across interior (gated by depth)
      if (curvatureNorm > 0.005) {
        vec2 domeGrad = p / halfSize;
        tiltXY += domeGrad * (curvatureNorm * 0.85);
      }

      // Bound slope so rim never tears/streaks
      float tiltLen = length(tiltXY);
      if (tiltLen > 1.35) tiltXY = (tiltXY / tiltLen) * 1.35;
      rimSlope = clamp(tiltLen, 0.0, 1.0);
      N = normalize(vec3(N.xy + tiltXY, max(0.35, N.z)));
    } else {
      if (curvatureNorm > 0.005) {
        vec2 domeGrad = p / halfSize;
        N = normalize(vec3(N.xy + domeGrad * (curvatureNorm * 0.55), max(0.35, N.z)));
      }
      float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
      rimSlope = 1.0 - ndv;
      thinSheenMask = pow(rimSlope, 3.0);
      innerGlowMask = pow(rimSlope, 1.8);
      if (length(N.xy) > 1e-4) rimDir2D = normalize(N.xy);
    }

    float refractNorm = clamp(uRefract / 100.0, 0.0, 1.5);
    float dispNorm = clamp(uDisperse / 100.0, 0.0, 1.5);
    float frostNorm = clamp(uFrost / 100.0, 0.0, 1.0);
    float shineNorm = clamp(uShine / 100.0, 0.0, 1.5);
    float glowNorm = clamp(uGlow / 100.0, 0.0, 1.5);
    float veilNorm = clamp(uVeil / 100.0, 0.0, 1.0);

    // Bounded Snell's Law refraction (0% refract => zero distortion)
    float baseIor = 1.0 + refractNorm * 0.52;
    vec3 refrRay = refract(-V, N, 1.0 / max(baseIor, 1.002));
    float thicknessScale = 1.0 + clamp(uDepth / 45.0, 0.0, 2.0);
    float dispMagnitude = refractNorm * 0.16 * thicknessScale;

    vec3 refractedColor = vec3(0.92, 0.95, 1.0);
    if (uHasBackdrop > 0.5) {
      vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 aspectFix = vec2(1.0 / max(aspect, 0.25), 1.0);

      vec2 offsetG = refrRay.xy * dispMagnitude * aspectFix;
      float blurRad = frostNorm * 0.028;

      if (dispNorm > 0.01 && refractNorm > 0.01) {
        // Multi-scale R/G/B displacement split (matching samasante/liquid-glass feDisplacementMap scales)
        float chromaSplit = dispNorm * 0.34;
        vec2 offsetR = offsetG * (1.0 + chromaSplit);
        vec2 offsetB = offsetG * (1.0 - chromaSplit);

        float r = sampleBackdrop(screenUv + offsetR, blurRad).r;
        float g = sampleBackdrop(screenUv + offsetG, blurRad).g;
        float b = sampleBackdrop(screenUv + offsetB, blurRad).b;
        refractedColor = vec3(r, g, b);
      } else {
        refractedColor = sampleBackdrop(screenUv + offsetG, blurRad);
      }
    }

    // Subtle vibrancy boost + translucent surface veil
    float luma = dot(refractedColor, vec3(0.2126, 0.7152, 0.0722));
    vec3 color = mix(vec3(luma), refractedColor, 1.08);
    if (veilNorm > 0.005) {
      color = mix(color, vec3(0.96, 0.98, 1.0), veilNorm * 0.72);
    }

    // Crisp thin perimeter sheen swept by uSheenAngle + tight 3D specular highlight
    float angleRad = radians(uSheenAngle);
    vec2 sheenDir2D = vec2(cos(angleRad), sin(angleRad));
    float dirPool = pow(max(dot(rimDir2D, sheenDir2D), 0.0), 2.5);
    float oppPool = pow(max(dot(rimDir2D, -sheenDir2D), 0.0), 3.5) * 0.45;

    vec3 L1 = normalize(mix(normalize(uLightDir), normalize(vec3(sheenDir2D * 0.85, 0.52)), 0.75));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 120.0) * 0.55 * thinSheenMask;

    float rimHighlight = (0.18 + dirPool * 0.85 + oppPool) * thinSheenMask;
    float specGain = clamp(uSpecular, 0.0, 3.0) * 0.65;
    float innerGlow = innerGlowMask * glowNorm * 0.55;
    color += vec3(0.97, 0.99, 1.0) * ((spec1 + rimHighlight) * shineNorm * specGain + innerGlow);

    gl_FragColor = vec4(color, clamp(uOpacity, 0.0, 1.0) * maskAlpha);
  }
`;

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

export function createLiquidGlassBackdropMaterial(
  params: Partial<LiquidGlassParams> = {},
  opts: LiquidGlassBackdropOptions = {},
): THREE.ShaderMaterial {
  const frost = params.frost ?? LIQUID_GLASS_DEFAULTS.frost;
  const refract = params.refract ?? LIQUID_GLASS_DEFAULTS.refract;
  const disperse = params.disperse ?? LIQUID_GLASS_DEFAULTS.disperse;
  const shine = params.shine ?? LIQUID_GLASS_DEFAULTS.shine;
  const sheenThickness = params.sheenThickness ?? LIQUID_GLASS_DEFAULTS.sheenThickness;
  const specular = params.specular ?? LIQUID_GLASS_DEFAULTS.specular;
  const lensDepth = params.depth ?? LIQUID_GLASS_DEFAULTS.depth;
  const curvature = params.curvature ?? LIQUID_GLASS_DEFAULTS.curvature;
  const bend = params.bend ?? LIQUID_GLASS_DEFAULTS.bend;
  const bendWidth = params.bendWidth ?? LIQUID_GLASS_DEFAULTS.bendWidth;
  const sheenAngle = params.sheenAngle ?? LIQUID_GLASS_DEFAULTS.sheenAngle;
  const glow = params.glow ?? LIQUID_GLASS_DEFAULTS.glow;
  const veil = params.veil ?? LIQUID_GLASS_DEFAULTS.veil;
  const opacity = opts.opacity ?? 1;
  const depth = opts.depth ?? 0;

  const mat = new THREE.ShaderMaterial({
    vertexShader: LIQUID_GLASS_VERT,
    fragmentShader: LIQUID_GLASS_FRAG,
    uniforms: {
      uBackdropTex: { value: null },
      uHasBackdrop: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(1920, 1080) },
      uFrost: { value: frost },
      uRefract: { value: refract },
      uDisperse: { value: disperse },
      uShine: { value: shine },
      uSheenThickness: { value: sheenThickness },
      uSpecular: { value: specular },
      uLensDepth: { value: lensDepth },
      uCurvature: { value: curvature },
      uBend: { value: bend },
      uBendWidth: { value: bendWidth },
      uSheenAngle: { value: sheenAngle },
      uGlow: { value: glow },
      uVeil: { value: veil },
      uOpacity: { value: Math.max(0.15, opacity) },
      uDepth: { value: depth },
      uFlatRim: { value: depth <= 0.5 ? 1.0 : 0.0 },
      uShapeSize: { value: new THREE.Vector2(Math.max(4, opts.width ?? 200), Math.max(4, opts.height ?? 200)) },
      uCornerRadius: { value: opts.cornerRadiusPct ?? 0 },
      uIsEllipse: { value: opts.isEllipse ? 1.0 : 0.0 },
      uLightDir: { value: new THREE.Vector3(-0.45, 0.72, 0.65).normalize() },
      uAlphaMap: { value: opts.alphaMap ?? null },
      uHasAlphaMap: { value: opts.alphaMap ? 1.0 : 0.0 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  mat.userData.isLiquidGlass = true;
  mat.userData.baseOpacityAt100 = 1;
  return mat;
}
