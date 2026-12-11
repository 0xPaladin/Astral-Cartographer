import type { StructureAnchor, StructureStatus } from "@/model/system/system-structures";

export const VESSEL_CLASSES = [
  "worldship",
  "ark",
  "foundry",
  "fleet_carrier",
  "dreadnought",
  "survey_cruiser"
] as const;
export type VesselClass = (typeof VESSEL_CLASSES)[number];

export const VESSEL_GOVERNANCES = ["autonomous_ai", "council", "command_crew", "collective", "automated"] as const;
export type VesselGovernance = (typeof VESSEL_GOVERNANCES)[number];

export const VESSEL_CAPABILITIES = [
  "habitat",
  "shipyard",
  "foundry",
  "trade_hub",
  "diplomatic",
  "military",
  "research"
] as const;
export type VesselCapability = (typeof VESSEL_CAPABILITIES)[number];

export type VesselLocation =
  | { kind: "system"; burgId: number; anchor: StructureAnchor }
  | { kind: "sector"; x: number; y: number }
  | { kind: "transit"; fromBurgId: number; toBurgId: number; progress: number };

export interface SectorVessel {
  id: string;
  name: string;
  vesselClass: VesselClass;
  subClass?: string;
  status: StructureStatus;
  location: VesselLocation;
  governance: VesselGovernance;
  commandName?: string;
  lengthKm: number;
  widthKm: number;
  bays: number;
  speedLyPerDay: number;
  population: number;
  capabilities: VesselCapability[];
  stateId?: number;
  cultureId?: number;
  notes?: string;
  lock?: boolean;
}

export interface CreateVesselOptions {
  id: string;
  name?: string;
  subClass?: string;
  status?: StructureStatus;
  location?: VesselLocation;
  governance?: VesselGovernance;
  commandName?: string;
  stateId?: number;
  cultureId?: number;
  notes?: string;
  lock?: boolean;
}

interface VesselClassDefaults {
  name: string;
  governance: VesselGovernance;
  lengthKm: number;
  widthKm: number;
  bays: number;
  speedLyPerDay: number;
  population: number;
  capabilities: readonly VesselCapability[];
}

const VESSEL_DEFAULTS: Record<VesselClass, VesselClassDefaults> = {
  worldship: {
    name: "Worldship",
    governance: "autonomous_ai",
    lengthKm: 60,
    widthKm: 20,
    bays: 24,
    speedLyPerDay: 8,
    population: 500_000_000,
    capabilities: ["habitat", "shipyard", "foundry", "trade_hub"]
  },
  ark: {
    name: "Habitat Ark",
    governance: "council",
    lengthKm: 35,
    widthKm: 12,
    bays: 8,
    speedLyPerDay: 4,
    population: 50_000_000,
    capabilities: ["habitat", "research"]
  },
  foundry: {
    name: "Mobile Foundry",
    governance: "autonomous_ai",
    lengthKm: 25,
    widthKm: 10,
    bays: 16,
    speedLyPerDay: 6,
    population: 2_000_000,
    capabilities: ["shipyard", "foundry"]
  },
  fleet_carrier: {
    name: "Fleet Carrier",
    governance: "command_crew",
    lengthKm: 18,
    widthKm: 6,
    bays: 32,
    speedLyPerDay: 10,
    population: 500_000,
    capabilities: ["shipyard", "military", "diplomatic"]
  },
  dreadnought: {
    name: "Dreadnought",
    governance: "command_crew",
    lengthKm: 12,
    widthKm: 4,
    bays: 6,
    speedLyPerDay: 12,
    population: 120_000,
    capabilities: ["military"]
  },
  survey_cruiser: {
    name: "Survey Cruiser",
    governance: "autonomous_ai",
    lengthKm: 4,
    widthKm: 1.5,
    bays: 4,
    speedLyPerDay: 14,
    population: 15_000,
    capabilities: ["research", "diplomatic"]
  }
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const finite = (value: number, fallback: number): number => (Number.isFinite(value) ? value : fallback);

function normalizeLocation(location: VesselLocation): VesselLocation {
  switch (location.kind) {
    case "system":
      return {
        kind: "system",
        burgId: Math.max(1, Math.round(finite(location.burgId, 1))),
        anchor:
          location.anchor.type === "star"
            ? { type: "star", orbitAU: Math.max(0.05, finite(location.anchor.orbitAU, 1)) }
            : location.anchor
      };
    case "sector":
      return {
        kind: "sector",
        x: finite(location.x, 0),
        y: finite(location.y, 0)
      };
    case "transit":
      return {
        kind: "transit",
        fromBurgId: Math.max(1, Math.round(finite(location.fromBurgId, 1))),
        toBurgId: Math.max(1, Math.round(finite(location.toBurgId, 1))),
        progress: clamp(finite(location.progress, 0), 0, 1)
      };
  }
}

/** Build a valid default mobile megaship record for a given vessel class. */
export function createDefaultVessel(vesselClass: VesselClass, options: CreateVesselOptions): SectorVessel {
  const defaults = VESSEL_DEFAULTS[vesselClass];
  return normalizeVessel({
    id: options.id,
    name: options.name ?? defaults.name,
    vesselClass,
    ...(options.subClass !== undefined ? { subClass: options.subClass } : {}),
    status: options.status ?? "active",
    location: options.location ?? { kind: "sector", x: 0, y: 0 },
    governance: options.governance ?? defaults.governance,
    ...(options.commandName !== undefined ? { commandName: options.commandName } : {}),
    lengthKm: defaults.lengthKm,
    widthKm: defaults.widthKm,
    bays: defaults.bays,
    speedLyPerDay: defaults.speedLyPerDay,
    population: defaults.population,
    capabilities: [...defaults.capabilities],
    ...(options.stateId !== undefined ? { stateId: options.stateId } : {}),
    ...(options.cultureId !== undefined ? { cultureId: options.cultureId } : {}),
    ...(options.notes !== undefined ? { notes: options.notes } : {}),
    ...(options.lock !== undefined ? { lock: options.lock } : {})
  });
}

/** Clamp numeric invariants and clean optional string fields on a mobile megaship. */
export function normalizeVessel(vessel: SectorVessel): SectorVessel {
  const name = vessel.name.trim() || "Unnamed Vessel";
  const subClass = vessel.subClass?.trim();
  const commandName = vessel.commandName?.trim();
  const notes = vessel.notes?.trim();
  const capabilities = Array.from(new Set(vessel.capabilities));
  return {
    id: vessel.id,
    name,
    vesselClass: vessel.vesselClass,
    ...(subClass ? { subClass } : {}),
    status: vessel.status,
    location: normalizeLocation(vessel.location),
    governance: vessel.governance,
    ...(commandName ? { commandName } : {}),
    lengthKm: Math.max(0.1, finite(vessel.lengthKm, 1)),
    widthKm: Math.max(0.05, finite(vessel.widthKm, 0.5)),
    bays: Math.max(0, Math.round(finite(vessel.bays, 0))),
    speedLyPerDay: Math.max(0, finite(vessel.speedLyPerDay, 0)),
    population: Math.max(0, Math.round(finite(vessel.population, 0))),
    capabilities,
    ...(vessel.stateId !== undefined && Number.isInteger(vessel.stateId) && vessel.stateId >= 0
      ? { stateId: vessel.stateId }
      : {}),
    ...(vessel.cultureId !== undefined && Number.isInteger(vessel.cultureId) && vessel.cultureId >= 0
      ? { cultureId: vessel.cultureId }
      : {}),
    ...(notes ? { notes } : {}),
    ...(vessel.lock !== undefined ? { lock: vessel.lock } : {})
  };
}

/**
 * Advance a vessel's interstellar transit progress by deltaProgress [0..1].
 * Arriving at progress >= 1 docks the vessel in the destination system's inner orbit.
 */
export function advanceVesselTransit(vessel: SectorVessel, deltaProgress: number): SectorVessel {
  if (vessel.location.kind !== "transit" || !Number.isFinite(deltaProgress) || deltaProgress <= 0) return vessel;
  const progress = clamp(vessel.location.progress + deltaProgress, 0, 1);
  if (progress >= 1) {
    return normalizeVessel({
      ...vessel,
      location: { kind: "system", burgId: vessel.location.toBurgId, anchor: { type: "star", orbitAU: 1 } }
    });
  }
  return normalizeVessel({
    ...vessel,
    location: { ...vessel.location, progress }
  });
}
