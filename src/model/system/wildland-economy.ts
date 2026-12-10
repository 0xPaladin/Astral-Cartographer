// Gated offworld big-ticket economy primitives for non-auto (wildland) star systems.
// Pure over system bodies, belts, structures, and RegionMaps; never touches PackedGraph.
import type { Belt } from "@/model/physical/astral-system/system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { isOffworldGood, normalizeRegionRegime, regionGood } from "./region-goods";
import type { CelestialBody } from "./solar-system";
import type { BeltSociety, BodySociety, SystemCultureRegime, SystemPolityKind } from "./system-society";
import type { StationRole, SystemStructure } from "./system-structures";
import type { RegionGood, RegionGoodId } from "./world-regions";

export interface OffworldGateway {
  nodeId: string;
  kind: "body" | "belt" | "structure";
  name: string;
  orbitAU: number;
  gravityCost: number;
  offworldCapable: boolean;
  gateReason: string;
  gatewayRegionIds: string[];
  exports: RegionGoodId[];
  imports: RegionGoodId[];
  measured: boolean;
}

export interface OffworldTradeRoute {
  fromId: string;
  toId: string;
  goodId: RegionGoodId;
  cost: number;
}

export interface SystemOffworldEconomy {
  gateways: Record<string, OffworldGateway>;
  routes: OffworldTradeRoute[];
}

export interface GateCheckResult {
  capable: boolean;
  reason: string;
}

export type OffworldNodeGateInput =
  | {
      kind: "body";
      regime: SystemCultureRegime;
      body: Pick<CelestialBody, "id" | "colonizable" | "archetype"> & { astro: { HI: number } };
      society?: Pick<BodySociety, "role" | "population" | "regionMap">;
      development?: number;
      hasActiveAnchor?: boolean;
      hasSystemOrbital?: boolean;
    }
  | {
      kind: "belt";
      regime: SystemCultureRegime;
      beltSociety?: Pick<BeltSociety, "polities">;
      hasActiveAnchor?: boolean;
      hasUnlockedCore?: boolean;
    }
  | {
      kind: "structure";
      regime: SystemCultureRegime;
      structure: SystemStructure;
    };

export const ORBIT_COST_PER_AU = 0.5;
export const OFFWORLD_VALUE_THRESHOLD = 4;

const EARTH_RADIUS_MM = 6.371;
const ARCHETYPE_GRAVITY_COST: Record<PlanetaryArchetype | "gas_giant", number> = {
  terran: 1.0,
  volcanic: 0.7,
  martian: 0.55,
  titan: 0.45,
  icy_moon: 0.3,
  lunar: 0.25,
  gas_giant: Infinity
};

const SHATTERED_STATION_ROLES: ReadonlySet<StationRole> = new Set([
  "trade_hub",
  "waystation",
  "shipyard",
  "citadel",
  "mining"
]);

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

export interface OrbitCarrier {
  kind: "planet" | "moon";
  parentId: string | null;
  orbit: { semiMajorAxisAU: number };
}

/** Heliocentric orbit in AU for a planet or moon (moons inherit their parent planet's orbit). */
export function bodyOrbitAU(body: OrbitCarrier, bodiesById: ReadonlyMap<string, Pick<OrbitCarrier, "orbit">>): number {
  if (body.kind === "moon" && body.parentId) {
    return bodiesById.get(body.parentId)?.orbit.semiMajorAxisAU ?? body.orbit.semiMajorAxisAU;
  }
  return body.orbit.semiMajorAxisAU;
}

/** Midpoint orbit in AU for an asteroid belt. */
export function beltOrbitAU(belt: Pick<Belt, "innerAU" | "outerAU">): number {
  return round3((belt.innerAU + belt.outerAU) / 2);
}

/** Heliocentric orbit in AU for a star-, body-, or belt-anchored structure. */
export function structureOrbitAU(
  structure: Pick<SystemStructure, "anchor">,
  bodiesById: ReadonlyMap<string, OrbitCarrier>,
  beltsById: ReadonlyMap<string, Pick<Belt, "innerAU" | "outerAU">>
): number {
  const anchor = structure.anchor;
  if (anchor.type === "star") return anchor.orbitAU;
  if (anchor.type === "belt") {
    const belt = beltsById.get(anchor.beltId);
    return belt ? beltOrbitAU(belt) : 0;
  }
  const parent = bodiesById.get(anchor.parentId);
  return parent ? bodyOrbitAU(parent, bodiesById) : 0;
}

/** Gravity-well launch penalty for a body, halved when served by an active orbital hub. */
export function gravityCostForBody(
  archetype: PlanetaryArchetype | "gas_giant",
  radiusMm?: number,
  hasOrbitalHub = false
): number {
  const base = ARCHETYPE_GRAVITY_COST[archetype];
  if (!Number.isFinite(base)) return Infinity;
  const scale = radiusMm && radiusMm > 0 ? clamp(radiusMm / EARTH_RADIUS_MM, 0.5, 1.5) : 1;
  return round3(base * scale * (hasOrbitalHub ? 0.5 : 1));
}

/** Gravity-well launch penalty for an artificial structure. */
export function gravityCostForStructure(structure: SystemStructure): number {
  if (structure.kind === "station") return structure.gravity === "artificial" ? 0.1 : 0;
  if (structure.kind === "orbital") return round3(0.15 * clamp(structure.gravityG, 0, 1.5));
  if (structure.kind === "ringworld") return 0.15;
  return 0;
}

function hasSealedHabitat(society: Pick<BodySociety, "regionMap"> | undefined): boolean {
  return Boolean(society?.regionMap?.burgs.some(burg => burg.site === "sealed-habitat"));
}

function hasMeasuredOffworldPort(society: Pick<BodySociety, "regionMap"> | undefined): boolean {
  const map = society?.regionMap;
  if (!map?.measured) return false;
  return map.regions.some(region => {
    if (region.economyRole !== "port") return false;
    return (region.exportGoods ?? []).some(id => regionGood(id)?.offworld);
  });
}

/** Determine whether a body, belt, or structure passes the regime's offworld trade gate. */
export function canTradeOffworld(input: OffworldNodeGateInput): GateCheckResult {
  if (input.regime === "auto" || input.regime === "sectorColony") {
    return { capable: true, reason: "sector network" };
  }
  if (input.kind === "structure") return gateStructure(input.regime, input.structure);
  if (input.kind === "belt") return gateBelt(input);
  return gateBody(input);
}

function gateStructure(regime: SystemCultureRegime, structure: SystemStructure): GateCheckResult {
  if (structure.status !== "active") return { capable: false, reason: `structure ${structure.status}` };
  if (regime === "shattered" && structure.kind === "station" && !SHATTERED_STATION_ROLES.has(structure.role)) {
    return { capable: false, reason: "non-trade station" };
  }
  return { capable: true, reason: `active ${structure.kind}` };
}

function gateBelt(input: Extract<OffworldNodeGateInput, { kind: "belt" }>): GateCheckResult {
  const claimed = Boolean(input.beltSociety?.polities.length);
  if (input.regime === "nearFuture") {
    return claimed ? { capable: true, reason: "claimed belt" } : { capable: false, reason: "unclaimed belt" };
  }
  if (input.regime === "swordAndPlanet") {
    return input.hasActiveAnchor || input.hasUnlockedCore
      ? { capable: true, reason: "unlocked belt" }
      : { capable: false, reason: "closed (no orbital link)" };
  }
  if (!claimed) return { capable: false, reason: "unclaimed belt" };
  return input.hasActiveAnchor
    ? { capable: true, reason: "active belt relay" }
    : { capable: false, reason: "isolated (no active relay)" };
}

function gateBody(input: Extract<OffworldNodeGateInput, { kind: "body" }>): GateCheckResult {
  const { body, society, regime } = input;
  if (!body.colonizable || body.archetype === "gas_giant") {
    return { capable: false, reason: "uncolonizable" };
  }
  if (regime === "nearFuture") {
    const settled = body.astro.HI <= 4 || (society?.role !== "ruins" && (society?.population ?? 0) > 0);
    return settled ? { capable: true, reason: "settled world" } : { capable: false, reason: "unsettled" };
  }
  if (regime === "swordAndPlanet") {
    if (input.hasActiveAnchor || input.hasSystemOrbital) return { capable: true, reason: "orbital structure" };
    if (hasMeasuredOffworldPort(society)) return { capable: true, reason: "measured spaceport" };
    if (society?.role !== "ruins" && (input.development ?? 0) >= 60) {
      return { capable: true, reason: "high-tech ether port" };
    }
    return { capable: false, reason: "surface-bound (no port)" };
  }
  // shattered
  if (society?.role === "ruins") return { capable: false, reason: "ruins (scavenge only)" };
  if (input.hasActiveAnchor) return { capable: true, reason: "orbital relay" };
  if (hasSealedHabitat(society)) return { capable: true, reason: "sealed habitat" };
  const isCore = society?.role === "cradle" || society?.role === "colony_multi";
  if (isCore && (input.development ?? 0) >= 45) return { capable: true, reason: "relic freighters" };
  return { capable: false, reason: "isolated remnant" };
}

/** Orbital + gravity-well transfer cost between two gateways. */
export function transferCost(
  from: Pick<OffworldGateway, "orbitAU" | "gravityCost">,
  to: Pick<OffworldGateway, "orbitAU" | "gravityCost">
): number {
  const orbital = Math.abs(from.orbitAU - to.orbitAU) * ORBIT_COST_PER_AU;
  return round3(orbital + from.gravityCost + to.gravityCost);
}

/** True when both gateways pass gating and the good's value clears the transfer cost threshold. */
export function canShipGoodOffworld(
  good: Pick<RegionGood, "tags" | "value" | "carriage">,
  from: Pick<OffworldGateway, "orbitAU" | "gravityCost" | "offworldCapable">,
  to: Pick<OffworldGateway, "orbitAU" | "gravityCost" | "offworldCapable">,
  regime: SystemCultureRegime
): boolean {
  if (!from.offworldCapable || !to.offworldCapable) return false;
  const zeroGOnly = from.gravityCost === 0 && to.gravityCost === 0;
  if (!isOffworldGood(good, { regime, zeroGOnly })) return false;
  return good.value >= transferCost(from, to) * OFFWORLD_VALUE_THRESHOLD;
}

export interface RegionProsperityInput {
  localCoverage: number;
  offworldCoverage: number;
  access: number;
  suitability: number;
}

export interface RegionCorruptionInput {
  regime: SystemCultureRegime;
  polityKind?: SystemPolityKind;
  remoteness: number;
  offworldOrigin?: boolean;
  offworldGated?: boolean;
  diverse: boolean;
  isPort: boolean;
  development: number;
}

const POLITY_BASE_CORRUPTION: Record<SystemPolityKind, number> = {
  syndicate: 0.45,
  charter: 0.35,
  possession: 0.3,
  house: 0.25,
  nation: 0.18,
  freehold: 0.15
};

/** Baseline regional development fallback when a caller omits explicit culture/polity development. */
export function wildlandDefaultDevelopment(regime: SystemCultureRegime | undefined): number {
  const resolved = normalizeRegionRegime(regime ?? "nearFuture");
  if (resolved === "shattered") return 30;
  if (resolved === "swordAndPlanet") return 35;
  return 55;
}

/** Wildland regional prosperity (0–1) from local coverage, offworld fulfillment, access, and suitability. */
export function computeRegionProsperity(input: RegionProsperityInput): number {
  return round3(
    clamp(
      0.45 * clamp(input.localCoverage, 0, 1) +
        0.25 * clamp(input.offworldCoverage, 0, 1) +
        0.15 * clamp(input.access, 0, 1) +
        0.15 * clamp(input.suitability / 100, 0, 1),
      0,
      1
    )
  );
}

/** FMG-aligned regional corruption (0–1): polity/regime baseline, remoteness, diversity, chokepoints, and curb. */
export function computeRegionCorruption(input: RegionCorruptionInput): number {
  const regime = normalizeRegionRegime(input.regime);
  const base = input.polityKind ? POLITY_BASE_CORRUPTION[input.polityKind] : 0.3;
  const regimeMod = regime === "shattered" ? 0.15 : regime === "swordAndPlanet" ? 0.05 : 0;
  const offworldTerm = input.offworldOrigin ? (input.offworldGated ? 0.4 : 0.25) : 0;
  const remotenessTerm = clamp(input.remoteness, 0, 1) * 0.35 + offworldTerm;
  const diversityTerm = input.diverse ? 0.15 : 0;
  const chokepoint = input.isPort
    ? input.polityKind === "charter" || input.polityKind === "syndicate"
      ? 0.12
      : 0.08
    : 0;
  const adminRate = input.polityKind === "nation" || input.polityKind === "freehold" ? 1 : 0.6;
  const curb = 1 - 0.4 * clamp(input.development / 100, 0, 1) * adminRate;
  return round3(clamp((base + regimeMod + remotenessTerm + diversityTerm + chokepoint) * curb, 0, 1));
}
