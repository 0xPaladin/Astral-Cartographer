import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import { composeSystemSeed } from "@/model/system/system-seed";
import { createRng, type Rng } from "@/utils/rng";

export const BELT_COMPOSITIONS = ["silicate", "metallic", "icy", "debris"] as const;
export type BeltComposition = (typeof BELT_COMPOSITIONS)[number];

export const BELT_DENSITIES = ["sparse", "moderate", "dense"] as const;
export type BeltDensity = (typeof BELT_DENSITIES)[number];

export interface BeltOverride {
  name?: string;
  innerAU?: number;
  outerAU?: number;
  composition?: BeltComposition;
  density?: BeltDensity;
  removed?: boolean;
  lock?: boolean;
}

export const STRUCTURE_KINDS = ["station", "orbital", "ringworld", "dyson"] as const;
export type StructureKind = (typeof STRUCTURE_KINDS)[number];

export const STRUCTURE_STATUSES = ["active", "construction", "derelict", "ruin"] as const;
export type StructureStatus = (typeof STRUCTURE_STATUSES)[number];

export const STRUCTURE_ANCHOR_ZONES = ["low", "high", "lagrange"] as const;
export type StructureAnchorZone = (typeof STRUCTURE_ANCHOR_ZONES)[number];

export const STATION_ROLES = [
  "shipyard",
  "citadel",
  "trade_hub",
  "habitat",
  "mining",
  "research",
  "waystation"
] as const;
export type StationRole = (typeof STATION_ROLES)[number];

export const STATION_TIERS = ["outpost", "station", "citadel", "arcology"] as const;
export type StationTier = (typeof STATION_TIERS)[number];

export const STATION_GRAVITIES = ["zero_g", "spin", "artificial"] as const;
export type StationGravity = (typeof STATION_GRAVITIES)[number];

export const DYSON_VARIANTS = ["swarm", "shell", "matrioshka"] as const;
export type DysonVariant = (typeof DYSON_VARIANTS)[number];

export type StarAnchor = { type: "star"; orbitAU: number };
export type BodyAnchor = { type: "body"; parentId: string; zone: StructureAnchorZone };
export type BeltAnchor = { type: "belt"; beltId: string };
export type StructureAnchor = StarAnchor | BodyAnchor | BeltAnchor;

export interface BaseStructure {
  id: string;
  name: string;
  kind: StructureKind;
  anchor: StructureAnchor;
  status: StructureStatus;
  notes?: string;
  lock?: boolean;
  removed?: boolean;
}

export interface StationStructure extends BaseStructure {
  kind: "station";
  role: StationRole;
  tier: StationTier;
  gravity: StationGravity;
}

export interface OrbitalStructure extends BaseStructure {
  kind: "orbital";
  anchor: StarAnchor;
  diameterKm: number;
  widthKm: number;
  gravityG: number;
  atmosphere: string;
  hydrographics: number;
  HI: number;
  /** Planned hook for Phase 6 cylindrical/strip 2D FMG map generation. */
  mapTopology?: "strip2d";
}

export interface RingworldStructure extends BaseStructure {
  kind: "ringworld";
  anchor: StarAnchor;
  widthKm: number;
  rimWallKm: number;
  shadowSquares: boolean;
  atmosphere: string;
  hydrographics: number;
  HI: number;
  /** Planned hook for Phase 6 cylindrical/strip 2D FMG map generation. */
  mapTopology?: "strip2d";
}

export interface DysonStructure extends BaseStructure {
  kind: "dyson";
  anchor: StarAnchor;
  variant: DysonVariant;
  completionPct: number;
}

export type SystemStructure = StationStructure | OrbitalStructure | RingworldStructure | DysonStructure;

export interface CreateStructureOptions {
  id: string;
  name?: string;
  anchor?: StructureAnchor;
  status?: StructureStatus;
  lock?: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const starOrbit = (anchor: StructureAnchor | undefined, fallbackAU: number): StarAnchor => ({
  type: "star",
  orbitAU: Math.max(0.05, anchor?.type === "star" ? anchor.orbitAU : fallbackAU)
});

/** Build a valid default structure record for a given non-planetoid kind. */
export function createDefaultStructure(kind: StructureKind, options: CreateStructureOptions): SystemStructure {
  const status = options.status ?? "active";
  const base = {
    id: options.id,
    status,
    ...(options.lock !== undefined ? { lock: options.lock } : {})
  };
  switch (kind) {
    case "station":
      return {
        ...base,
        name: options.name ?? "Orbital Station",
        kind: "station",
        anchor: options.anchor ?? { type: "star", orbitAU: 1 },
        role: "habitat",
        tier: "station",
        gravity: "spin"
      };
    case "orbital":
      return {
        ...base,
        name: options.name ?? "Orbital Ring",
        kind: "orbital",
        anchor: starOrbit(options.anchor, 1),
        diameterKm: 3_000_000,
        widthKm: 2_000,
        gravityG: 1,
        atmosphere: "Breathable",
        hydrographics: 65,
        HI: 1,
        mapTopology: "strip2d"
      };
    case "ringworld":
      return {
        ...base,
        name: options.name ?? "Ringworld",
        kind: "ringworld",
        anchor: starOrbit(options.anchor, 1),
        widthKm: 1_600_000,
        rimWallKm: 1_600,
        shadowSquares: true,
        atmosphere: "Breathable",
        hydrographics: 65,
        HI: 1,
        mapTopology: "strip2d"
      };
    case "dyson":
      return {
        ...base,
        name: options.name ?? "Dyson Swarm",
        kind: "dyson",
        anchor: starOrbit(options.anchor, 0.5),
        variant: "swarm",
        completionPct: 25
      };
  }
}

/** Clamp numeric invariants and ensure anchor matches the structure kind. */
export function normalizeStructure(structure: SystemStructure): SystemStructure {
  const name = structure.name.trim() || "Unnamed Structure";
  switch (structure.kind) {
    case "station":
      return {
        ...structure,
        name,
        anchor:
          structure.anchor.type === "star"
            ? { type: "star", orbitAU: Math.max(0.05, structure.anchor.orbitAU) }
            : structure.anchor
      };
    case "orbital":
      return {
        ...structure,
        name,
        anchor: starOrbit(structure.anchor, 1),
        diameterKm: Math.max(100, structure.diameterKm),
        widthKm: Math.max(10, structure.widthKm),
        gravityG: clamp(structure.gravityG, 0.05, 5),
        hydrographics: clamp(Math.round(structure.hydrographics), 0, 100),
        HI: clamp(Math.round(structure.HI), 1, 6),
        mapTopology: "strip2d"
      };
    case "ringworld":
      return {
        ...structure,
        name,
        anchor: starOrbit(structure.anchor, 1),
        widthKm: Math.max(100, structure.widthKm),
        rimWallKm: Math.max(10, structure.rimWallKm),
        hydrographics: clamp(Math.round(structure.hydrographics), 0, 100),
        HI: clamp(Math.round(structure.HI), 1, 6),
        mapTopology: "strip2d"
      };
    case "dyson":
      return {
        ...structure,
        name,
        anchor: starOrbit(structure.anchor, 0.5),
        completionPct: clamp(Math.round(structure.completionPct), 0, 100)
      };
  }
}

export interface SeedSystemStructuresOptions {
  systemSeed: string;
  systemHook?: string;
  worldTags?: readonly string[];
  bodies: readonly CelestialBody[];
  belts: readonly Belt[];
  homeworldId: string;
  isSolPreset?: boolean;
  isCore?: boolean;
  population?: number;
}

const ROLE_DEFAULT_ZONES: Record<StationRole, StructureAnchorZone> = {
  shipyard: "low",
  trade_hub: "low",
  habitat: "low",
  citadel: "lagrange",
  waystation: "lagrange",
  research: "high",
  mining: "high"
};

const ROLE_TITLES: Record<StationRole, string> = {
  shipyard: "Shipyard",
  citadel: "Bastion",
  trade_hub: "Exchange",
  habitat: "Habitat",
  mining: "Extractor",
  research: "Observatory",
  waystation: "Waystation"
};

const STATUS_PREFIX: Partial<Record<StructureStatus, string>> = {
  construction: "Unfinished",
  derelict: "Derelict",
  ruin: "Ruined"
};

const TIER_ORDER: readonly StationTier[] = ["outpost", "station", "citadel", "arcology"];

export function isGeneratedStructureId(id: string): boolean {
  return id.startsWith("hook-struct-") || id.startsWith("tag-struct-");
}

function nextGeneratedStructureId(
  sources: readonly string[],
  counters: { hookCount: number; tagCounts: Map<string, number> }
): string {
  const lead = sources[0] ?? "hook:seed";
  if (lead.startsWith("hook:")) {
    counters.hookCount += 1;
    return `hook-struct-${counters.hookCount}`;
  }
  const tagId = lead.startsWith("tag:") ? lead.slice(4) : lead;
  const count = (counters.tagCounts.get(tagId) ?? 0) + 1;
  counters.tagCounts.set(tagId, count);
  return `tag-struct-${tagId}-${count}`;
}

function pickGasBody(bodies: readonly CelestialBody[]): CelestialBody | undefined {
  return bodies.find(body => body.archetype === "gas_giant" || body.astro?.type === "gas giant");
}

function pickStarAnchor(rng: Rng, minAU: number, maxAU: number): StarAnchor {
  const au = minAU + rng.next() * (maxAU - minAU);
  return { type: "star", orbitAU: Math.round(au * 100) / 100 };
}

function resolveSeedAnchor(
  hint: "homeworld" | "primary" | "gas" | "outer" | "belt" | undefined,
  role: StationRole,
  bodies: readonly CelestialBody[],
  belts: readonly Belt[],
  homeworldId: string,
  usedBodyZones: Set<string>,
  rng: Rng
): { anchor: StructureAnchor; label: string } {
  if (hint === "belt" && belts.length > 0) {
    const belt = belts[0]!;
    return { anchor: { type: "belt", beltId: belt.id }, label: belt.name };
  }

  let targetBody: CelestialBody | undefined;
  if (hint === "gas") {
    targetBody = pickGasBody(bodies) ?? bodies.at(-1);
  } else if (hint === "outer" || hint === "belt") {
    targetBody = bodies.at(-1) ?? bodies[0];
  } else {
    targetBody = bodies.find(body => body.id === homeworldId) ?? bodies[0];
  }

  if (targetBody) {
    const preferredZone: StructureAnchorZone =
      hint === "gas" || hint === "outer" || hint === "belt" ? "high" : ROLE_DEFAULT_ZONES[role];
    const zoneOrder: StructureAnchorZone[] = [
      preferredZone,
      ...STRUCTURE_ANCHOR_ZONES.filter(zone => zone !== preferredZone)
    ];
    const chosenZone = zoneOrder.find(zone => !usedBodyZones.has(`${targetBody.id}:${zone}`)) ?? preferredZone;
    usedBodyZones.add(`${targetBody.id}:${chosenZone}`);
    return { anchor: { type: "body", parentId: targetBody.id, zone: chosenZone }, label: targetBody.name };
  }

  const starAnchor = pickStarAnchor(rng, hint === "outer" || hint === "belt" ? 2.2 : 0.9, 4.2);
  return { anchor: starAnchor, label: hint === "outer" ? "Outer" : "Primary" };
}

function resolveSeedTier(minTier: StationTier | undefined, isCore?: boolean, population = 0): StationTier {
  const minIndex = minTier ? TIER_ORDER.indexOf(minTier) : -1;
  let computedIndex = isCore || population >= 20 ? 1 : 0;
  if ((isCore && population >= 80) || population >= 150) {
    computedIndex = Math.max(computedIndex, 2);
  }
  const finalIndex = Math.max(minIndex, computedIndex);
  return TIER_ORDER[Math.min(finalIndex, TIER_ORDER.length - 1)]!;
}

function resolveSeedGravity(role: StationRole, tier: StationTier, status: StructureStatus): StationGravity {
  if (role === "mining" || status === "derelict" || status === "ruin") return "zero_g";
  if (role === "waystation" || tier === "outpost") return "spin";
  return "artificial";
}

function buildSeedName(label: string, role: StationRole, status: StructureStatus, nameHint?: string): string {
  if (nameHint) return `${label} ${nameHint}`;
  const statusPrefix = STATUS_PREFIX[status];
  const noun = ROLE_TITLES[role];
  return statusPrefix ? `${label} ${statusPrefix} ${noun}` : `${label} ${noun}`;
}

/** Generate unlocked station structures driven by a sector system's hook and world tags. */
export function seedSystemStructures(options: SeedSystemStructuresOptions): StationStructure[] {
  if (options.isSolPreset) return [];
  if (!options.systemHook && !options.worldTags?.length) return [];

  const plan = composeSystemSeed(options.systemHook, options.worldTags);
  if (!plan.structures.length) return [];

  const counters = { hookCount: 0, tagCounts: new Map<string, number>() };
  const usedBodyZones = new Set<string>();
  const out: StationStructure[] = [];

  for (const spec of plan.structures) {
    const id = nextGeneratedStructureId(spec.sources, counters);
    const rng = createRng(`${options.systemSeed}/struct/${id}`);
    const status: StructureStatus = spec.status ?? "active";
    const { anchor, label } = resolveSeedAnchor(
      spec.anchorHint,
      spec.role,
      options.bodies,
      options.belts,
      options.homeworldId,
      usedBodyZones,
      rng
    );
    const tier = resolveSeedTier(spec.minTier, options.isCore, options.population);
    const gravity = resolveSeedGravity(spec.role, tier, status);
    const name = buildSeedName(label, spec.role, status, spec.nameHint);
    const station = normalizeStructure({
      id,
      name,
      kind: "station",
      anchor,
      status,
      role: spec.role,
      tier,
      gravity,
      lock: false
    }) as StationStructure;
    out.push(station);
  }

  return out;
}
