import * as THREE from 'three';

/**
 * High-performance GPU-optimized GLSL noise utilities.
 * Designed specifically for 120Hz (8.33ms) desktop and 60Hz mobile frame budgets:
 *  - Fast trigonometric gyroid FBM for full-screen volumetric nebula skybox (~6x faster than 3D Simplex FBM)
 *  - Compact 3-octave 3D Simplex FBM for localized hero meshes (black hole, portals, wormhole)
 */
const GLSL_FAST_GYROID_CHUNK = /* glsl */ `
float gyroid(vec3 p) {
  return dot(sin(p), cos(p.yzx));
}

float fastNebulaFbm(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  v += a * gyroid(p); p = p * 2.03 + vec3(1.7, -1.2, 0.9); a *= 0.5;
  v += a * gyroid(p); p = p * 2.07 + vec3(-0.8, 1.4, -1.1); a *= 0.5;
  v += a * gyroid(p);
  return v * 0.48;
}
`;

const GLSL_NOISE_CHUNK = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm3(vec3 p) {
  float val = 0.0;
  float amp = 0.54;
  float freq = 1.0;
  for (int i = 0; i < 3; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.08;
    amp *= 0.48;
  }
  return val;
}
`;

// ============================================================================
// 1. ULTRA-FAST DEEP SPACE PROCEDURAL NEBULA SKYBOX SHADER (GYROID DOMAIN WARP)
// ============================================================================
export const NEBULA_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const NEBULA_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uScroll;
uniform vec2 uMouse;
varying vec3 vWorldDir;

${GLSL_FAST_GYROID_CHUNK}

void main() {
  vec3 dir = normalize(vWorldDir);

  // Smooth trigonometric domain-warped volumetric nebula (~6x lighter than 3D Simplex)
  vec3 q = dir * 2.55 + vec3(uMouse.x * 0.05, uMouse.y * 0.04, uScroll * 0.9 + uTime * 0.014);
  float n1 = fastNebulaFbm(q);
  float n2 = fastNebulaFbm(q * 1.65 + vec3(n1 * 1.35, -n1 * 0.85, uTime * 0.01));
  float ridge = pow(clamp(1.0 - abs(gyroid(q * 2.4 + vec3(n2 * 1.2))) * 0.65, 0.0, 1.0), 3.2);

  // Deep obsidian cosmos base
  vec3 col = vec3(0.008, 0.011, 0.024);

  // Tilted galactic plane
  float band = exp(-pow(abs(dir.y * 0.78 + dir.x * 0.32 - 0.08), 1.65) * 4.1);

  vec3 indigo = vec3(0.05, 0.085, 0.25);
  vec3 cyan   = vec3(0.04, 0.36, 0.54);
  vec3 amber  = vec3(0.56, 0.25, 0.07);
  vec3 violet = vec3(0.28, 0.075, 0.38);

  float cloudA = smoothstep(-0.22, 0.62, n1 + band * 0.36);
  float cloudB = smoothstep(-0.08, 0.72, n2);

  col += indigo * cloudA * 0.64;
  col += cyan   * cloudB * band * 0.4;
  col += amber  * ridge  * band * 0.44;
  col += violet * smoothstep(0.12, 0.76, n2 - n1) * (0.2 + uScroll * 0.28);

  gl_FragColor = vec4(col, 1.0);
}
`;

// ============================================================================
// 2. REALISTIC DEPTH-STRATIFIED STARFIELD SHADER
// ============================================================================
export const STARFIELD_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;
uniform float uWarp;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(1.0, -mvPosition.z);

  float twinkle = 0.78 + 0.22 * sin(uTime * 1.85 + aPhase * 12.0);
  vAlpha = twinkle * smoothstep(320.0, 28.0, dist);

  float size = aSize * uPixelRatio * (185.0 / dist);
  size *= (1.0 + uWarp * 1.65);
  gl_PointSize = clamp(size, 0.8, 18.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d2 = dot(uv, uv);
  if (d2 > 0.25) discard;

  float core = exp(-d2 * 36.0);
  float halo = exp(-sqrt(d2) * 6.8) * 0.42;
  float intensity = core + halo;
  vec3 finalCol = mix(vColor, vec3(1.0), core * 0.65);
  gl_FragColor = vec4(finalCol * intensity, intensity * vAlpha);
}
`;

// ============================================================================
// 3. PROCEDURAL SPIRAL GALAXY PARTICLE SHADER
// ============================================================================
export const GALAXY_VERTEX_SHADER = /* glsl */ `
attribute float aScale;
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vDist;

void main() {
  vColor = aColor;
  float radius = length(position.xz);
  float angle = uTime * 0.045 / (0.35 + radius * 0.14);
  float c = cos(angle);
  float s = sin(angle);
  vec3 rotated = vec3(
    position.x * c - position.z * s,
    position.y,
    position.x * s + position.z * c
  );

  vec4 mvPosition = modelViewMatrix * vec4(rotated, 1.0);
  vDist = max(1.0, -mvPosition.z);
  gl_PointSize = clamp(aScale * uPixelRatio * (145.0 / vDist), 1.0, 22.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const GALAXY_FRAGMENT_SHADER = /* glsl */ `
varying vec3 vColor;
varying float vDist;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float strength = pow(1.0 - d * 2.0, 2.3);
  float alpha = strength * smoothstep(260.0, 25.0, vDist) * 0.85;
  gl_FragColor = vec4(vColor * (0.9 + strength * 0.8), alpha);
}
`;

// ============================================================================
// 4. INTERSTELLAR GARGANTUA BLACK HOLE ACCRETION DISK & LENSING SHADERS
// ============================================================================
export const ACCRETION_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ACCRETION_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
varying vec3 vLocalPos;

${GLSL_NOISE_CHUNK}

void main() {
  vec2 p = vLocalPos.xy;
  float r = length(p);
  if (r < 2.1 || r > 8.9) discard;

  float innerFade = smoothstep(2.15, 2.75, r);
  float outerFade = 1.0 - smoothstep(4.2, 8.8, r);
  float ringMask = innerFade * outerFade;

  float angle = atan(p.y, p.x);
  float swirlAngle = angle - uTime * (1.55 / max(1.6, r * 0.58));
  vec3 sampleCoord = vec3(cos(swirlAngle) * r * 0.65, sin(swirlAngle) * r * 0.65, uTime * 0.14);
  float turb = fbm3(sampleCoord * 1.45);
  float filaments = snoise(vec3(r * 2.6, swirlAngle * 2.0, uTime * 0.25));

  float doppler = 0.72 + 0.42 * cos(angle + 0.6);

  float heat = smoothstep(7.8, 2.35, r) + turb * 0.25 + filaments * 0.18;
  vec3 hotCore = vec3(1.0, 0.94, 0.82);
  vec3 midAmber = vec3(1.0, 0.56, 0.14);
  vec3 outerRed = vec3(0.48, 0.12, 0.04);

  vec3 col = mix(outerRed, midAmber, smoothstep(0.05, 0.62, heat));
  col = mix(col, hotCore, smoothstep(0.62, 1.12, heat));
  col *= doppler * (1.25 + 0.42 * filaments);

  float photonRing = exp(-pow((r - 2.48) * 5.2, 2.0)) * 2.1;
  col += vec3(1.0, 0.92, 0.76) * photonRing;

  float alpha = clamp(ringMask * (0.68 + 0.35 * turb) + photonRing * 0.45, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

export const LENSING_HALO_VERTEX_SHADER = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const LENSING_HALO_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  float fresnel = 1.0 - max(0.0, dot(vNormal, vViewDir));
  float rim = pow(fresnel, 3.4);
  float pulse = 0.88 + 0.12 * sin(uTime * 1.4);
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.85), pow(fresnel, 6.0));
  gl_FragColor = vec4(col * 1.55 * pulse, rim * 0.85);
}
`;

// ============================================================================
// 5. DIMENSIONAL PORTAL INTERIOR VORTEX SHADER (UNIQUE PER PORTAL)
// ============================================================================
export const PORTAL_VORTEX_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uHover;
uniform float uSeed;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  float r = length(uv - 0.5) * 2.0;
  float ripple = sin(r * 9.0 - uTime * (2.6 + uHover * 2.0) + uSeed) * 0.055 * (1.0 - r * 0.4);
  pos.z += ripple * (0.7 + uHover * 1.15) - (1.0 - smoothstep(0.0, 1.0, r)) * (0.22 + uHover * 0.24);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

export const PORTAL_VORTEX_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uHover;
uniform float uActiveWarp;
uniform float uSeed;
uniform float uIsFuture;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uCoreColor;

varying vec2 vUv;

${GLSL_NOISE_CHUNK}

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float r = length(centered);
  if (r > 1.0) discard;

  float angle = atan(centered.y, centered.x);
  float speed = 1.1 + uHover * 1.45 + uActiveWarp * 3.8;

  float twist = angle + (1.0 - r) * (3.6 + uHover * 1.7) - uTime * speed * 0.65;
  float invR = 1.0 / max(0.14, r + 0.12);

  vec3 p1 = vec3(cos(twist) * r * 2.1, sin(twist) * r * 2.1, uTime * 0.35 + uSeed);
  float n1 = fbm3(p1);
  float n2 = snoise(vec3(
    cos(twist * 2.0 + n1 * 1.6) * (invR * 0.34),
    sin(twist * 2.0 + n1 * 1.6) * (invR * 0.34),
    uTime * 0.52 - uSeed * 0.7
  ));

  float depthWave = smoothstep(-0.2, 0.95, sin(invR * 3.8 - uTime * (2.2 + uHover * 2.2) + n1 * 2.4));

  float rimBand = exp(-pow((r - 0.87) * 9.5, 2.0));
  float sparkNoise = snoise(vec3(cos(angle * 6.0 - uTime * 2.5) * 3.0, sin(angle * 6.0 - uTime * 2.5) * 3.0, uTime * 1.8 + uSeed));
  float rimSparks = rimBand * smoothstep(0.1, 0.95, sparkNoise + 0.55);

  float innerRing = exp(-pow((r - 0.56 - n1 * 0.04) * 20.0, 2.0)) * (0.45 + uHover * 0.75);

  vec3 col = mix(uCoreColor, uColorA, smoothstep(0.12, 0.75, r + n1 * 0.25));
  col = mix(col, uColorB, smoothstep(0.35, 0.92, depthWave * 0.65 + n2 * 0.55));

  float singularityGlow = exp(-r * r * 7.5) * (0.45 + uHover * 0.85 + uActiveWarp * 1.8);
  col += mix(uColorA, vec3(1.0), 0.55) * singularityGlow;
  col += mix(uColorB, vec3(1.0, 0.96, 0.9), 0.5) * rimSparks * (1.8 + uHover * 1.4);
  col += uColorA * innerRing * 1.25;

  if (uIsFuture > 0.5) {
    float scan = 0.74 + 0.26 * sin(centered.y * 26.0 - uTime * 3.2);
    col *= 0.68 * scan;
  }

  float edgeAlpha = 1.0 - smoothstep(0.88, 1.0, r);
  float alpha = clamp(edgeAlpha * (0.86 + rimBand * 0.35 + uHover * 0.14), 0.0, 1.0);

  gl_FragColor = vec4(col * (1.05 + uHover * 0.42 + uActiveWarp * 0.8), alpha);
}
`;

// ============================================================================
// 6. REAL-TIME 3D HYPERSPACE WORMHOLE TUNNEL SHADER (FAST GYROID PLASMA)
// ============================================================================
export const WORMHOLE_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWarpProgress;
varying vec2 vUv;
varying float vDepth;

void main() {
  vUv = uv;
  vec3 pos = position;

  float zNorm = (pos.z + 45.0) / 90.0;
  vDepth = zNorm;
  float twistAngle = zNorm * 4.5 + uTime * 1.65;
  float swayX = sin(zNorm * 6.2831 + uTime * 2.4) * 0.85 * uWarpProgress;
  float swayY = cos(zNorm * 5.0 - uTime * 2.1) * 0.65 * uWarpProgress;

  float c = cos(twistAngle * 0.35);
  float s = sin(twistAngle * 0.35);
  vec2 rot = vec2(pos.x * c - pos.y * s, pos.x * s + pos.y * c);

  float breathe = 1.0 + 0.14 * sin(zNorm * 16.0 - uTime * 9.0);
  pos.x = rot.x * breathe + swayX;
  pos.y = rot.y * breathe + swayY;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

export const WORMHOLE_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWarpIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;
varying float vDepth;

${GLSL_FAST_GYROID_CHUNK}

void main() {
  float angle = vUv.x * 6.2831853;
  float zFlow = vUv.y * 5.8 - uTime * (4.4 + uWarpIntensity * 3.6);

  vec3 nCoord = vec3(cos(angle) * 2.3, sin(angle) * 2.3, zFlow * 0.9);
  float n1 = fastNebulaFbm(nCoord);
  float n2 = fastNebulaFbm(nCoord * 1.9 + vec3(n1 * 1.25, -n1, uTime * 1.2));

  float streaks = pow(clamp(0.5 + 0.5 * sin(angle * 18.0 + n1 * 4.6), 0.0, 1.0), 4.0);
  float plasmaWave = smoothstep(-0.22, 0.72, n1 + n2 * 0.65);
  float rings = pow(clamp(0.5 + 0.5 * sin(vUv.y * 38.0 - uTime * 16.0 + n1 * 2.8), 0.0, 1.0), 6.0);

  vec3 baseVoid = vec3(0.015, 0.02, 0.055);
  vec3 col = mix(baseVoid, uColorA, plasmaWave * 0.85);
  col = mix(col, uColorB, streaks * 0.72);
  col += mix(uColorA, vec3(1.0, 0.96, 0.9), 0.65) * rings * 1.18;

  float farGlow = smoothstep(0.65, 0.05, vDepth);
  col += mix(uColorB, vec3(1.0), 0.7) * farGlow * 1.1;

  float nearFade = smoothstep(1.0, 0.84, vDepth);
  float alpha = clamp(uWarpIntensity * nearFade * (0.45 + plasmaWave * 0.55 + streaks * 0.35), 0.0, 1.0);

  gl_FragColor = vec4(col * (1.25 + uWarpIntensity * 0.8), alpha);
}
`;

// ============================================================================
// 7. GPU-INSTANCED FLOATING MONOLITH VERTEX SHADER (ZERO CPU MATRIX UPLOAD)
// ============================================================================
export const MONOLITH_VERTEX_SHADER = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aAxisSpeed; // xyz = normalized rot axis, w = speed
attribute float aScale;

uniform float uTime;

varying vec3 vNormal;
varying float vDepthFade;

mat3 axisAngleMatrix(vec3 axis, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  float oc = 1.0 - c;
  return mat3(
    oc * axis.x * axis.x + c,          oc * axis.x * axis.y - axis.z * s, oc * axis.z * axis.x + axis.y * s,
    oc * axis.x * axis.y + axis.z * s, oc * axis.y * axis.y + c,          oc * axis.y * axis.z - axis.x * s,
    oc * axis.z * axis.x - axis.y * s, oc * axis.y * axis.z + axis.x * s, oc * axis.z * axis.z + c
  );
}

void main() {
  mat3 rot = axisAngleMatrix(aAxisSpeed.xyz, uTime * aAxisSpeed.w + aOffset.z * 0.13);
  vec3 localPos = rot * (position * aScale);
  vec3 worldPos = localPos + aOffset;

  vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
  vNormal = normalize(normalMatrix * (rot * normal));
  vDepthFade = smoothstep(185.0, 18.0, -mvPos.z);

  gl_Position = projectionMatrix * mvPos;
}
`;

export const MONOLITH_FRAGMENT_SHADER = /* glsl */ `
varying vec3 vNormal;
varying float vDepthFade;

void main() {
  vec3 n = normalize(vNormal);
  float key = max(0.0, dot(n, normalize(vec3(0.7, 0.5, 0.5))));
  float rim = max(0.0, dot(n, normalize(vec3(-0.7, -0.3, -0.6))));
  vec3 col = vec3(0.06, 0.09, 0.16)
           + vec3(0.55, 0.44, 0.32) * key * 0.55
           + vec3(0.12, 0.55, 0.72) * rim * 0.48;
  gl_FragColor = vec4(col * vDepthFade, 1.0);
}
`;

// ============================================================================
// 8. CINEMATIC POST-PROCESSING SHADER (CHROMATIC ABERRATION + VIGNETTE + GRAIN)
// ============================================================================
export const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uChromatic: { value: 0.001 },
    uWarpFlash: { value: 0.0 },
    uVignette: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uWarpFlash;
    uniform float uVignette;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      vec3 col;

      if (uChromatic > 0.0004) {
        vec2 offset = dir * dist * uChromatic * 2.1;
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      float vig = smoothstep(0.96, 0.28, dist * (1.0 + uVignette * 0.62));
      col *= mix(1.0 - uVignette * 0.52, 1.0, vig);

      float grain = (rand(vUv + fract(uTime * 0.37)) - 0.5) * 0.018;
      col += grain;

      col = mix(col, vec3(0.96, 0.98, 1.0), clamp(uWarpFlash, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
