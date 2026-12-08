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
