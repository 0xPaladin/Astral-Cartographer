import { createRng, type Rng } from "@/model/physical/astral-system/rng";
import type { OrogenClimateData, OrogenRiversData } from "../orogen-spec";
import type { SkinWorldData } from "../world-data";
import { hashSkinSpec, normalizeSkinSpec, type SkinArchetype, type SkinSpec } from "./skin-spec";

const DEG = Math.PI / 180;
/** Craters per 1024×512 raster at full cratering, before the archetype's own age is considered. */
const CRATER_SATURATION: Record<SkinArchetype, number> = {
  lunar: 9000,
  martian: 6000,
  icy_moon: 1400,
  titan: 600,
  volcanic: 1500
};

// ── value noise on the unit sphere (seamless: the position carries it) ──────────

function hash3(seed: number, x: number, y: number, z: number): number {
  let h = seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function noise3(seed: number, x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const fz = smooth(z - zi);
  const c = (dx: number, dy: number, dz: number) => hash3(seed, xi + dx, yi + dy, zi + dz);
  const x00 = mix(c(0, 0, 0), c(1, 0, 0), fx);
  const x10 = mix(c(0, 1, 0), c(1, 1, 0), fx);
  const x01 = mix(c(0, 0, 1), c(1, 0, 1), fx);
  const x11 = mix(c(0, 1, 1), c(1, 1, 1), fx);
  return mix(mix(x00, x10, fy), mix(x01, x11, fy), fz);
}

function fbm3(seed: number, x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(seed + o * 1013, x * freq, y * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// ── the raster ─────────────────────────────────────────────────────────────────

interface SkinRaster {
  w: number;
  h: number;
  heightM: Int16Array;
  ocean: Uint8Array;
  water: Uint8Array;
  tAnnualC: Float32Array;
  craters: number;
}

interface Grid {
  w: number;
  h: number;
  elev: Float32Array;
  age: Float32Array;
  lonDeg: Float32Array;
  latDeg: Float32Array;
  cosLat: Float32Array;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function makeGrid(w: number): Grid {
  const h = w >> 1;
  const lonDeg = new Float32Array(w);
  const latDeg = new Float32Array(h);
  const cosLat = new Float32Array(h);
  for (let x = 0; x < w; x++) lonDeg[x] = -180 + ((x + 0.5) / w) * 360;
  for (let y = 0; y < h; y++) {
    latDeg[y] = 90 - ((y + 0.5) / h) * 180;
    cosLat[y] = Math.max(0.05, Math.cos(latDeg[y]! * DEG));
  }
  return {
    w,
    h,
    elev: new Float32Array(w * h),
    age: new Float32Array(w * h).fill(1),
    lonDeg,
    latDeg,
    cosLat
  };
}

/** Paint base relief from sphere noise: broad highlands and basins. */
function paintBase(g: Grid, archetype: SkinArchetype, noiseSeed: number): void {
  const scale = 2.6;
  for (let y = 0; y < g.h; y++) {
    const lat = g.latDeg[y]!;
    const sl = Math.sin(lat * DEG);
    const cl = Math.cos(lat * DEG);
    for (let x = 0; x < g.w; x++) {
      const lr = g.lonDeg[x]! * DEG;
      const n = fbm3(noiseSeed, cl * Math.cos(lr) * scale + 11, sl * scale - 7, cl * Math.sin(lr) * scale + 3, 4);
      const relief = (n - 0.5) * 2;
      let base = 0;
      switch (archetype) {
        case "lunar":
          base = 1300 + relief * 1500;
          break;
        case "martian": {
          // Mars-like northern lowlands vs. southern highlands, blended across a gently warped boundary.
          const boundary = sl + relief * 0.28;
          const highland = 1 - smooth(clamp((boundary + 0.35) / 0.7, 0, 1));
          base = 100 + highland * 2200 + relief * 650;
          break;
        }
        case "icy_moon":
          base = 120 + relief * 60;
          break;
        case "titan":
          base = 260 + relief * 120;
          break;
        case "volcanic":
          base = 700 + relief * 1400;
          break;
      }
      g.elev[y * g.w + x] = base;
    }
  }
}

/** A disc stamp in equirectangular space: `apply` returns the height delta at `r` (0 at the centre, 1 at the rim). */
function stampDisc(
  g: Grid,
  lon0: number,
  lat0: number,
  radiusDeg: number,
  apply: (r: number, idx: number) => number,
  margin = 1.3
): void {
  const outer = radiusDeg * margin;
  const y0 = Math.max(0, Math.floor(((90 - lat0 - outer) / 180) * g.h));
  const y1 = Math.min(g.h - 1, Math.ceil(((90 - lat0 + outer) / 180) * g.h));
  for (let y = y0; y <= y1; y++) {
    const dy = g.latDeg[y]! - lat0;
    if (Math.abs(dy) > outer) continue;
    const cos = g.cosLat[y]!;
    const halfLon = outer / cos;
    const row = y * g.w;
    if (halfLon >= 180) {
      for (let x = 0; x < g.w; x++) {
        const r = Math.hypot((g.lonDeg[x]! - lon0) * cos, dy) / radiusDeg;
        if (r <= margin) g.elev[row + x] += apply(r, row + x);
      }
      continue;
    }
    const cx = Math.round(((lon0 + 180) / 360) * g.w);
    const steps = Math.ceil((halfLon / 360) * g.w);
    for (let dx = -steps; dx <= steps; dx++) {
      const x = (((cx + dx) % g.w) + g.w) % g.w;
      const dLon = ((g.lonDeg[x]! - lon0 + 540) % 360) - 180;
      const r = Math.hypot(dLon * cos, dy) / radiusDeg;
      if (r <= margin) g.elev[row + x] += apply(r, row + x);
    }
  }
}

/** An oriented ellipse stamp, the shape of a rift, a crack or a dune ridge. */
function stampEllipse(
  g: Grid,
  lon0: number,
  lat0: number,
  rxDeg: number,
  ryDeg: number,
  angleRad: number,
  apply: (r: number, idx: number) => number
): void {
  const reach = Math.max(rxDeg, ryDeg) * 1.2;
  const y0 = Math.max(0, Math.floor(((90 - lat0 - reach) / 180) * g.h));
  const y1 = Math.min(g.h - 1, Math.ceil(((90 - lat0 + reach) / 180) * g.h));
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  for (let y = y0; y <= y1; y++) {
    const dy = g.latDeg[y]! - lat0;
    if (Math.abs(dy) > reach) continue;
    const cos = g.cosLat[y]!;
    const halfLon = reach / cos;
    const row = y * g.w;
    const cx = Math.round(((lon0 + 180) / 360) * g.w);
    const steps = Math.ceil((halfLon / 360) * g.w);
    for (let dx = -steps; dx <= steps; dx++) {
      const x = (((cx + dx) % g.w) + g.w) % g.w;
      const dLon = ((g.lonDeg[x]! - lon0 + 540) % 360) - 180;
      const u = (dLon * cos * cosA + dy * sinA) / rxDeg;
      const v = (-dLon * cos * sinA + dy * cosA) / ryDeg;
      const r = Math.hypot(u, v);
      if (r <= 1.2) g.elev[row + x] += apply(r, row + x);
    }
  }
}

function addCraters(g: Grid, rng: Rng, count: number, minRadius: number, maxRadius: number): number {
  let placed = 0;
  for (let i = 0; i < count; i++) {
    const lat = Math.asin(2 * rng.next() - 1) / DEG;
    const lon = rng.next() * 360 - 180;
    const radius = Math.min(maxRadius, minRadius / Math.sqrt(Math.max(1e-6, rng.next())));
    const cx = ((Math.floor(((lon + 180) / 360) * g.w) % g.w) + g.w) % g.w;
    const cy = clamp(Math.floor(((90 - lat) / 180) * g.h), 0, g.h - 1);
    if (rng.next() > g.age[cy * g.w + cx]!) continue;
    placed++;
    const depth = Math.min(9000, radius * 111.32 * 0.12 * 1000 * (0.6 + rng.next() * 0.8));
    const centralPeak = depth > 3000;
    stampDisc(g, lon, lat, radius, r => {
      if (r <= 1) {
        const bowl = -depth * (1 - r * r);
        const rim = depth * 0.32 * Math.exp(-(((r - 0.93) / 0.18) ** 2));
        const peak = centralPeak ? depth * 0.35 * Math.exp(-((r / 0.2) ** 2)) : 0;
        return bowl + rim + peak;
      }
      return depth * 0.06 * Math.exp(-(((r - 1) / 0.25) ** 2));
    });
  }
  return placed;
}

function paintLandforms(g: Grid, archetype: SkinArchetype, rng: Rng): void {
  switch (archetype) {
    case "lunar": {
      const maria = 3 + Math.floor(rng.next() * 4);
      for (let m = 0; m < maria; m++) {
        const lon = rng.next() * 360 - 180;
        const lat = (rng.next() - 0.5) * 70;
        const radius = 7 + rng.next() * 9;
        const floor = -2500 - rng.next() * 900;
        stampDisc(g, lon, lat, radius, (r, idx) => {
          g.age[idx] = Math.min(g.age[idx]!, 0.12);
          const t = clamp(1 - r, 0, 1);
          return (floor - g.elev[idx]!) * smooth(t) + (rng.next() - 0.5) * 90;
        });
      }
      break;
    }
    case "martian": {
      const shields = 2 + Math.floor(rng.next() * 3);
      for (let s = 0; s < shields; s++) {
        const lon = rng.next() * 360 - 180;
        const lat = -20 + rng.next() * 50;
        const radius = 3 + rng.next() * 3;
        const height = 4000 + rng.next() * 5000;
        stampDisc(g, lon, lat, radius, r => {
          const cone = height * (1 - r) ** 1.6;
          const caldera = r < 0.12 ? -height * 0.22 * (1 - r / 0.12) : 0;
          return r < 1 ? cone + caldera : 0;
        });
      }
      const riftLon = rng.next() * 360 - 180;
      stampEllipse(g, riftLon, -8, 12 + rng.next() * 10, 0.8 + rng.next() * 0.6, rng.next() * Math.PI, r =>
        r < 1 ? -3200 * (1 - r) ** 1.3 : 0
      );
      break;
    }
    case "icy_moon": {
      const cracks = 30 + Math.floor(rng.next() * 24);
      for (let c = 0; c < cracks; c++) {
        const lon = rng.next() * 360 - 180;
        const lat = (rng.next() - 0.5) * 170;
        const rx = 20 + rng.next() * 45;
        const ry = 0.18 + rng.next() * 0.4;
        stampEllipse(g, lon, lat, rx, ry, rng.next() * Math.PI, r => {
          const ridge = 190 * Math.exp(-(((r - 0.82) / 0.14) ** 2));
          const trough = r < 0.6 ? -240 * (1 - r / 0.6) : 0;
          return ridge + trough;
        });
      }
      break;
    }
    case "titan": {
      for (let y = 0; y < g.h; y++) {
        if (Math.abs(g.latDeg[y]!) > 35) continue;
        for (let x = 0; x < g.w; x++) {
          const ph = (g.lonDeg[x]! * 44 + g.latDeg[y]! * 7) * DEG;
          g.elev[y * g.w + x] += 70 * Math.sin(ph) + 40 * Math.sin(ph * 0.37 + 1.7);
        }
      }
      break;
    }
    case "volcanic": {
      const calderas = 5 + Math.floor(rng.next() * 5);
      for (let c = 0; c < calderas; c++) {
        const lon = rng.next() * 360 - 180;
        const lat = Math.asin(2 * rng.next() - 1) / DEG;
        const radius = 2.5 + rng.next() * 4;
        const depth = 1200 + rng.next() * 2200;
        stampDisc(g, lon, lat, radius, r => {
          if (r > 1) return 0;
          const rim = depth * 0.5 * Math.exp(-(((r - 0.9) / 0.18) ** 2));
          const floor = r < 0.6 ? -depth * (1 - r / 0.6) : 0;
          return rim + floor;
        });
      }
      break;
    }
  }
}

function floodLiquids(g: Grid, archetype: SkinArchetype, liquids: number): Uint8Array {
  const water = new Uint8Array(g.w * g.h);
  if (liquids <= 0) return water;
  const eligible = (y: number): boolean => (archetype === "titan" ? Math.abs(g.latDeg[y]!) > 55 : true);
  const heights: number[] = [];
  for (let y = 0; y < g.h; y++) {
    if (!eligible(y)) continue;
    for (let x = 0; x < g.w; x++) heights.push(g.elev[y * g.w + x]!);
  }
  if (!heights.length) return water;
  heights.sort((a, b) => a - b);
  const level = heights[Math.floor(clamp(liquids, 0, 1) * (heights.length - 1))]!;
  for (let y = 0; y < g.h; y++) {
    if (!eligible(y)) continue;
    for (let x = 0; x < g.w; x++) {
      const idx = y * g.w + x;
      if (g.elev[idx]! <= level) {
        g.elev[idx] = level - 40;
        water[idx] = 1;
      }
    }
  }
  return water;
}

function generateSkinRaster(spec: SkinSpec, width: number): SkinRaster {
  const g = makeGrid(width);
  const rng = createRng(`${spec.seed}/${spec.archetype}/skin`);
  const noiseSeed = (parseInt(hashSkinSpec(spec).slice(0, 8), 16) ^ 0x5f3a91) | 0;
  paintBase(g, spec.archetype, noiseSeed);
  paintLandforms(g, spec.archetype, rng);
  const areaScale = (g.w * g.h) / (1024 * 512);
  const craterCount = Math.round(CRATER_SATURATION[spec.archetype] * spec.cratering * areaScale);
  const craters = addCraters(g, rng, craterCount, 0.22, 14);
  const water = floodLiquids(g, spec.archetype, spec.liquids);

  const heightM = new Int16Array(g.w * g.h);
  const tAnnualC = new Float32Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    const lat = g.latDeg[y]!;
    const temp = spec.tempC + (spec.tempSpread / 2) * Math.cos(lat * DEG);
    for (let x = 0; x < g.w; x++) {
      const idx = y * g.w + x;
      heightM[idx] = clamp(Math.round(g.elev[idx]!), -32000, 32000);
      tAnnualC[idx] = temp + (fbm3(noiseSeed + 7, x / 90, y / 90, 0.5, 2) - 0.5) * 3;
    }
  }
  return {
    w: g.w,
    h: g.h,
    heightM,
    ocean: new Uint8Array(g.w * g.h),
    water,
    tAnnualC,
    craters
  };
}

// ── the world object ───────────────────────────────────────────────────────────

function emptyRivers(): OrogenRiversData {
  return {
    start: new Int32Array(0),
    lat: new Float32Array(0),
    lon: new Float32Array(0),
    q: new Float32Array(0),
    season: new Float32Array(0)
  };
}

function seasonalGrid(): OrogenClimateData["T"] {
  return { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) };
}

function buildClimate(raster: SkinRaster): OrogenClimateData {
  const tAnnual = new Int16Array(raster.w * raster.h);
  for (let i = 0; i < tAnnual.length; i++) {
    tAnnual[i] = clamp(Math.round(raster.tAnnualC[i]! * 100), -32000, 32000);
  }
  return {
    grid: { w: raster.w, h: raster.h },
    T: seasonalGrid(),
    Tsea: seasonalGrid(),
    P: seasonalGrid(),
    slp: seasonalGrid(),
    u: seasonalGrid(),
    v: seasonalGrid(),
    currentU: seasonalGrid(),
    currentV: seasonalGrid(),
    sea: new Uint8Array(0),
    sstAnom: seasonalGrid(),
    ice: new Uint8Array(0),
    seaIce: seasonalGrid(),
    upwelling: seasonalGrid(),
    orographic: new Float32Array(0),
    orographicSeasons: { jan: new Float32Array(0), jul: new Float32Array(0) },
    iceSheet: new Float32Array(0),
    snow: seasonalGrid(),
    itcz: seasonalGrid(),
    raster: {
      w: raster.w,
      h: raster.h,
      koppen: new Uint8Array(raster.w * raster.h),
      tAnnual,
      pAnnual: new Uint16Array(raster.w * raster.h)
    }
  };
}

/** Build a skin world: pure, deterministic, and cheap enough for the worker. */
export function runSkinGeneration(input: unknown, options: { rasterWidth?: number } = {}): SkinWorldData {
  const spec = normalizeSkinSpec(input);
  const started = performance.now();
  const raster = generateSkinRaster(spec, options.rasterWidth ?? 1024);
  const cacheKey = hashSkinSpec(spec);
  return {
    kind: "skin",
    cacheKey,
    spec,
    numericSeed: parseInt(cacheKey.slice(0, 8), 16),
    antimeridianLon: 0,
    raster: {
      w: raster.w,
      h: raster.h,
      heightM: raster.heightM,
      ocean: raster.ocean,
      water: raster.water,
      geology: null,
      farming: null
    },
    rivers: emptyRivers(),
    climate: buildClimate(raster),
    stats: { archetype: spec.archetype, craters: raster.craters, liquids: spec.liquids },
    timingsMs: { total: Math.round(performance.now() - started) }
  };
}

/** Every unique ArrayBuffer inside a skin world, for zero-copy worker transfer. */
export function collectSkinTransfers(world: SkinWorldData): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  const add = (view: ArrayBufferView | null | undefined) => {
    if (view?.buffer instanceof ArrayBuffer) buffers.add(view.buffer);
  };
  add(world.raster.heightM);
  add(world.raster.ocean);
  add(world.raster.water);
  add(world.climate.raster?.koppen);
  add(world.climate.raster?.tAnnual);
  add(world.climate.raster?.pAnnual);
  return [...buffers];
}
