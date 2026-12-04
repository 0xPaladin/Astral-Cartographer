import { z } from "zod";
import { fnv1aHex } from "./hash";

// Bump whenever generation output changes: the cache key includes this.
export const OROGEN_ENGINE_VERSION = 4;
/** W/m² at Earth's orbit; the default the Orogen patch uses when a spec sets no solar constant. */
export const EARTH_SOLAR_CONSTANT_WM2 = 1361;
/** Earth's axial tilt, Orogen's default. */
export const EARTH_TILT_DEG = 23.44;

export const OrogenQualitySchema = z.enum(["preview", "fast", "balanced", "high"]);
export type OrogenQuality = z.infer<typeof OrogenQualitySchema>;

export const OrogenTerrainDetailSchema = z.enum(["preview", "fast", "balanced", "high"]);
export type OrogenTerrainDetail = z.infer<typeof OrogenTerrainDetailSchema>;

export const OrogenPlatesSpecSchema = z.object({
  count: z.number().int().min(4).max(120).default(80),
  continents: z.number().int().min(1).max(10).default(4),
  continentSizeVariety: z.number().min(0).max(1).default(0.35),
  landCoverage: z.number().min(0.05).max(0.95).default(0.3),
  irregularity: z.number().min(0).max(1).default(0.75)
});

export const OrogenSculptSpecSchema = z.object({
  roughness: z.number().min(0).max(0.5).default(0.4),
  terrainWarp: z.number().min(0).max(1).default(0.75),
  smoothing: z.number().min(0).max(1).default(0.1),
  glacialErosion: z.number().min(0).max(1).default(0.5),
  hydraulicErosion: z.number().min(0).max(1).default(0.5),
  thermalErosion: z.number().min(0).max(1).default(0.1),
  ridgeSharpening: z.number().min(0).max(1).default(0.5)
});

export const OrogenClimateSpecSchema = z.object({
  greenhouseWm2: z.number().min(-30).max(30).default(0),
  precipScale: z.number().min(0.5).max(1.5).default(1),
  /** W/m² at the planet (Earth's 1361 at home); absent keeps Orogen's Earth default */
  solarConstantWm2: z.number().min(300).max(3000).optional(),
  /** axial tilt in degrees; absent keeps Orogen's 23.44 */
  tiltDeg: z.number().min(0).max(60).optional(),
  /** hours per rotation; absent keeps Orogen's Earth day (24) */
  rotationPeriodHours: z.number().min(1).max(240).optional(),
  /** days per orbit, for the seasonal cycle; absent keeps Orogen's Earth year */
  yearLengthDays: z.number().min(0.5).max(100000).optional()
});

export const OrogenSpecSchema = z.object({
  seed: z.string().trim().min(1).default("424242"),
  quality: OrogenQualitySchema.default("fast"),
  terrainDetail: OrogenTerrainDetailSchema.default("fast"),
  plates: OrogenPlatesSpecSchema.default(() => OrogenPlatesSpecSchema.parse({})),
  sculpt: OrogenSculptSpecSchema.default(() => OrogenSculptSpecSchema.parse({})),
  climate: OrogenClimateSpecSchema.default(() => OrogenClimateSpecSchema.parse({})),
  antimeridianLon: z.union([z.literal("auto"), z.number().min(-180).lt(180)]).default("auto")
});

export type OrogenSpec = z.infer<typeof OrogenSpecSchema>;

/** Simulation lattice: the plate history the finished planet is carved from. */
export interface OrogenSimulationParams {
  meshCells: number;
}

/** Finish lattice: the terrain mesh and raster the finished planet is drawn from. */
export interface OrogenTerrainParams {
  terrainCells: number;
  rasterWidth: number;
}

const SIMULATION_TABLE: Record<OrogenQuality, OrogenSimulationParams> = {
  preview: { meshCells: 10000 },
  fast: { meshCells: 40000 },
  balanced: { meshCells: 100000 },
  high: { meshCells: 204000 }
};

const TERRAIN_TABLE: Record<OrogenTerrainDetail, OrogenTerrainParams> = {
  preview: { terrainCells: 40000, rasterWidth: 512 },
  fast: { terrainCells: 160000, rasterWidth: 2048 },
  balanced: { terrainCells: 320000, rasterWidth: 2048 },
  high: { terrainCells: 640000, rasterWidth: 4096 }
};

export function simulationParams(quality: OrogenQuality): OrogenSimulationParams {
  return SIMULATION_TABLE[quality];
}

export function terrainParams(detail: OrogenTerrainDetail): OrogenTerrainParams {
  return TERRAIN_TABLE[detail];
}

export function createDefaultOrogenSpec(
  seed = "424242",
  overrides?: {
    quality?: OrogenQuality;
    terrainDetail?: OrogenTerrainDetail;
    plates?: Partial<OrogenSpec["plates"]>;
    sculpt?: Partial<OrogenSpec["sculpt"]>;
    climate?: Partial<OrogenSpec["climate"]>;
    antimeridianLon?: OrogenSpec["antimeridianLon"];
  }
): OrogenSpec {
  return OrogenSpecSchema.parse({
    seed,
    ...overrides,
    plates: { ...overrides?.plates },
    sculpt: { ...overrides?.sculpt },
    climate: { ...overrides?.climate }
  });
}

export function normalizeOrogenSpec(input: unknown): OrogenSpec {
  return OrogenSpecSchema.parse(input ?? {});
}

/** Deterministic cache key for the physical Orogen simulation (independent of seam longitude). */
export function hashOrogenSpec(spec: OrogenSpec): string {
  const canonical = {
    v: OROGEN_ENGINE_VERSION,
    seed: spec.seed,
    quality: spec.quality,
    terrainDetail: spec.terrainDetail,
    plates: spec.plates,
    sculpt: spec.sculpt,
    climate: spec.climate
  };
  return fnv1aHex(JSON.stringify(canonical));
}

export interface OrogenProgress {
  stage: string;
  pct: number;
  label: string;
}

export interface OrogenMeshArrays {
  numCells: number;
  xyz: Float32Array;
  adjOffset: Int32Array;
  adjList: Int32Array;
}

export interface OrogenRiversData {
  start: Int32Array;
  lat: Float32Array;
  lon: Float32Array;
  q: Float32Array;
  season: Float32Array;
  regime?: Uint8Array;
  floodFrom?: Uint8Array;
  floodTo?: Uint8Array;
  farFed?: Uint8Array;
}

export interface OrogenDepositsRaster {
  step: number;
  w: number;
  h: number;
  cells: Int32Array;
  data: Uint8Array;
  rows: number;
  land: Uint16Array;
  shares: Float32Array;
  metalShares: Float32Array;
}

export interface OrogenGeologyRaster {
  w: number;
  h: number;
  rock: Uint8Array;
  rec: Uint16Array | Int32Array | null;
  deposits: OrogenDepositsRaster | null;
}

export interface OrogenFarmingRaster {
  w: number;
  h: number;
  soil: Uint8Array;
  rain: Uint8Array;
  warm: Uint8Array;
  flood: Uint8Array;
  canal: Uint8Array;
  slope: Uint8Array;
  wetland: Uint8Array;
  pasture: Uint8Array;
  kind: Uint8Array;
  crops?: Record<string, Uint8Array>;
}

export interface OrogenClimateRaster {
  w: number;
  h: number;
  koppen: Uint8Array;
  tAnnual: Int16Array;
  pAnnual: Uint16Array;
  stats?: Record<string, Uint8Array>;
  families?: { data: Uint8Array; count: number; w: number; h: number };
  sat?: { year: Uint8Array; jan: Uint8Array; jul: Uint8Array };
  cover?: Uint8Array;
}

export interface OrogenSeasonalGrid {
  year: Float32Array;
  jan: Float32Array;
  jul: Float32Array;
}

export interface OrogenClimateData {
  grid: { w: number; h: number };
  T: OrogenSeasonalGrid;
  Tsea: OrogenSeasonalGrid;
  P: OrogenSeasonalGrid;
  slp: OrogenSeasonalGrid;
  u: OrogenSeasonalGrid;
  v: OrogenSeasonalGrid;
  currentU: OrogenSeasonalGrid;
  currentV: OrogenSeasonalGrid;
  sea: Uint8Array;
  sstAnom: OrogenSeasonalGrid;
  ice: Uint8Array;
  seaIce: OrogenSeasonalGrid;
  upwelling: OrogenSeasonalGrid;
  orographic: Float32Array;
  orographicSeasons: { jan: Float32Array; jul: Float32Array };
  iceSheet: Float32Array;
  snow: OrogenSeasonalGrid;
  itcz: OrogenSeasonalGrid;
  raster: OrogenClimateRaster | null;
}

export interface OrogenRasterData {
  w: number;
  h: number;
  heightM: Int16Array;
  ocean: Uint8Array;
  water: Uint8Array;
  geology: OrogenGeologyRaster | null;
  farming: OrogenFarmingRaster | null;
  drivers?: Record<string, Float32Array>;
}

export interface OrogenWorldData {
  kind: "orogen";
  cacheKey: string;
  spec: OrogenSpec;
  numericSeed: number;
  antimeridianLon: number;
  mesh: OrogenMeshArrays;
  heightKm: Float32Array;
  shade: Float32Array;
  raster: OrogenRasterData;
  rivers: OrogenRiversData;
  climate: OrogenClimateData;
  stats: Record<string, unknown>;
  timingsMs: Record<string, number>;
}

/**
 * Scan the finished ocean mask to locate the meridian [-180, 180) centered in
 * the widest open-ocean corridor (weighted over populated mid/low latitudes
 * [-65, +65]) so FMG's east/west equirectangular seam stays over ocean.
 */
export function findBestAntimeridianLon(oceanMask: Uint8Array, w: number, h: number): number {
  if (w <= 0 || h <= 0 || oceanMask.length < w * h) return -180;

  const yMin = Math.max(0, Math.floor(((90 - 65) / 180) * h));
  const yMax = Math.min(h - 1, Math.ceil(((90 + 65) / 180) * h));
  const colScore = new Float64Array(w);

  for (let px = 0; px < w; px++) {
    let oceanWeight = 0;
    let totalWeight = 0;
    for (let py = yMin; py <= yMax; py++) {
      const latRad = (0.5 - (py + 0.5) / h) * Math.PI;
      const weight = Math.cos(latRad);
      totalWeight += weight;
      if (oceanMask[py * w + px]) oceanWeight += weight;
    }
    colScore[px] = totalWeight > 0 ? oceanWeight / totalWeight : 0;
  }

  // Circular triangular window over ~30 degrees of longitude to center on the widest ocean corridor.
  const halfWindow = Math.max(2, Math.round((15 / 360) * w));
  let bestPx = 0;
  let bestScore = -1;

  for (let px = 0; px < w; px++) {
    let sum = 0;
    let weightSum = 0;
    for (let dx = -halfWindow; dx <= halfWindow; dx++) {
      const col = (((px + dx) % w) + w) % w;
      const weight = 1 - Math.abs(dx) / (halfWindow + 1);
      sum += colScore[col] * weight;
      weightSum += weight;
    }
    const mean = sum / weightSum;
    // Slight tie-breaker favoring near the canonical +/-180 seam on uniform ocean worlds.
    const distFromEdge = Math.min(px, w - 1 - px) / (w * 0.5);
    const score = mean - distFromEdge * 1e-6;
    if (score > bestScore) {
      bestScore = score;
      bestPx = px;
    }
  }

  const lon = ((bestPx + 0.5) / w - 0.5) * 360;
  return Number(lon.toFixed(2));
}
