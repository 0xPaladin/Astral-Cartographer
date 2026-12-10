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
export type RegionGoodId = string;

export interface RegionGood {
  id: RegionGoodId;
  name: string;
  unit: string;
  kind: "raw" | "manufactured";
  tags: string[];
  /** relative value per unit, for sorting and product aggregation only */
  value: number;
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
  goods: RegionGoodId[];
  /** region ids that act as markets */
  markets: string[];
  trade: WorldTradeFlow[];
  measured: boolean;
}

export interface WorldRegion {
  id: string;
  name?: string;
  x: number;
  y: number;
  areaKm2: number;
  /** 0–100: how well people can live here; sealed sites score as habitat viability */
  suitability: number;
  terrain: RegionTerrain;
  resource?: RegionGoodId;
  exportGoods?: RegionGoodId[];
  importGoods?: RegionGoodId[];
  marketId?: string;
  production?: Record<RegionGoodId, number>;
  demand?: Record<RegionGoodId, number>;
  stock?: Record<RegionGoodId, number>;
  /** 0–1 */
  prosperity?: number;
  /** abstract region credits */
  product?: number;
  neighbours: string[];
  cultureId?: string;
  stateId?: string;
  burgId?: string;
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
