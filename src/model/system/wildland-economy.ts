// Gated offworld big-ticket economy primitives for non-auto (wildland) star systems.
// Pure over system bodies, belts, structures, and RegionMaps; never touches PackedGraph.
import type { SectorVessel, VesselCapability } from "@/model/astral/sector-vessels";
import type { Belt, BeltComposition } from "@/model/physical/astral-system/system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { isOffworldGood, normalizeRegionRegime, regionGood, regionGoodsForRegime } from "./region-goods";
import type { CelestialBody } from "./solar-system";
import { usesSystemEconomy } from "./system-economy";
import type { BeltSociety, BodySociety, SystemCultureRegime, SystemPolityKind, SystemSociety } from "./system-society";
import type { StationRole, StructureAnchor, SystemStructure } from "./system-structures";
import type { RegionGood, RegionGoodId, WorldRegion, WorldRegionMap } from "./world-regions";

export interface OffworldGateway {
  nodeId: string;
  kind: "body" | "belt" | "structure" | "vessel";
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

/** Heliocentric orbit in AU for a star-, body-, or belt-anchored structure or vessel. */
export function anchorOrbitAU(
  anchor: StructureAnchor,
  bodiesById: ReadonlyMap<string, OrbitCarrier>,
  beltsById: ReadonlyMap<string, Pick<Belt, "innerAU" | "outerAU">>
): number {
  if (anchor.type === "star") return anchor.orbitAU;
  if (anchor.type === "belt") {
    const belt = beltsById.get(anchor.beltId);
    return belt ? beltOrbitAU(belt) : 0;
  }
  const parent = bodiesById.get(anchor.parentId);
  return parent ? bodyOrbitAU(parent, bodiesById) : 0;
}

/** Heliocentric orbit in AU for a star-, body-, or belt-anchored structure. */
export function structureOrbitAU(
  structure: Pick<SystemStructure, "anchor">,
  bodiesById: ReadonlyMap<string, OrbitCarrier>,
  beltsById: ReadonlyMap<string, Pick<Belt, "innerAU" | "outerAU">>
): number {
  return anchorOrbitAU(structure.anchor, bodiesById, beltsById);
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

export interface ReconcileOffworldContext {
  belts?: readonly Belt[];
  structures?: readonly SystemStructure[];
  vessels?: readonly SectorVessel[];
}

const BELT_EXPORTS: Record<BeltComposition, readonly RegionGoodId[]> = {
  metallic: ["metalCommon", "partsBasic", "scrap", "iron", "tools"],
  icy: ["fuelCells", "medicineAdvanced", "salt"],
  debris: ["scrap", "metalCommon", "partsBasic"],
  silicate: ["metalCommon", "stone", "toolsBasic"]
};
const BELT_IMPORTS: readonly RegionGoodId[] = [
  "medicineAdvanced",
  "electronics",
  "fuelCells",
  "wine",
  "tools",
  "scrap"
];

const STATION_NICHES: Record<StationRole, { exports: readonly RegionGoodId[]; imports: readonly RegionGoodId[] }> = {
  mining: { exports: ["metalCommon", "tools"], imports: ["medicineAdvanced", "fuelCells", "electronics", "scrap"] },
  shipyard: {
    exports: ["electronics", "machineryIndustrial", "partsBasic", "tools"],
    imports: ["metalCommon", "fuelCells", "scrap", "medicineAdvanced"]
  },
  trade_hub: {
    exports: ["electronics", "wine", "cloth", "luxuryAdvanced"],
    imports: ["scrap", "medicineAdvanced", "arms"]
  },
  waystation: {
    exports: ["fuelCells", "medicineAdvanced", "colonialSupplies"],
    imports: ["scrap", "electronics", "wine"]
  },
  research: { exports: ["electronics", "medicineAdvanced"], imports: ["scrap", "fuelCells", "tools"] },
  citadel: { exports: ["smallArmsEnergy", "arms"], imports: ["medicineAdvanced", "fuelCells", "electronics", "scrap"] },
  habitat: {
    exports: ["electronics", "luxuryAdvanced", "wine", "cloth"],
    imports: ["medicineAdvanced", "metalCommon", "fuelCells", "scrap"]
  }
};
const MEGASTRUCTURE_NICHE = STATION_NICHES.habitat;

const VESSEL_PORT_CAPABILITIES: ReadonlySet<VesselCapability> = new Set(["shipyard", "trade_hub", "foundry"]);

const CAPABILITY_NICHES: Record<VesselCapability, StationRole> = {
  foundry: "mining",
  shipyard: "shipyard",
  trade_hub: "trade_hub",
  habitat: "habitat",
  research: "research",
  military: "citadel",
  diplomatic: "waystation"
};

function vesselHasPortCapability(vessel: SectorVessel): boolean {
  return vessel.capabilities.some(cap => VESSEL_PORT_CAPABILITIES.has(cap));
}

function vesselNiche(vessel: SectorVessel): { exports: readonly RegionGoodId[]; imports: readonly RegionGoodId[] } {
  const exports: RegionGoodId[] = [];
  const imports: RegionGoodId[] = [];
  for (const cap of vessel.capabilities) {
    const role = CAPABILITY_NICHES[cap];
    const niche = STATION_NICHES[role];
    for (const id of niche.exports) if (!exports.includes(id)) exports.push(id);
    for (const id of niche.imports) if (!imports.includes(id)) imports.push(id);
  }
  return exports.length || imports.length ? { exports, imports } : MEGASTRUCTURE_NICHE;
}

function pickRegimeGoods(
  candidates: readonly RegionGoodId[],
  byId: ReadonlyMap<RegionGoodId, RegionGood>,
  regime: SystemCultureRegime,
  zeroGOnly: boolean
): RegionGoodId[] {
  const picked: RegionGoodId[] = [];
  for (const id of candidates) {
    const good = byId.get(id);
    if (!good || picked.includes(id)) continue;
    if (isOffworldGood(good, { regime, zeroGOnly })) picked.push(id);
  }
  return picked;
}

function bodyDevelopment(society: BodySociety, devByCulture: ReadonlyMap<string, number>, fallback: number): number {
  let sum = 0;
  let weight = 0;
  for (const share of society.cultures) {
    const dev = devByCulture.get(share.cultureId);
    if (dev === undefined || share.share <= 0) continue;
    sum += dev * share.share;
    weight += share.share;
  }
  return weight > 0 ? sum / weight : fallback;
}

function bodyOffworldLists(
  society: BodySociety,
  byId: ReadonlyMap<RegionGoodId, RegionGood>,
  regime: SystemCultureRegime,
  zeroGOnly: boolean
): { exports: RegionGoodId[]; imports: RegionGoodId[]; portIds: string[] } {
  const map = society.regionMap;
  if (!map?.regions.length) return { exports: [], imports: [], portIds: [] };
  const produced = new Set<RegionGoodId>();
  const needed = new Set<RegionGoodId>();
  const portIds: string[] = [];
  for (const region of map.regions) {
    if (region.economyRole === "port") portIds.push(region.id);
    for (const id of region.produces ?? region.exportGoods ?? []) produced.add(id);
    for (const id of region.needs ?? region.importGoods ?? []) needed.add(id);
  }
  if (!portIds.length && map.economy?.markets.length) portIds.push(map.economy.markets[0]!);

  const isEligible = (id: RegionGoodId) => {
    const good = byId.get(id);
    return good ? isOffworldGood(good, { regime, zeroGOnly }) : false;
  };
  const exports = [...produced].filter(isEligible).sort();
  const imports = society.role === "ruins" ? [] : [...needed].filter(id => !produced.has(id) && isEligible(id)).sort();
  return { exports, imports, portIds };
}

function portReachableMarkets(map: WorldRegionMap): { reachable: Set<string>; neighbors: Map<string, Set<string>> } {
  const marketIds = new Set(map.economy?.markets ?? []);
  const neighbors = new Map<string, Set<string>>([...marketIds].map(id => [id, new Set<string>()]));
  const burgById = new Map(map.burgs.map(burg => [burg.id, burg]));
  for (const route of map.routes) {
    const a = burgById.get(route.from)?.regionId;
    const b = burgById.get(route.to)?.regionId;
    if (!a || !b || a === b) continue;
    neighbors.get(a)?.add(b);
    neighbors.get(b)?.add(a);
  }
  const ports = map.regions.filter(region => region.economyRole === "port").map(region => region.id);
  const reachable = new Set<string>(ports);
  const queue = [...ports];
  while (queue.length) {
    const current = queue.shift()!;
    for (const next of neighbors.get(current) ?? []) {
      if (reachable.has(next)) continue;
      reachable.add(next);
      queue.push(next);
    }
  }
  return { reachable, neighbors };
}

function weightedProsperity(regions: readonly WorldRegion[]): number | null {
  let sum = 0;
  let weight = 0;
  for (const region of regions) {
    if (region.population <= 0 || region.prosperity === undefined) continue;
    sum += region.prosperity * region.population;
    weight += region.population;
  }
  return weight > 0 ? sum / weight : null;
}

function refreshWildlandBodyProfiles(society: BodySociety): void {
  const map = society.regionMap;
  if (!map?.regions.length || map.measured) return;
  const regions = map.regions;
  const polityIds = new Set(society.polities.map(polity => polity.id));
  const capitalBurg = map.burgs.find(burg => burg.kind === "capital");
  const capitalStateId = capitalBurg ? regions.find(r => r.id === capitalBurg.regionId)?.stateId : undefined;

  for (const polity of society.polities) {
    if (!polity.profile) continue;
    const claimed = regions.filter(region => region.stateId === polity.id);
    const pros = weightedProsperity(claimed);
    if (pros !== null) {
      polity.profile.prosperity = clamp(pros, 0, 1);
      polity.profile.stability = clamp(0.35 + polity.profile.prosperity * 0.5 - polity.profile.corruption / 200, 0, 1);
    }
  }

  const frontier = regions.filter(region => !region.stateId || !polityIds.has(region.stateId));
  if (frontier.length && society.polities.length) {
    const target =
      (capitalStateId ? society.polities.find(polity => polity.id === capitalStateId) : undefined) ??
      [...society.polities].sort((a, b) => (b.profile?.people ?? 0) - (a.profile?.people ?? 0))[0];
    const frontierPeople = frontier.reduce((sum, region) => sum + region.population, 0);
    const frontierPros = weightedProsperity(frontier);
    if (target?.profile && frontierPros !== null && frontierPeople > 0) {
      const claimedPeople = regions
        .filter(region => region.stateId === target.id)
        .reduce((sum, region) => sum + region.population, 0);
      const total = claimedPeople + frontierPeople;
      const basePros = target.profile.prosperity ?? 0;
      target.profile.prosperity = clamp((basePros * claimedPeople + frontierPros * frontierPeople) / total, 0, 1);
      target.profile.stability = clamp(0.35 + target.profile.prosperity * 0.5 - target.profile.corruption / 200, 0, 1);
    }
  }

  if (society.profile) {
    const pros =
      society.polities.length > 0
        ? (() => {
            let sum = 0;
            let weight = 0;
            for (const polity of society.polities) {
              const p = polity.profile;
              if (!p || p.prosperity === null || p.people <= 0) continue;
              sum += p.prosperity * p.people;
              weight += p.people;
            }
            return weight > 0 ? sum / weight : null;
          })()
        : weightedProsperity(regions);
    if (pros !== null) {
      society.profile.prosperity = clamp(pros, 0, 1);
      society.profile.stability = clamp(
        0.35 + society.profile.prosperity * 0.5 - society.profile.corruption / 200,
        0,
        1
      );
    }
  }
}

/**
 * Reconcile big-ticket offworld gateways and trade routes across all wildland bodies, belts,
 * and active structures, then propagate offworld fulfillment back into unpromoted regions.
 */
export function reconcileSystemOffworldEconomy(
  society: SystemSociety,
  context: ReconcileOffworldContext = {}
): SystemOffworldEconomy {
  if (usesSystemEconomy(society.regime)) return { gateways: {}, routes: [] };

  const regime = normalizeRegionRegime(society.regime);
  const goods = regionGoodsForRegime(regime);
  const byId = new Map(goods.map(good => [good.id, good]));
  const bodiesById = new Map(society.effectiveBodies.map(body => [body.id, body]));
  const beltsById = new Map((context.belts ?? []).map(belt => [belt.id, belt]));
  const structures = context.structures ?? [];
  const dockedVessels = (context.vessels ?? []).filter(
    (vessel): vessel is SectorVessel & { location: Extract<SectorVessel["location"], { kind: "system" }> } =>
      vessel.location.kind === "system"
  );
  const devByCulture = new Map(society.cultures.map(culture => [culture.id, culture.development]));
  const fallbackDev = wildlandDefaultDevelopment(regime);

  const activeStructures = structures.filter(structure => structure.status === "active");
  const activePortVessels = dockedVessels.filter(
    vessel => vessel.status === "active" && vesselHasPortCapability(vessel)
  );
  const hasSystemOrbital =
    activeStructures.some(structure => structure.kind === "orbital" || structure.kind === "ringworld") ||
    activePortVessels.some(vessel => vessel.location.anchor.type === "star");
  const activeBodyAnchors = new Set<string>();
  const activeBeltAnchors = new Set<string>();
  for (const structure of activeStructures) {
    if (structure.anchor.type === "body") activeBodyAnchors.add(structure.anchor.parentId);
    else if (structure.anchor.type === "belt") activeBeltAnchors.add(structure.anchor.beltId);
  }
  for (const vessel of activePortVessels) {
    if (vessel.location.anchor.type === "body") activeBodyAnchors.add(vessel.location.anchor.parentId);
    else if (vessel.location.anchor.type === "belt") activeBeltAnchors.add(vessel.location.anchor.beltId);
  }

  const gateways: Record<string, OffworldGateway> = {};
  const bodyGates = new Map<string, GateCheckResult>();

  for (const [bodyId, bodySociety] of Object.entries(society.bodies)) {
    const body = bodiesById.get(bodyId);
    if (!body?.colonizable || body.archetype === "gas_giant") continue;
    const hasActiveAnchor = activeBodyAnchors.has(bodyId);
    const dev = bodyDevelopment(bodySociety, devByCulture, fallbackDev);
    const gate = canTradeOffworld({
      kind: "body",
      regime: society.regime,
      body,
      society: bodySociety,
      development: dev,
      hasActiveAnchor,
      hasSystemOrbital
    });
    bodyGates.set(bodyId, gate);
    const gravityCost = gravityCostForBody(body.archetype, body.astro.radius, hasActiveAnchor || hasSystemOrbital);
    const lists = bodyOffworldLists(bodySociety, byId, regime, gravityCost === 0);
    gateways[bodyId] = {
      nodeId: bodyId,
      kind: "body",
      name: body.name,
      orbitAU: bodyOrbitAU(body, bodiesById),
      gravityCost,
      offworldCapable: gate.capable,
      gateReason: gate.reason,
      gatewayRegionIds: lists.portIds,
      exports: lists.exports,
      imports: lists.imports,
      measured: Boolean(bodySociety.regionMap?.measured)
    };
  }

  const hasUnlockedCore = society.cores.some(coreId => bodyGates.get(coreId)?.capable);
  for (const [beltId, beltSociety] of Object.entries(society.belts)) {
    const belt = beltsById.get(beltId);
    const gate = canTradeOffworld({
      kind: "belt",
      regime: society.regime,
      beltSociety,
      hasActiveAnchor: activeBeltAnchors.has(beltId),
      hasUnlockedCore
    });
    const composition: BeltComposition = belt?.composition ?? "metallic";
    const exports = pickRegimeGoods(BELT_EXPORTS[composition], byId, regime, true);
    const exportSet = new Set(exports);
    const imports =
      beltSociety.polities.length > 0 && (beltSociety.population ?? 0) > 0
        ? pickRegimeGoods(BELT_IMPORTS, byId, regime, true).filter(id => !exportSet.has(id))
        : [];
    gateways[beltId] = {
      nodeId: beltId,
      kind: "belt",
      name: belt?.name ?? beltId,
      orbitAU: belt ? beltOrbitAU(belt) : 2.7,
      gravityCost: 0,
      offworldCapable: gate.capable,
      gateReason: gate.reason,
      gatewayRegionIds: [],
      exports,
      imports,
      measured: false
    };
  }

  for (const structure of structures) {
    const gate = canTradeOffworld({ kind: "structure", regime: society.regime, structure });
    const gravityCost = gravityCostForStructure(structure);
    const zeroG = gravityCost === 0;
    const niche = structure.kind === "station" ? STATION_NICHES[structure.role] : MEGASTRUCTURE_NICHE;
    const exports = pickRegimeGoods(niche.exports, byId, regime, zeroG);
    const exportSet = new Set(exports);
    const imports = pickRegimeGoods(niche.imports, byId, regime, zeroG).filter(id => !exportSet.has(id));
    gateways[structure.id] = {
      nodeId: structure.id,
      kind: "structure",
      name: structure.name,
      orbitAU: structureOrbitAU(structure, bodiesById, beltsById),
      gravityCost,
      offworldCapable: gate.capable,
      gateReason: gate.reason,
      gatewayRegionIds: [],
      exports,
      imports,
      measured: false
    };
  }

  for (const vessel of dockedVessels) {
    const capable = vessel.status === "active" && (regime !== "shattered" || vesselHasPortCapability(vessel));
    const gateReason =
      vessel.status !== "active"
        ? vessel.status
        : capable
          ? regime === "shattered"
            ? "docked relay"
            : "docked megaship"
          : "dormant hull";
    const niche = vesselNiche(vessel);
    const exports = pickRegimeGoods(niche.exports, byId, regime, true);
    const exportSet = new Set(exports);
    const imports = pickRegimeGoods(niche.imports, byId, regime, true).filter(id => !exportSet.has(id));
    gateways[vessel.id] = {
      nodeId: vessel.id,
      kind: "vessel",
      name: vessel.name,
      orbitAU: anchorOrbitAU(vessel.location.anchor, bodiesById, beltsById),
      gravityCost: 0,
      offworldCapable: capable,
      gateReason,
      gatewayRegionIds: [],
      exports,
      imports,
      measured: false
    };
  }

  const ordered = Object.values(gateways).sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  const routes: OffworldTradeRoute[] = [];
  for (const target of ordered) {
    if (!target.offworldCapable) continue;
    for (const goodId of target.imports) {
      const good = byId.get(goodId);
      if (!good) continue;
      let bestSource: OffworldGateway | undefined;
      let bestCost = Infinity;
      for (const source of ordered) {
        if (source.nodeId === target.nodeId || !source.exports.includes(goodId)) continue;
        const canScavengeRuins =
          regime === "shattered" &&
          goodId === "scrap" &&
          source.kind === "body" &&
          society.bodies[source.nodeId]?.role === "ruins" &&
          good.value >= transferCost(source, target) * OFFWORLD_VALUE_THRESHOLD;
        if (!canScavengeRuins && !canShipGoodOffworld(good, source, target, regime)) continue;
        const cost = transferCost(source, target);
        if (cost < bestCost) {
          bestCost = cost;
          bestSource = source;
        }
      }
      if (bestSource) {
        routes.push({ fromId: bestSource.nodeId, toId: target.nodeId, goodId, cost: bestCost });
      }
    }
  }

  for (const [bodyId, bodySociety] of Object.entries(society.bodies)) {
    const map = bodySociety.regionMap;
    if (!map?.regions.length) continue;
    const gateway = gateways[bodyId];
    const incomingRoutes = routes.filter(route => route.toId === bodyId);
    const outgoingRoutes = routes.filter(route => route.fromId === bodyId);
    const metNeeds = new Set(incomingRoutes.map(route => route.goodId));
    const exportedOffworld = new Set(outgoingRoutes.map(route => route.goodId));
    const partners = [
      ...new Set([...incomingRoutes.map(route => route.fromId), ...outgoingRoutes.map(route => route.toId)])
    ].sort();

    if (map.measured) {
      for (const region of map.regions) {
        if (region.economyRole === "port") region.offworldLinks = partners;
        else delete region.offworldLinks;
      }
      continue;
    }

    const { reachable: portReachable, neighbors: routeNeighbors } = portReachableMarkets(map);
    const marketCount = map.economy?.markets.length ?? 0;
    const clusterProduces = new Map<string, Set<RegionGoodId>>();
    const incomingLocal = new Map<string, Set<RegionGoodId>>();
    for (const marketId of map.economy?.markets ?? []) {
      clusterProduces.set(marketId, new Set());
      incomingLocal.set(marketId, new Set());
    }
    for (const region of map.regions) {
      const prod = clusterProduces.get(region.marketId ?? "");
      for (const id of region.produces ?? []) prod?.add(id);
    }
    for (const flow of map.economy?.trade ?? []) incomingLocal.get(flow.toRegionId)?.add(flow.goodId);

    const hasLand = map.regions.some(region => region.terrain !== "sea");
    for (const region of map.regions) {
      if (region.economyRole === "port") {
        region.offworldLinks = partners;
        if (gateway?.offworldCapable && exportedOffworld.size) {
          const current = new Set(region.exportGoods ?? []);
          for (const id of exportedOffworld) current.add(id);
          region.exportGoods = [...current];
        }
      } else {
        delete region.offworldLinks;
      }

      if ((region.terrain === "sea" && hasLand) || region.population <= 0) continue;
      const produces = region.produces ?? [];
      const needs = region.needs ?? [];
      const localCluster = clusterProduces.get(region.marketId ?? "");
      const incoming = incomingLocal.get(region.marketId ?? "");
      const canUseOffworld = Boolean(gateway?.offworldCapable && region.marketId && portReachable.has(region.marketId));
      const isLocalMet = (id: RegionGoodId) =>
        produces.includes(id) || Boolean(localCluster?.has(id)) || Boolean(incoming?.has(id));
      const isOffworldMet = (id: RegionGoodId) => isLocalMet(id) || (canUseOffworld && metNeeds.has(id));

      const localNeeds = needs.filter(id => !byId.get(id)?.offworld);
      const offworldNeeds = needs.filter(id => byId.get(id)?.offworld);
      const localCoverage = localNeeds.length ? localNeeds.filter(isLocalMet).length / localNeeds.length : 1;
      const offworldCoverage = offworldNeeds.length
        ? offworldNeeds.filter(isOffworldMet).length / offworldNeeds.length
        : 1;
      const connectedMarket = region.marketId
        ? (routeNeighbors.get(region.marketId)?.size ?? 0) > 0 || marketCount <= 1
        : false;
      const access = region.economyRole === "port" || region.marketId === region.id ? 1 : connectedMarket ? 0.85 : 0.65;
      region.prosperity = computeRegionProsperity({
        localCoverage,
        offworldCoverage,
        access,
        suitability: region.suitability
      });
    }
    refreshWildlandBodyProfiles(bodySociety);
  }

  const offworld: SystemOffworldEconomy = { gateways, routes };
  society.offworld = offworld;
  return offworld;
}
