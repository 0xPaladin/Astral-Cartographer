// A lightweight world: a handful of regions with variation, before any surface map exists.
// This module is pure: no pack, cells, renderers or ambient map state.
import Delaunator from "delaunator";
import type { DemandCategory } from "@/types/economy";
import type { PlanetaryArchetype } from "@/types/planetary";
import { createRng } from "@/utils/rng";
import type { SystemCultureRegime } from "./system-society";

export type RegionDetail = "sector" | "standard" | "authored";
export type RegionTerrain = "coast" | "plain" | "forest" | "highland" | "desert" | "ice" | "sea" | "sealed";
export type RegionRole = "cradle" | "colony_multi" | "native_romantic" | "charter" | "outpost" | "ruins";
export type RegionEconomyRole = "port" | "mfg" | "local" | "rural";
export type RegionGoodId = string;

export const DEFAULT_REGION_LAND_BIAS = 0.8;

/** Pure Orogen raster snapshot for terrain-aligned region generation. */
export interface OrogenRegionRaster {
  w: number;
  h: number;
  antimeridianLon: number;
  heightM: ArrayLike<number>;
  ocean: ArrayLike<number>;
  water: ArrayLike<number>;
  /** Optional pre-classified climate terrain byte per pixel: 0 none, 1 ice, 2 desert, 3 forest, 4 plain. */
  climateTerrain?: ArrayLike<number>;
}

export interface RegionGood {
  id: RegionGoodId;
  name: string;
  unit: string;
  kind: "raw" | "manufactured";
  tags: string[];
  /** relative value per unit, for sorting and product aggregation only */
  value: number;
  carriage: number;
  offworld: boolean;
  demand: Partial<Record<DemandCategory, number>>;
  icon: string;
  color: string;
  /** the surface good name this region good maps to when a world is promoted */
  surfaceName: string;
  regimes: readonly Exclude<SystemCultureRegime, "auto">[];
}

export interface WorldTradeFlow {
  fromRegionId: string;
  toRegionId: string;
  goodId: RegionGoodId;
  units: number;
  /** road / sea / orbital × region-graph distance */
  cost: number;
}

export interface RegionEconomy {
  regime: SystemCultureRegime;
  /** where the block came from: a local simulation, the system snapshot, or qualitative wildlands */
  source?: "generated" | "system" | "wildland";
  goods: RegionGoodId[];
  /** region ids that act as markets, or as ports for a system snapshot */
  markets: string[];
  trade: WorldTradeFlow[];
  measured: boolean;
}

export interface WorldRegion {
  id: string;
  name?: string;
  x: number;
  y: number;
  /** Canonical geographic longitude [-180, 180) and latitude [-90, 90] when projected from Orogen. */
  lon?: number;
  lat?: number;
  areaKm2: number;
  /** 0–100: how well people can live here; sealed sites score as habitat viability */
  suitability: number;
  terrain: RegionTerrain;
  /** the primary economy role in a system snapshot or wildland gateway */
  economyRole?: RegionEconomyRole;
  resource?: RegionGoodId;
  produces?: RegionGoodId[];
  needs?: RegionGoodId[];
  exportGoods?: RegionGoodId[];
  importGoods?: RegionGoodId[];
  marketId?: string;
  production?: Record<RegionGoodId, number>;
  /** mapped sector deposit counts for the goods this region produces */
  deposits?: Record<RegionGoodId, number>;
  /** units of a good landed through this port */
  imports?: Record<RegionGoodId, number>;
  /** units of a good shipped through this port */
  exports?: Record<RegionGoodId, number>;
  demand?: Record<RegionGoodId, number>;
  stock?: Record<RegionGoodId, number>;
  /** 0–1 */
  prosperity?: number;
  /** 0–1 */
  corruption?: number;
  offworldLinks?: string[];
  /** abstract region credits */
  product?: number;
  neighbours: string[];
  cultureId?: string;
  stateId?: string;
  burgId?: string;
  /** share of the world's population, 0..1; regions sum to 1 */
  populationShare?: number;
  population: number;
}

export interface WorldBurg {
  id: string;
  regionId: string;
  name: string;
  population: number;
  kind: "capital" | "city" | "town" | "port" | "station" | "outpost";
  cultureId?: string;
  stateId?: string;
  site: "harbor" | "river" | "mine" | "farmland" | "crossroads" | "sealed-habitat";
  production?: Record<RegionGoodId, number>;
  demand?: Record<RegionGoodId, number>;
  marketId?: string;
}

export interface WorldRoute {
  from: string;
  to: string;
  kind: "road" | "sea" | "orbital";
}

export interface WorldRegionMap {
  bodyId: string;
  seed: string;
  detail: RegionDetail;
  regions: WorldRegion[];
  burgs: WorldBurg[];
  cultures: string[];
  states: string[];
  routes: WorldRoute[];
  economy?: RegionEconomy;
  measured: boolean;
  centerLonDeg?: number;
  terrainSource?: "abstract" | "orogen";
  landBias?: number;
}

export interface RegionCountInput {
  hi: number;
  archetype: PlanetaryArchetype | "gas_giant";
  landAreaKm2: number;
  detail: RegionDetail;
  role?: RegionRole;
}

export interface RegionFoundationInput extends RegionCountInput {
  bodyId: string;
  seed: string;
  hydrographics?: number;
  orogen?: OrogenRegionRaster;
  /** 0 = uniform spherical sampling, 1 = 100% land-biased sampling. */
  landBias?: number;
}

interface RegionDetailRule {
  factor: number;
  min: number;
  max: number;
  burgRatio: number;
  burgMin: number;
  burgMax: number;
}

const EARTH_LAND_KM2 = 148_940_000;
const HI_BASE = [24, 16, 8, 4, 2, 1] as const;
const HI_SUITABILITY = [86, 68, 38, 16, 4, 1] as const;
const ARCHETYPE_COUNT_FACTOR: Record<PlanetaryArchetype | "gas_giant", number> = {
  terran: 1,
  martian: 0.8,
  volcanic: 0.7,
  lunar: 0.6,
  icy_moon: 0.5,
  titan: 0.4,
  gas_giant: 0
};
const ARCHETYPE_SUITABILITY: Record<PlanetaryArchetype | "gas_giant", number> = {
  terran: 6,
  martian: -6,
  volcanic: -8,
  lunar: -12,
  icy_moon: -12,
  titan: -14,
  gas_giant: 0
};
const ROLE_BURG_FACTOR: Record<RegionRole, number> = {
  cradle: 1.2,
  native_romantic: 1,
  colony_multi: 0.8,
  charter: 0.45,
  outpost: 0.2,
  ruins: 0
};
const DETAIL_RULES: Record<RegionDetail, RegionDetailRule> = {
  sector: { factor: 0.5, min: 4, max: 16, burgRatio: 0.6, burgMin: 4, burgMax: 12 },
  standard: { factor: 1, min: 12, max: 48, burgRatio: 0.8, burgMin: 12, burgMax: 32 },
  authored: { factor: 1.8, min: 32, max: 120, burgRatio: 1, burgMin: 30, burgMax: 80 }
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round = (value: number): number => Math.round(value);
const hiIndex = (hi: number): number => clamp(Math.round(hi), 1, 6) - 1;

/** How many regions a world gets from its size, habitability and detail level. */
export function regionCount(input: RegionCountInput): number {
  if (input.archetype === "gas_giant" || input.hi >= 6) return 0;
  // Airless rocks get a sealed hub or two, never four regions because a detail floor says so.
  if (input.hi >= 5) return input.detail === "sector" ? 1 : 2;
  const rule = DETAIL_RULES[input.detail];
  const landFactor = clamp(input.landAreaKm2 / EARTH_LAND_KM2, 0.25, 3);
  const base = HI_BASE[hiIndex(input.hi)]! * (ARCHETYPE_COUNT_FACTOR[input.archetype] ?? 1) * landFactor;
  const raw = round(base * rule.factor);
  const floor = Math.min(rule.min, round(base));
  return clamp(raw, floor, rule.max);
}

/** How many burgs a world's requested regions and role justify. Never more than one per region. */
export function burgCount(input: RegionCountInput): number {
  if (input.role === "ruins") return 0;
  const regions = regionCount(input);
  if (!regions) return 0;
  const rule = DETAIL_RULES[input.detail];
  const roleFactor = ROLE_BURG_FACTOR[input.role ?? "colony_multi"];
  const roleMin = input.role === "outpost" ? 1 : input.role === "charter" ? 2 : rule.burgMin;
  const min = Math.min(regions, roleMin);
  const max = Math.min(regions, rule.burgMax);
  return clamp(round(regions * rule.burgRatio * roleFactor), min, max);
}

/** The world's region map before burgs, cultures and states are placed. */
export function buildRegionFoundation(input: RegionFoundationInput): WorldRegionMap {
  const count = regionCount(input);
  const map: WorldRegionMap = {
    bodyId: input.bodyId,
    seed: input.seed,
    detail: input.detail,
    regions: [],
    burgs: [],
    cultures: [],
    states: [],
    routes: [],
    measured: false
  };
  if (!count) return map;

  const rng = createRng(`${input.seed}/regions/${input.bodyId}/${input.detail}`);
  if (input.orogen && input.orogen.w > 0 && input.orogen.h > 0) {
    const landBias = clamp(input.landBias ?? DEFAULT_REGION_LAND_BIAS, 0, 1);
    const centerLonDeg = wrapLon(input.orogen.antimeridianLon + 180);
    map.centerLonDeg = centerLonDeg;
    map.terrainSource = "orogen";
    map.landBias = landBias;
    map.regions = buildOrogenRegions(count, input, input.orogen, centerLonDeg, landBias, rng);
    return map;
  }

  const points = seededPoints(count, rng);
  const adjacency = delaunayAdjacency(points);
  const areaKm2 = Math.max(0, input.landAreaKm2) / count;
  map.regions = points.map((point, index) => ({
    id: regionId(index),
    x: point.x,
    y: point.y,
    areaKm2,
    suitability: suitabilityFor(input, point.y, rng.range(-12, 12)),
    terrain: terrainFor(input, point.y, rng.next()),
    neighbours: adjacency[index]!,
    population: 0
  }));
  return map;
}

/** Structural checks for a region map: ids, adjacency, values and references. */
export function validateRegionMap(map: WorldRegionMap): string[] {
  const errors: string[] = [];
  const byId = new Map<string, WorldRegion>();
  for (const region of map.regions) {
    if (byId.has(region.id)) errors.push(`duplicate region ${region.id}`);
    byId.set(region.id, region);
    if (!Number.isFinite(region.x) || !Number.isFinite(region.y)) errors.push(`${region.id}: bad coordinates`);
    if (
      (region.lon !== undefined && !Number.isFinite(region.lon)) ||
      (region.lat !== undefined && !Number.isFinite(region.lat))
    ) {
      errors.push(`${region.id}: bad geographic coordinates`);
    }
    if (!(region.areaKm2 >= 0)) errors.push(`${region.id}: bad area`);
    if (!(region.suitability >= 0 && region.suitability <= 100)) errors.push(`${region.id}: bad suitability`);
    if (region.neighbours.includes(region.id)) errors.push(`${region.id}: neighbours itself`);
  }
  for (const region of map.regions) {
    for (const neighbour of region.neighbours) {
      const other = byId.get(neighbour);
      if (!other) {
        errors.push(`${region.id}: missing neighbour ${neighbour}`);
        continue;
      }
      if (!other.neighbours.includes(region.id)) errors.push(`${region.id} -> ${neighbour}: asymmetric`);
    }
  }
  const burgIds = new Set<string>();
  for (const burg of map.burgs) {
    if (burgIds.has(burg.id)) errors.push(`duplicate burg ${burg.id}`);
    burgIds.add(burg.id);
    if (!byId.has(burg.regionId)) errors.push(`${burg.id}: missing region ${burg.regionId}`);
    if (burg.marketId && !byId.has(burg.marketId)) errors.push(`${burg.id}: missing market ${burg.marketId}`);
  }
  for (const region of map.regions) {
    if (region.marketId && !byId.has(region.marketId)) errors.push(`${region.id}: missing market ${region.marketId}`);
    if (region.prosperity !== undefined && !(region.prosperity >= 0 && region.prosperity <= 1)) {
      errors.push(`${region.id}: bad prosperity`);
    }
    if (region.corruption !== undefined && !(region.corruption >= 0 && region.corruption <= 1)) {
      errors.push(`${region.id}: bad corruption`);
    }
    if (region.product !== undefined && !(region.product >= 0)) errors.push(`${region.id}: bad product`);
  }
  if (map.economy) {
    const goods = new Set(map.economy.goods);
    for (const market of map.economy.markets) {
      if (!byId.has(market)) errors.push(`economy: missing market ${market}`);
    }
    for (const flow of map.economy.trade) {
      if (!byId.has(flow.fromRegionId)) errors.push(`trade: missing source ${flow.fromRegionId}`);
      if (!byId.has(flow.toRegionId)) errors.push(`trade: missing target ${flow.toRegionId}`);
      if (!goods.has(flow.goodId)) errors.push(`trade: missing good ${flow.goodId}`);
      if (!(flow.units >= 0)) errors.push("trade: bad units");
      if (!(flow.cost >= 0)) errors.push("trade: bad cost");
    }
  }
  return errors;
}

/** A compact, deterministic point set on the unit disk: golden-angle spiral with jitter. */
function seededPoints(count: number, rng: ReturnType<typeof createRng>): { x: number; y: number }[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const offset = rng.range(0, Math.PI * 2);
  return Array.from({ length: count }, (_, index) => {
    const radius = Math.sqrt((index + 0.5) / count);
    const angle = index * goldenAngle + offset + rng.range(-0.08, 0.08);
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius
    };
  });
}

/** Delaunay edges as region-id neighbours, sorted for a stable map. */
function delaunayAdjacency(points: readonly { x: number; y: number }[]): string[][] {
  const neighbours = points.map(() => new Set<number>());
  if (points.length >= 3) {
    const triangulation = new Delaunator(Float64Array.from(points.flatMap(point => [point.x, point.y])));
    const triangles = triangulation.triangles;
    for (let index = 0; index < triangles.length; index += 3) {
      addEdge(neighbours, triangles[index]!, triangles[index + 1]!);
      addEdge(neighbours, triangles[index + 1]!, triangles[index + 2]!);
      addEdge(neighbours, triangles[index + 2]!, triangles[index]!);
    }
  }
  return neighbours.map(edges => [...edges].sort((a, b) => a - b).map(regionId));
}

function addEdge(neighbours: Set<number>[], from: number, to: number): void {
  if (from === to) return;
  neighbours[from]!.add(to);
  neighbours[to]!.add(from);
}

function regionId(index: number): string {
  return `region-${index}`;
}

/** Habitability rank for one region: HI, archetype, water, latitude and seeded noise. */
function suitabilityFor(input: RegionFoundationInput, y: number, noise: number): number {
  const water = input.hydrographics === undefined ? 0 : Math.min(60, Math.max(0, input.hydrographics)) / 5;
  const latitude = (1 - Math.min(1, Math.abs(y))) * 8;
  const base = HI_SUITABILITY[hiIndex(input.hi)]! + ARCHETYPE_SUITABILITY[input.archetype] + water + latitude + noise;
  return clamp(round(base), 0, 100);
}

/** Terrain is a flavour for names, paths and modifiers, not a biosphere model. */
function terrainFor(input: RegionFoundationInput, y: number, roll: number): RegionTerrain {
  if (input.hi >= 5) return "sealed";
  if (input.hi >= 3 && (input.archetype === "lunar" || input.archetype === "icy_moon" || input.archetype === "titan")) {
    return roll < 0.2 ? "sealed" : "ice";
  }
  if (Math.abs(y) > 0.78) return "ice";
  switch (input.archetype) {
    case "terran":
      if (roll < 0.22) return "coast";
      if (roll < 0.48) return "forest";
      if (roll < 0.78) return "plain";
      if (roll < 0.92) return "highland";
      return "desert";
    case "martian":
      if (roll < 0.35) return "desert";
      if (roll < 0.65) return "plain";
      if (roll < 0.85) return "highland";
      return "ice";
    case "lunar":
      if (roll < 0.5) return "plain";
      if (roll < 0.8) return "highland";
      return "sealed";
    case "icy_moon":
      if (roll < 0.45) return "ice";
      if (roll < 0.75) return "plain";
      return "sealed";
    case "titan":
      if (roll < 0.45) return "ice";
      if (roll < 0.75) return "highland";
      return "sealed";
    case "volcanic":
      if (roll < 0.4) return "highland";
      if (roll < 0.75) return "desert";
      return "plain";
    default:
      return "sealed";
  }
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function wrapLon(lonDeg: number): number {
  return ((((lonDeg + 180) % 360) + 360) % 360) - 180;
}

interface SpherePoint {
  lon: number;
  lat: number;
  x: number;
  y: number;
  ux: number;
  uy: number;
  uz: number;
  isOcean: boolean;
}

function toSpherePoint(lon: number, lat: number, centerLonDeg: number, isOcean: boolean): SpherePoint {
  const latClamped = clamp(lat, -89.9, 89.9);
  const lonWrapped = wrapLon(lon);
  const latRad = latClamped * DEG_TO_RAD;
  const lonRad = lonWrapped * DEG_TO_RAD;
  const cosLat = Math.cos(latRad);
  return {
    lon: lonWrapped,
    lat: latClamped,
    x: wrapLon(lonWrapped - centerLonDeg) / 180,
    y: -latClamped / 90,
    ux: cosLat * Math.cos(lonRad),
    uy: cosLat * Math.sin(lonRad),
    uz: Math.sin(latRad),
    isOcean
  };
}

function sampleRasterNearest(arr: ArrayLike<number>, w: number, h: number, lonDeg: number, latDeg: number): number {
  const px = Math.floor(((wrapLon(lonDeg) + 180) / 360) * w);
  const py = Math.floor(((90 - clamp(latDeg, -90, 90)) / 180) * h);
  const cx = ((px % w) + w) % w;
  const cy = Math.max(0, Math.min(h - 1, py));
  return arr[cy * w + cx] ?? 0;
}

/** Pick well-spaced spherical points blended from uniform (landBias=0) to 100% land-biased (landBias=1). */
function seededSphericalPoints(
  count: number,
  orogen: OrogenRegionRaster,
  centerLonDeg: number,
  landBias: number,
  airless: boolean,
  rng: ReturnType<typeof createRng>
): SpherePoint[] {
  const candCount = Math.max(count * 16, 480);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const offset = rng.range(0, Math.PI * 2);
  const all: SpherePoint[] = [];
  for (let i = 0; i < candCount; i++) {
    const sy = 1 - ((i + 0.5) / candCount) * 2;
    const lat = Math.asin(sy) * RAD_TO_DEG + rng.range(-1.5, 1.5);
    const lon = wrapLon((i * goldenAngle + offset) * RAD_TO_DEG + rng.range(-2, 2));
    const isOcean = sampleRasterNearest(orogen.ocean, orogen.w, orogen.h, lon, lat) > 0;
    all.push(toSpherePoint(lon, lat, centerLonDeg, isOcean));
  }

  let land = all.filter(point => !point.isOcean);
  if (!airless && landBias > 0 && land.length < count) {
    // Supplement from a coarse scan so archipelagos still yield land seeds.
    const cols = Math.min(orogen.w, 64);
    const rows = Math.min(orogen.h, 32);
    for (let ry = 0; ry < rows; ry++) {
      const lat = 90 - ((ry + 0.5) / rows) * 180;
      for (let rx = 0; rx < cols; rx++) {
        const lon = ((rx + 0.5) / cols) * 360 - 180;
        if (sampleRasterNearest(orogen.ocean, orogen.w, orogen.h, lon, lat) === 0) {
          land.push(toSpherePoint(lon + rng.range(-1, 1), lat + rng.range(-1, 1), centerLonDeg, false));
        }
      }
    }
    if (land.length > candCount) land = land.slice(0, candCount);
  }
  const ocean = all.filter(point => point.isOcean);

  if (airless || !land.length || !ocean.length) {
    return pickFarthestSpherical(all, count, [], rng);
  }

  const naturalLandShare = all.filter(point => !point.isOcean).length / all.length;
  const targetShare = naturalLandShare + (1 - naturalLandShare) * landBias;
  const desiredLand = Math.min(land.length, Math.max(landBias >= 1 ? 1 : 0, Math.round(count * targetShare)));
  const selectedLand = pickFarthestSpherical(land, desiredLand, [], rng);
  const selectedOcean = pickFarthestSpherical(ocean, count - selectedLand.length, selectedLand, rng);
  const combined = [...selectedLand, ...selectedOcean];
  if (combined.length < count) {
    return [...combined, ...pickFarthestSpherical(all, count - combined.length, combined, rng)];
  }
  return combined;
}

function pickFarthestSpherical(
  pool: readonly SpherePoint[],
  target: number,
  existing: readonly SpherePoint[],
  rng: ReturnType<typeof createRng>
): SpherePoint[] {
  if (target <= 0 || !pool.length) return [];
  const chosen: SpherePoint[] = [];
  const used = new Uint8Array(pool.length);
  const maxDot = new Float64Array(pool.length);
  maxDot.fill(-1);

  const updateWith = (ref: SpherePoint) => {
    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i]!;
      const dot = cand.ux * ref.ux + cand.uy * ref.uy + cand.uz * ref.uz;
      if (dot > maxDot[i]!) maxDot[i] = dot;
    }
  };

  for (const ref of existing) updateWith(ref);
  if (!existing.length) {
    const firstIdx = rng.int(0, pool.length - 1);
    const first = pool[firstIdx]!;
    used[firstIdx] = 1;
    chosen.push(first);
    updateWith(first);
  }

  while (chosen.length < target && chosen.length < pool.length) {
    let bestIdx = -1;
    let lowestDot = Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (used[i]) continue;
      if (maxDot[i]! < lowestDot) {
        lowestDot = maxDot[i]!;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    used[bestIdx] = 1;
    const next = pool[bestIdx]!;
    chosen.push(next);
    updateWith(next);
  }
  return chosen;
}

function wrappedDelaunayAdjacency(points: readonly SpherePoint[]): string[][] {
  const n = points.length;
  const neighbours = Array.from({ length: n }, () => new Set<number>());
  if (n === 2) {
    addEdge(neighbours, 0, 1);
  } else if (n >= 3) {
    const coords = new Float64Array(n * 6);
    for (let i = 0; i < n; i++) {
      const point = points[i]!;
      coords[i * 2] = point.x;
      coords[i * 2 + 1] = point.y;
      coords[(n + i) * 2] = point.x - 2;
      coords[(n + i) * 2 + 1] = point.y;
      coords[(n * 2 + i) * 2] = point.x + 2;
      coords[(n * 2 + i) * 2 + 1] = point.y;
    }
    const triangles = new Delaunator(coords).triangles;
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i]!;
      const b = triangles[i + 1]!;
      const c = triangles[i + 2]!;
      if (a >= n && b >= n && c >= n) continue;
      addEdge(neighbours, a % n, b % n);
      addEdge(neighbours, b % n, c % n);
      addEdge(neighbours, c % n, a % n);
    }
  }
  return neighbours.map(edges => [...edges].sort((a, b) => a - b).map(regionId));
}

function buildOrogenRegions(
  count: number,
  input: RegionFoundationInput,
  orogen: OrogenRegionRaster,
  centerLonDeg: number,
  landBias: number,
  rng: ReturnType<typeof createRng>
): WorldRegion[] {
  const points = seededSphericalPoints(count, orogen, centerLonDeg, landBias, input.hi >= 5, rng);
  const adjacency = wrappedDelaunayAdjacency(points);

  const stats = points.map(() => ({
    totalWeight: 0,
    landWeight: 0,
    oceanWeight: 0,
    lakeWeight: 0,
    heightSum: 0,
    absLatSum: 0,
    landHeights: [] as number[],
    climateCounts: [0, 0, 0, 0, 0]
  }));

  const step = Math.max(1, Math.floor(orogen.w / 256));
  for (let py = 0; py < orogen.h; py += step) {
    const latDeg = 90 - ((py + 0.5) / orogen.h) * 180;
    const latRad = latDeg * DEG_TO_RAD;
    const cosLat = Math.max(0.01, Math.cos(latRad));
    const sinLat = Math.sin(latRad);
    for (let px = 0; px < orogen.w; px += step) {
      const lonDeg = ((px + 0.5) / orogen.w) * 360 - 180;
      const lonRad = lonDeg * DEG_TO_RAD;
      const ux = cosLat * Math.cos(lonRad);
      const uy = cosLat * Math.sin(lonRad);
      const uz = sinLat;

      let bestIdx = 0;
      let bestDot = -2;
      for (let i = 0; i < points.length; i++) {
        const p = points[i]!;
        const dot = ux * p.ux + uy * p.uy + uz * p.uz;
        if (dot > bestDot) {
          bestDot = dot;
          bestIdx = i;
        }
      }

      const idx = py * orogen.w + px;
      const bucket = stats[bestIdx]!;
      bucket.totalWeight += cosLat;
      if ((orogen.ocean[idx] ?? 0) > 0) {
        bucket.oceanWeight += cosLat;
      } else {
        bucket.landWeight += cosLat;
        const h = orogen.heightM[idx] ?? 0;
        bucket.heightSum += h * cosLat;
        bucket.absLatSum += Math.abs(latDeg) * cosLat;
        bucket.landHeights.push(h);
        if ((orogen.water[idx] ?? 0) > 0) bucket.lakeWeight += cosLat;
        const clim = orogen.climateTerrain?.[idx] ?? 0;
        if (clim >= 1 && clim <= 4) bucket.climateCounts[clim] = (bucket.climateCounts[clim] ?? 0) + 1;
      }
    }
  }

  for (let i = 0; i < points.length; i++) {
    const bucket = stats[i]!;
    if (bucket.totalWeight > 0) continue;
    const p = points[i]!;
    const cx = ((Math.floor(((wrapLon(p.lon) + 180) / 360) * orogen.w) % orogen.w) + orogen.w) % orogen.w;
    const cy = Math.max(0, Math.min(orogen.h - 1, Math.floor(((90 - p.lat) / 180) * orogen.h)));
    const idx = cy * orogen.w + cx;
    bucket.totalWeight = 1;
    if ((orogen.ocean[idx] ?? 0) > 0) bucket.oceanWeight = 1;
    else {
      bucket.landWeight = 1;
      const h = orogen.heightM[idx] ?? 0;
      bucket.heightSum = h;
      bucket.absLatSum = Math.abs(p.lat);
      bucket.landHeights.push(h);
      if ((orogen.water[idx] ?? 0) > 0) bucket.lakeWeight = 1;
      const clim = orogen.climateTerrain?.[idx] ?? 0;
      if (clim >= 1 && clim <= 4) bucket.climateCounts[clim] = 1;
    }
  }

  const terrains = points.map((point, i) => orogenTerrainFor(input, point, stats[i]!, rng.next()));
  const allSea = terrains.every(terrain => terrain === "sea");
  const totalLandWeight = stats.reduce((sum, bucket, i) => (terrains[i] !== "sea" ? sum + bucket.landWeight : sum), 0);

  return points.map((point, index) => {
    const bucket = stats[index]!;
    const terrain = terrains[index]!;
    const areaKm2 =
      totalLandWeight > 0
        ? terrain === "sea"
          ? 0
          : (Math.max(0, input.landAreaKm2) * bucket.landWeight) / totalLandWeight
        : Math.max(0, input.landAreaKm2) / points.length;
    const meanHeightM = bucket.landWeight > 0 ? bucket.heightSum / bucket.landWeight : 0;
    const suitability = orogenSuitabilityFor(input, terrain, point, meanHeightM, allSea, rng.range(-8, 8));
    return {
      id: regionId(index),
      x: Math.round(point.x * 10000) / 10000,
      y: Math.round(point.y * 10000) / 10000,
      lon: Math.round(point.lon * 100) / 100,
      lat: Math.round(point.lat * 100) / 100,
      areaKm2,
      suitability,
      terrain,
      neighbours: adjacency[index]!,
      population: 0
    };
  });
}

function percentile(values: readonly number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]!;
}

function orogenTerrainFor(
  input: RegionFoundationInput,
  point: SpherePoint,
  bucket: {
    totalWeight: number;
    landWeight: number;
    oceanWeight: number;
    lakeWeight: number;
    heightSum: number;
    absLatSum: number;
    landHeights: number[];
    climateCounts: number[];
  },
  roll: number
): RegionTerrain {
  if (input.hi >= 5) return "sealed";
  if (input.hi >= 3 && (input.archetype === "lunar" || input.archetype === "icy_moon" || input.archetype === "titan")) {
    return roll < 0.2 ? "sealed" : "ice";
  }

  const landShare = bucket.landWeight / Math.max(1e-6, bucket.totalWeight);
  const oceanShare = bucket.oceanWeight / Math.max(1e-6, bucket.totalWeight);
  if (bucket.landWeight <= 0 || (point.isOcean && landShare < 0.3)) return "sea";

  const meanHeightM = bucket.landWeight > 0 ? bucket.heightSum / bucket.landWeight : 0;
  const p75HeightM = percentile(bucket.landHeights, 0.75);
  const meanAbsLat = bucket.landWeight > 0 ? bucket.absLatSum / bucket.landWeight : Math.abs(point.lat);
  const lakeShare = bucket.lakeWeight / Math.max(1e-6, bucket.landWeight);

  if (oceanShare >= 0.1) {
    if (meanAbsLat >= 74 && input.hi >= 2) return "ice";
    return "coast";
  }

  const totalClim = bucket.climateCounts.reduce((sum, n) => sum + n, 0);
  if (totalClim > 0) {
    let bestClim = 4;
    let bestCount = -1;
    for (let c = 1; c <= 4; c++) {
      if ((bucket.climateCounts[c] ?? 0) > bestCount) {
        bestCount = bucket.climateCounts[c]!;
        bestClim = c;
      }
    }
    if (bestClim === 1) return "ice";
    if (meanHeightM >= 1400 || p75HeightM >= 2000) return "highland";
    if (bestClim === 2) return "desert";
    if (bestClim === 3) return "forest";
    return "plain";
  }

  switch (input.archetype) {
    case "volcanic":
      if (meanHeightM >= 900 || p75HeightM >= 1400) return "highland";
      return roll < 0.55 ? "desert" : "plain";
    case "lunar":
      if (meanHeightM >= 600 || p75HeightM >= 1000) return "highland";
      return meanAbsLat > 76 ? "ice" : "plain";
    case "icy_moon":
    case "titan":
      if (meanHeightM >= 700 || p75HeightM >= 1100) return "highland";
      return meanAbsLat > 45 || meanHeightM < 0 ? "ice" : "plain";
    case "martian":
      if (meanAbsLat > 68) return "ice";
      if (meanHeightM >= 1200 || p75HeightM >= 1800) return "highland";
      return meanHeightM < -500 ? "plain" : "desert";
    default: {
      const iceLat = input.hi >= 3 ? 52 : 66;
      if (meanAbsLat >= iceLat || (meanHeightM >= 2600 && meanAbsLat >= 45)) return "ice";
      if (meanHeightM >= 1300 || p75HeightM >= 1900) return "highland";
      const hydro = input.hydrographics ?? 60;
      if (meanAbsLat >= 14 && meanAbsLat <= 34 && lakeShare < 0.02 && hydro < 75 && roll < 0.65) {
        return "desert";
      }
      if ((meanAbsLat < 16 || (meanAbsLat >= 38 && meanAbsLat <= 64) || lakeShare >= 0.04) && hydro >= 25) {
        return "forest";
      }
      return "plain";
    }
  }
}

function orogenSuitabilityFor(
  input: RegionFoundationInput,
  terrain: RegionTerrain,
  point: SpherePoint,
  meanHeightM: number,
  allSea: boolean,
  noise: number
): number {
  if (terrain === "sea" && !allSea) return 0;
  const water = input.hydrographics === undefined ? 0 : Math.min(60, Math.max(0, input.hydrographics)) / 5;
  const latitude = (1 - Math.min(1, Math.abs(point.lat) / 90)) * 8;
  const terrainMod =
    terrain === "coast"
      ? 6
      : terrain === "plain"
        ? 4
        : terrain === "forest"
          ? 2
          : terrain === "highland"
            ? -6
            : terrain === "desert"
              ? -8
              : terrain === "ice"
                ? -14
                : 0;
  const elevPenalty = meanHeightM > 2000 ? -Math.min(14, (meanHeightM - 2000) / 250) : 0;
  const base =
    HI_SUITABILITY[hiIndex(input.hi)]! +
    ARCHETYPE_SUITABILITY[input.archetype] +
    water +
    latitude +
    terrainMod +
    elevPenalty +
    noise;
  return clamp(round(base), 0, 100);
}
