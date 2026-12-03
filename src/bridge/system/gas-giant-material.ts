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

/** A lit, banded gas-giant shell; update `uniforms.starPosition` when the star moves. */
export function createGasGiantMaterial(options: GasGiantMaterialOptions): THREE.ShaderMaterial {
  const variant = options.variant ?? "giant";
  const colors = gasGiantColorsFor(options.bodyId, variant);
  return new THREE.ShaderMaterial({
    uniforms: {
      seed: { value: parseInt(fnv1aHex(options.bodyId).slice(0, 6), 16) % 1000 },
      mainColor1: { value: new THREE.Color(colors.mainColor1) },
      mainColor2: { value: new THREE.Color(colors.mainColor2) },
      darkColor: { value: new THREE.Color(colors.darkColor) },
      starPosition: { value: (options.starPosition ?? new THREE.Vector3(-5, 1, -5)).clone() }
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: fragmentShader(variant === "ice" ? 3 : 5)
  });
}
