// Gas giants as a look, not a world: a port of BarthPaleologue's procedural-gas-giants fragment
// (https://github.com/BarthPaleologue/procedural-gas-giants, MIT) from BabylonJS to Three.js.
// The 4D simplex noise is Ashima Arts' webgl-noise (MIT).
import * as THREE from "three";
import { GasGiantColors } from "@/model/physical/astral-system/palette";
import { createRng } from "@/model/physical/astral-system/rng";
import { fnv1aHex } from "../hash";

const NOISE_GLSL = `
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
float permute(float x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float taylorInvSqrt(float r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec4 grad4(float j, vec4 ip) {
    const vec4 ones = vec4(1.0, 1.0, 1.0, -1.0);
    vec4 p, s;
    p.xyz = floor(fract(vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
    p.w = 1.5 - dot(abs(p.xyz), ones.xyz);
    s = vec4(lessThan(p, vec4(0.0)));
    p.xyz = p.xyz + (s.xyz * 2.0 - 1.0) * s.www;
    return p;
}
#define F4 0.309016994374947451
float snoise(vec4 v) {
    const vec4 C = vec4(0.138196601125011, 0.276393202250021, 0.414589803375032, -0.447213595499958);
    vec4 i = floor(v + dot(v, vec4(F4)));
    vec4 x0 = v - i + dot(i, C.xxxx);
    vec4 i0;
    vec3 isX = step(x0.yzw, x0.xxx);
    vec3 isYZ = step(x0.zww, x0.yyz);
    i0.x = isX.x + isX.y + isX.z;
    i0.yzw = 1.0 - isX;
    i0.y += isYZ.x + isYZ.y;
    i0.zw += 1.0 - isYZ.xy;
    i0.z += isYZ.z;
    i0.w += 1.0 - isYZ.z;
    vec4 i3 = clamp(i0, 0.0, 1.0);
    vec4 i2 = clamp(i0 - 1.0, 0.0, 1.0);
    vec4 i1 = clamp(i0 - 2.0, 0.0, 1.0);
    vec4 x1 = x0 - i1 + C.xxxx;
    vec4 x2 = x0 - i2 + C.yyyy;
    vec4 x3 = x0 - i3 + C.zzzz;
    vec4 x4 = x0 + C.wwww;
    i = mod289(i);
    float j0 = permute(permute(permute(permute(i.w) + i.z) + i.y) + i.x);
    vec4 j1 = permute(permute(permute(permute(
        i.w + vec4(i1.w, i2.w, i3.w, 1.0))
        + i.z + vec4(i1.z, i2.z, i3.z, 1.0))
        + i.y + vec4(i1.y, i2.y, i3.y, 1.0))
        + i.x + vec4(i1.x, i2.x, i3.x, 1.0));
    vec4 ip = vec4(1.0 / 294.0, 1.0 / 49.0, 1.0 / 7.0, 0.0);
    vec4 p0 = grad4(j0, ip);
    vec4 p1 = grad4(j1.x, ip);
    vec4 p2 = grad4(j1.y, ip);
    vec4 p3 = grad4(j1.z, ip);
    vec4 p4 = grad4(j1.w, ip);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    p4 *= taylorInvSqrt(dot(p4, p4));
    vec3 m0 = max(0.6 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
    vec2 m1 = max(0.6 - vec2(dot(x3, x3), dot(x4, x4)), 0.0);
    m0 = m0 * m0; m1 = m1 * m1;
    return 49.0 * (dot(m0 * m0, vec3(dot(p0, x0), dot(p1, x1), dot(p2, x2)))
        + dot(m1 * m1, vec2(dot(p3, x3), dot(p4, x4))));
}
float simplex401(vec4 p) { return (snoise(p) + 1.0) / 2.0; }
`;

/** A fractal sum with a compile-time octave count (WebGL1 loops need constant bounds). */
function fractalGlsl(name: string, octaves: number): string {
  return `
float ${name}(vec4 p) {
    float totalAmplitude = 0.0, value = 0.0;
    for (int i = 0; i < ${octaves}; ++i) {
        float amp = 1.0 / pow(2.0, float(i));
        totalAmplitude += amp;
        value += simplex401(p * pow(2.0, float(i))) / pow(2.0, float(i));
    }
    return value / totalAmplitude;
}
`;
}

const VERTEX_SHADER = `
varying vec3 vUnitSamplePoint;
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
void main() {
    vUnitSamplePoint = normalize(position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPosition = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
}
`;

function fragmentShader(warpOctaves: number): string {
  return `
precision highp float;
varying vec3 vUnitSamplePoint;
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
uniform vec3 mainColor1;
uniform vec3 mainColor2;
uniform vec3 darkColor;
uniform vec3 starPosition;
uniform float seed;
${NOISE_GLSL}
${fractalGlsl("fractalWarp", warpOctaves)}
${fractalGlsl("fractalColors", 3)}
void main() {
    vec3 viewRayW = normalize(cameraPosition - vWorldPosition);
    vec3 sphereNormalW = normalize(vWorldNormal);
    vec3 starLightRayW = normalize(starPosition - vWorldPosition);
    float ndl = max(0.0, dot(sphereNormalW, starLightRayW));
    vec3 angleW = normalize(viewRayW + starLightRayW);
    float specComp = pow(max(0.0, dot(sphereNormalW, angleW)), 16.0) * 0.5;
    float seedImpact = mod(seed, 1e3);
    vec4 samplePoint = vec4(vUnitSamplePoint * 2.0, seedImpact);
    samplePoint.y *= 2.5;
    float latitude = samplePoint.y;
    float warping = fractalWarp(samplePoint) * 2.0;
    float decision1 = fractalColors(vec4(latitude + warping, seedImpact, -seedImpact, seedImpact));
    float decision2 = fractalColors(vec4(latitude - warping, seedImpact, -seedImpact, seedImpact));
    vec3 color = mix(mainColor1, darkColor, smoothstep(0.4, 0.6, decision1));
    color = mix(color, mainColor2, smoothstep(0.2, 0.8, decision2));
    gl_FragColor = vec4(color * (ndl + specComp * ndl), 1.0);
}
`;
}

export type GasGiantVariant = "giant" | "ice";

export interface GasGiantBandColors {
  mainColor1: string;
  mainColor2: string;
  darkColor: string;
}

const ICE_GIANT_NAMES = new Set(["neptune blue", "uranus cyan", "methane teal", "storm violet"]);

/** Three distinct band colours per body: the curated palette, deterministic on the body id. */
export function gasGiantColorsFor(bodyId: string, variant: GasGiantVariant = "giant"): GasGiantBandColors {
  const pool = variant === "ice" ? GasGiantColors.filter(color => ICE_GIANT_NAMES.has(color.name)) : GasGiantColors;
  const rng = createRng(`${bodyId}/bands`);
  const picked: string[] = [];
  while (picked.length < 3) {
    const color = rng.choice(pool).hex;
    if (!picked.includes(color)) picked.push(color);
  }
  return { mainColor1: picked[0]!, mainColor2: picked[1]!, darkColor: picked[2]! };
}

export interface GasGiantMaterialOptions {
  bodyId: string;
  variant?: GasGiantVariant;
  starPosition?: THREE.Vector3;
}

export function gasGiantSeedFor(bodyId: string): number {
  return parseInt(fnv1aHex(bodyId).slice(0, 6), 16) % 1000;
}

const fract = (x: number): number => x - Math.floor(x);
const mod289 = (x: number): number => x - Math.floor(x / 289) * 289;
const permute = (x: number): number => mod289((x * 34 + 10) * x);
const taylorInvSqrt = (r: number): number => 1.79284291400159 - 0.85373472095314 * r;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function grad4Dot(j: number, x: number, y: number, z: number, w: number): number {
  let px = Math.floor(fract(j / 294) * 7) / 7 - 1;
  let py = Math.floor(fract(j / 49) * 7) / 7 - 1;
  let pz = Math.floor(fract(j / 7) * 7) / 7 - 1;
  const pw = 1.5 - (Math.abs(px) + Math.abs(py) + Math.abs(pz));
  if (pw < 0) {
    px += px < 0 ? 1 : -1;
    py += py < 0 ? 1 : -1;
    pz += pz < 0 ? 1 : -1;
  }
  const norm = taylorInvSqrt(px * px + py * py + pz * pz + pw * pw);
  return (px * x + py * y + pz * z + pw * w) * norm;
}

function snoise4(vx: number, vy: number, vz: number, vw: number): number {
  const F4 = 0.30901699437494745;
  const C0 = 0.138196601125011;
  const C1 = 0.276393202250021;
  const C2 = 0.414589803375032;
  const C3 = -0.447213595499958;

  const s = (vx + vy + vz + vw) * F4;
  const ix = Math.floor(vx + s);
  const iy = Math.floor(vy + s);
  const iz = Math.floor(vz + s);
  const iw = Math.floor(vw + s);
  const t = (ix + iy + iz + iw) * C0;
  const x0 = vx - ix + t;
  const y0 = vy - iy + t;
  const z0 = vz - iz + t;
  const w0 = vw - iw + t;

  let i0x = 0;
  let i0y = 0;
  let i0z = 0;
  let i0w = 0;
  if (x0 > y0) i0x++;
  else i0y++;
  if (x0 > z0) i0x++;
  else i0z++;
  if (x0 > w0) i0x++;
  else i0w++;
  if (y0 > z0) i0y++;
  else i0z++;
  if (y0 > w0) i0y++;
  else i0w++;
  if (z0 > w0) i0z++;
  else i0w++;

  const i1x = i0x >= 3 ? 1 : 0;
  const i1y = i0y >= 3 ? 1 : 0;
  const i1z = i0z >= 3 ? 1 : 0;
  const i1w = i0w >= 3 ? 1 : 0;
  const i2x = i0x >= 2 ? 1 : 0;
  const i2y = i0y >= 2 ? 1 : 0;
  const i2z = i0z >= 2 ? 1 : 0;
  const i2w = i0w >= 2 ? 1 : 0;
  const i3x = i0x >= 1 ? 1 : 0;
  const i3y = i0y >= 1 ? 1 : 0;
  const i3z = i0z >= 1 ? 1 : 0;
  const i3w = i0w >= 1 ? 1 : 0;

  const x1 = x0 - i1x + C0;
  const y1 = y0 - i1y + C0;
  const z1 = z0 - i1z + C0;
  const w1 = w0 - i1w + C0;
  const x2 = x0 - i2x + C1;
  const y2 = y0 - i2y + C1;
  const z2 = z0 - i2z + C1;
  const w2 = w0 - i2w + C1;
  const x3 = x0 - i3x + C2;
  const y3 = y0 - i3y + C2;
  const z3 = z0 - i3z + C2;
  const w3 = w0 - i3w + C2;
  const x4 = x0 + C3;
  const y4 = y0 + C3;
  const z4 = z0 + C3;
  const w4 = w0 + C3;

  const mx = mod289(ix);
  const my = mod289(iy);
  const mz = mod289(iz);
  const mw = mod289(iw);

  const j0 = permute(permute(permute(permute(mw) + mz) + my) + mx);
  const j1 = permute(permute(permute(permute(mw + i1w) + mz + i1z) + my + i1y) + mx + i1x);
  const j2 = permute(permute(permute(permute(mw + i2w) + mz + i2z) + my + i2y) + mx + i2x);
  const j3 = permute(permute(permute(permute(mw + i3w) + mz + i3z) + my + i3y) + mx + i3x);
  const j4 = permute(permute(permute(permute(mw + 1) + mz + 1) + my + 1) + mx + 1);

  let sum = 0;
  const m0 = 0.6 - (x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0);
  if (m0 > 0) sum += m0 * m0 * (m0 * m0) * grad4Dot(j0, x0, y0, z0, w0);
  const m1 = 0.6 - (x1 * x1 + y1 * y1 + z1 * z1 + w1 * w1);
  if (m1 > 0) sum += m1 * m1 * (m1 * m1) * grad4Dot(j1, x1, y1, z1, w1);
  const m2 = 0.6 - (x2 * x2 + y2 * y2 + z2 * z2 + w2 * w2);
  if (m2 > 0) sum += m2 * m2 * (m2 * m2) * grad4Dot(j2, x2, y2, z2, w2);
  const m3 = 0.6 - (x3 * x3 + y3 * y3 + z3 * z3 + w3 * w3);
  if (m3 > 0) sum += m3 * m3 * (m3 * m3) * grad4Dot(j3, x3, y3, z3, w3);
  const m4 = 0.6 - (x4 * x4 + y4 * y4 + z4 * z4 + w4 * w4);
  if (m4 > 0) sum += m4 * m4 * (m4 * m4) * grad4Dot(j4, x4, y4, z4, w4);
  return 49 * sum;
}

function fractal401(vx: number, vy: number, vz: number, vw: number, octaves: number): number {
  let totalAmplitude = 0;
  let value = 0;
  let amp = 1;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    totalAmplitude += amp;
    value += (snoise4(vx * freq, vy * freq, vz * freq, vw * freq) + 1) * 0.5 * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / totalAmplitude;
}

function parseHexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Paint a 2D orthographic turbulent-band disc matching the 3D gas-giant shader palette. */
export function paintGasGiantDisc(bodyId: string, variant: GasGiantVariant = "giant", size = 128): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const colors = gasGiantColorsFor(bodyId, variant);
  const c1 = parseHexRgb(colors.mainColor1);
  const c2 = parseHexRgb(colors.mainColor2);
  const cd = parseHexRgb(colors.darkColor);
  const seed = gasGiantSeedFor(bodyId);
  const warpOctaves = variant === "ice" ? 3 : 5;

  // Precompute 1D color band lookup over latitude ± warping in [-7.5, 7.5].
  const lutN = 512;
  const lutMin = -7.5;
  const lutSpan = 15;
  const colorLut = new Float32Array(lutN);
  for (let i = 0; i < lutN; i++) {
    const t = lutMin + (i / (lutN - 1)) * lutSpan;
    colorLut[i] = fractal401(t, seed, -seed, seed, 3);
  }
  const sampleBand = (v: number): number => {
    const u = Math.max(0, Math.min(lutN - 1, ((v - lutMin) / lutSpan) * (lutN - 1)));
    const i0 = Math.floor(u);
    const i1 = Math.min(lutN - 1, i0 + 1);
    return colorLut[i0]! + (colorLut[i1]! - colorLut[i0]!) * (u - i0);
  };

  const image = ctx.createImageData(size, size);
  const out = image.data;
  for (let py = 0; py < size; py++) {
    const ny = 1 - ((py + 0.5) / size) * 2;
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) / size) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      const alpha = Math.max(0, Math.min(1, (1 - dist) * (size * 0.5) + 0.5));
      if (alpha <= 0) continue;

      const sx = dist > 1 ? nx / dist : nx;
      const sy = dist > 1 ? ny / dist : ny;
      const sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
      const latitude = sy * 5;
      const warping = fractal401(sx * 2, sy * 5, sz * 2, seed, warpOctaves) * 2;
      const t1 = smoothstep(0.4, 0.6, sampleBand(latitude + warping));
      const t2 = smoothstep(0.2, 0.8, sampleBand(latitude - warping));

      const o = 4 * (py * size + px);
      for (let ch = 0; ch < 3; ch++) {
        const base = c1[ch]! + (cd[ch]! - c1[ch]!) * t1;
        out[o + ch] = Math.round(base + (c2[ch]! - base) * t2);
      }
      out[o + 3] = Math.round(255 * alpha);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Paint a 2:1 equirectangular gas-giant texture, 512 px wide by default, matching the disc palette. */
export function paintGasGiantEquirect(
  bodyId: string,
  variant: GasGiantVariant = "giant",
  width = 512
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width >> 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const colors = gasGiantColorsFor(bodyId, variant);
  const c1 = parseHexRgb(colors.mainColor1);
  const c2 = parseHexRgb(colors.mainColor2);
  const cd = parseHexRgb(colors.darkColor);
  const seed = gasGiantSeedFor(bodyId);
  const warpOctaves = variant === "ice" ? 3 : 5;

  const lutN = 512;
  const lutMin = -7.5;
  const lutSpan = 15;
  const colorLut = new Float32Array(lutN);
  for (let i = 0; i < lutN; i++) {
    const t = lutMin + (i / (lutN - 1)) * lutSpan;
    colorLut[i] = fractal401(t, seed, -seed, seed, 3);
  }
  const sampleBand = (v: number): number => {
    const u = Math.max(0, Math.min(lutN - 1, ((v - lutMin) / lutSpan) * (lutN - 1)));
    const i0 = Math.floor(u);
    const i1 = Math.min(lutN - 1, i0 + 1);
    return colorLut[i0]! + (colorLut[i1]! - colorLut[i0]!) * (u - i0);
  };

  const height = canvas.height;
  const image = ctx.createImageData(width, height);
  const out = image.data;
  for (let py = 0; py < height; py++) {
    const lat = (0.5 - (py + 0.5) / height) * Math.PI;
    const cosLat = Math.cos(lat);
    const sy = Math.sin(lat);
    for (let px = 0; px < width; px++) {
      const lon = ((px + 0.5) / width) * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sz = cosLat * Math.sin(lon);
      const latitude = sy * 5;
      const warping = fractal401(sx * 2, sy * 5, sz * 2, seed, warpOctaves) * 2;
      const t1 = smoothstep(0.4, 0.6, sampleBand(latitude + warping));
      const t2 = smoothstep(0.2, 0.8, sampleBand(latitude - warping));
      const o = 4 * (py * width + px);
      for (let ch = 0; ch < 3; ch++) {
        const base = c1[ch]! + (cd[ch]! - c1[ch]!) * t1;
        out[o + ch] = Math.round(base + (c2[ch]! - base) * t2);
      }
      out[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** A lit, banded gas-giant shell; update `uniforms.starPosition` when the star moves. */
export function createGasGiantMaterial(options: GasGiantMaterialOptions): THREE.ShaderMaterial {
  const variant = options.variant ?? "giant";
  const colors = gasGiantColorsFor(options.bodyId, variant);
  return new THREE.ShaderMaterial({
    uniforms: {
      seed: { value: gasGiantSeedFor(options.bodyId) },
      mainColor1: { value: new THREE.Color(colors.mainColor1) },
      mainColor2: { value: new THREE.Color(colors.mainColor2) },
      darkColor: { value: new THREE.Color(colors.darkColor) },
      starPosition: { value: (options.starPosition ?? new THREE.Vector3(-5, 1, -5)).clone() }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: fragmentShader(variant === "ice" ? 3 : 5)
  });
}
