// World population and claim readouts for a star system. Procedural worlds split the system's
// population budget by capacity; authored megastructures carry an absolute estimate. Derived
// values are never saved: a readout always follows the body, the shares and the development.

import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import type {
  BeltSociety,
  BodyCultureShare,
  BodySociety,
  StructureSociety,
  SystemPolityRecord,
  SystemSociety
} from "@/model/system/system-society";
import type { StatProfile } from "@/model/system/system-stats";
import type { SystemStructure } from "@/model/system/system-structures";

const AU_KM = 149_597_870.7;
const DEFAULT_RADIUS_KM = 6371;
const DEFAULT_HYDROGRAPHICS = 30;
/** people/km² on a settled world at development 50, by habitability index */
const HI_DENSITY = [60, 12, 0.4, 0.02, 0, 0] as const;
/** km² of land per settlement, by habitability index */
const HI_SPACING_KM2 = [5e6, 8e6, 2.5e7, 6e7, 1e8, 1e8] as const;

const ARCHETYPE_FACTOR: Record<string, number> = {
  terran: 1,
  volcanic: 0.6,
  martian: 0.45,
  lunar: 0.25,
  icy_moon: 0.15,
  titan: 0.1
};

const ROLE_FACTOR: Record<string, number> = {
  cradle: 2,
  colony_multi: 1,
  native_romantic: 1,
  charter: 0.35,
  outpost: 0.08,
  ruins: 0
};

const ROLE_FLOOR: Record<string, number> = {
  cradle: 2_000_000,
  colony_multi: 500_000,
  native_romantic: 250_000,
  charter: 50_000,
  outpost: 5_000,
  ruins: 0
};

const STATION_TIER_PEOPLE: Record<string, number> = {
  outpost: 2_000,
  station: 200_000,
  citadel: 2_000_000,
  arcology: 50_000_000
};

const STATION_ROLE_FACTOR: Record<string, number> = {
  habitat: 1,
  trade_hub: 1.5,
  citadel: 1.2,
  shipyard: 0.8,
  research: 0.5,
  mining: 0.3,
  waystation: 0.2
};

const STATUS_FACTOR: Record<string, number> = { active: 1, construction: 0.3, derelict: 0.05, ruin: 0 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const finite = (value: number | undefined, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function hiDensity(hi: number): number {
  return HI_DENSITY[clamp(Math.round(hi), 1, 6) - 1] ?? 0;
}

function hiSpacing(hi: number): number {
  return HI_SPACING_KM2[clamp(Math.round(hi), 1, 6) - 1] ?? HI_SPACING_KM2[5];
}

/** The settled land of a planet or moon, in km²; fake/legacy bodies fall back to Earth's radius. */
export function bodyLandAreaKm2(body: Pick<CelestialBody, "astro">): number {
  const radius = Math.max(1, finite(body.astro.radius, DEFAULT_RADIUS_KM));
  const hydro = clamp(finite(body.astro.hydrographics, DEFAULT_HYDROGRAPHICS), 0, 100);
  return 4 * Math.PI * radius ** 2 * (1 - hydro / 100);
}

/** The settled band of an Orbital or Ringworld, in km²; stations and Dyson swarms have no land. */
export function structureLandAreaKm2(
  structure: SystemStructure,
  settledFraction = defaultSettledFraction(structure.kind)
): number {
  if (structure.kind === "station" || structure.kind === "dyson") return 0;
  const hydro = clamp(finite(structure.hydrographics, DEFAULT_HYDROGRAPHICS), 0, 100);
  const total =
    structure.kind === "orbital"
      ? Math.PI * structure.diameterKm * structure.widthKm
      : 2 * Math.PI * structure.anchor.orbitAU * AU_KM * structure.widthKm;
  return total * (1 - hydro / 100) * clamp(settledFraction, 0, 1);
}

/** Share of a megastructure's surface the population actually inhabits. */
export function defaultSettledFraction(kind: SystemStructure["kind"]): number {
  if (kind === "orbital") return 0.12;
  if (kind === "ringworld") return 0.01;
  return 0;
}

function developmentFactor(development: number): number {
  return clamp((development / 50) ** 1.5, 0.2, 20);
}

/** Area-derived settlement count: a moon gets a town, a super-Earth a hundred cities. */
export function targetBurgsForBody(body: Pick<CelestialBody, "astro">, role: string, hi = body.astro.HI): number {
  if (role === "ruins") return 0;
  const spacing = hiSpacing(hi);
  const land = bodyLandAreaKm2(body);
  const multiplier =
    role === "cradle"
      ? 1.2
      : role === "native_romantic"
        ? 1
        : role === "colony_multi"
          ? 0.8
          : role === "charter"
            ? 0.45
            : 0.2;
  const min = role === "cradle" ? 6 : role === "native_romantic" ? 4 : role === "colony_multi" ? 3 : 1;
  const max =
    role === "cradle"
      ? 60
      : role === "native_romantic"
        ? 40
        : role === "colony_multi"
          ? 30
          : role === "charter"
            ? 16
            : 6;
  return clamp(Math.round((land / spacing) * multiplier), min, max);
}

/** People per settlement on an enclosed world; a high-tech dome city is not a village. */
function peoplePerSettlement(development: number): number {
  return 200_000 * developmentFactor(development);
}

/**
 * Relative weight of a world in the system population budget. Hostile worlds use a sealed-habitat
 * capacity instead of pretending their whole surface is a biosphere.
 */
export function bodyCapacity(
  body: Pick<CelestialBody, "astro" | "archetype">,
  role: string,
  development: number,
  hi = body.astro.HI
): number {
  if (role === "ruins") return 0;
  const land = bodyLandAreaKm2(body);
  const open =
    land *
    hiDensity(hi) *
    (ARCHETYPE_FACTOR[body.archetype] ?? 0.5) *
    developmentFactor(development) *
    (ROLE_FACTOR[role] ?? 0.1);
  const sealed = hi >= 3 ? targetBurgsForBody(body, role, hi) * peoplePerSettlement(development) : 0;
  return Math.max(open, sealed, ROLE_FLOOR[role] ?? 0);
}

/** Absolute population of an authored station, Orbital, Ringworld or Dyson structure. */
export function estimateStructurePopulation(structure: SystemStructure, development = 60): number {
  const status = STATUS_FACTOR[structure.status] ?? 0;
  if (!status) return 0;
  if (structure.kind === "station") {
    const base = (STATION_TIER_PEOPLE[structure.tier] ?? 0) * (STATION_ROLE_FACTOR[structure.role] ?? 1);
    return Math.round(base * developmentFactor(development) * status);
  }
  if (structure.kind === "dyson") {
    const variantFactor = structure.variant === "matrioshka" ? 100 : structure.variant === "shell" ? 10 : 1;
    return Math.round(1_000_000 * variantFactor * (structure.completionPct / 100) * developmentFactor(development));
  }
  const land = structureLandAreaKm2(structure);
  return Math.round(land * hiDensity(structure.HI) * developmentFactor(development) * status);
}

/** Absolute population of a belt's habitats and mining stations. */
export function estimateBeltPopulation(belt: Belt, development = 60): number {
  const base = belt.density === "dense" ? 400_000 : belt.density === "sparse" ? 20_000 : 100_000;
  return Math.round(base * developmentFactor(development));
}

export interface ClaimReadout {
  people: number;
  areaKm2: number;
  claimedPeople: number;
  claimedAreaKm2: number;
  unclaimedPeople: number;
  unclaimedAreaKm2: number;
  polities: Array<{ polity: SystemPolityRecord; people: number; areaKm2: number }>;
  cultures: Array<{ share: BodyCultureShare; people: number; areaKm2: number }>;
}

function claimReadout(
  people: number,
  areaKm2: number,
  polities: readonly SystemPolityRecord[],
  cultures: readonly BodyCultureShare[]
): ClaimReadout {
  const rows = polities.map(polity => ({
    polity,
    people: Math.round(people * clamp(polity.share, 0, 1)),
    areaKm2: areaKm2 * clamp(polity.share, 0, 1)
  }));
  const claimedPeople = rows.reduce((sum, row) => sum + row.people, 0);
  const claimedAreaKm2 = rows.reduce((sum, row) => sum + row.areaKm2, 0);
  return {
    people,
    areaKm2,
    claimedPeople,
    claimedAreaKm2,
    unclaimedPeople: Math.max(0, people - claimedPeople),
    unclaimedAreaKm2: Math.max(0, areaKm2 - claimedAreaKm2),
    polities: rows,
    cultures: cultures.map(share => ({
      share,
      people: Math.round(people * clamp(share.share, 0, 1)),
      areaKm2: areaKm2 * clamp(share.share, 0, 1)
    }))
  };
}

export function bodyClaimReadout(body: BodySociety): ClaimReadout {
  return claimReadout(body.population ?? 0, body.landAreaKm2 ?? 0, body.polities, body.cultures);
}

export function structureClaimReadout(society: StructureSociety): ClaimReadout {
  return claimReadout(society.population ?? 0, society.areaKm2 ?? 0, society.polities, society.cultures);
}

export function beltClaimReadout(society: BeltSociety): ClaimReadout {
  return claimReadout(society.population ?? 0, 0, society.polities, []);
}

export interface CultureTotal {
  people: number;
  areaKm2: number;
  claims: number;
}

/** Population and area held by every culture, including its share of the unclaimed land. */
export function cultureTotals(society: SystemSociety): Map<string, CultureTotal> {
  const totals = new Map<string, CultureTotal>();
  const add = (cultureId: string, people: number, areaKm2: number, claims: number) => {
    const current = totals.get(cultureId) ?? { people: 0, areaKm2: 0, claims: 0 };
    totals.set(cultureId, {
      people: current.people + people,
      areaKm2: current.areaKm2 + areaKm2,
      claims: current.claims + claims
    });
  };
  for (const body of Object.values(society.bodies)) {
    const population = body.population ?? 0;
    const area = body.landAreaKm2 ?? 0;
    for (const share of body.cultures) add(share.cultureId, population * share.share, area * share.share, 0);
    for (const polity of body.polities) add(polity.cultureId, 0, 0, 1);
  }
  for (const structure of Object.values(society.structures ?? {})) {
    const population = structure.population ?? 0;
    const area = structure.areaKm2 ?? 0;
    for (const share of structure.cultures) add(share.cultureId, population * share.share, area * share.share, 0);
    for (const polity of structure.polities) add(polity.cultureId, 0, 0, 1);
  }
  for (const belt of Object.values(society.belts)) {
    const population = belt.population ?? 0;
    for (const polity of belt.polities) add(polity.cultureId, population * polity.share, 0, 1);
  }
  return totals;
}

/** A culture's stats, aggregated from the worlds and structures its share touches. */
export function cultureStatProfile(society: SystemSociety, cultureId: string): StatProfile | undefined {
  let weight = 0;
  let product = 0;
  let development = 0;
  let stability = 0;
  let prosperity = 0;
  let taxBurden = 0;
  let corruption = 0;
  let stabilityWeight = 0;
  let prosperityWeight = 0;
  let measured = false;

  const add = (profile: StatProfile | undefined, share: number) => {
    if (!profile || share <= 0) return;
    const w = Math.max(0, profile.people) * share;
    if (w <= 0) return;
    weight += w;
    development += profile.development * w;
    product += profile.product * share;
    taxBurden += profile.taxBurden * w;
    corruption += profile.corruption * w;
    measured ||= profile.measured;
    if (profile.stability !== null) {
      stability += profile.stability * w;
      stabilityWeight += w;
    }
    if (profile.prosperity !== null) {
      prosperity += profile.prosperity * w;
      prosperityWeight += w;
    }
  };

  for (const body of Object.values(society.bodies)) {
    const share = body.cultures.find(culture => culture.cultureId === cultureId)?.share;
    if (share) add(body.profile, share);
  }
  for (const structure of Object.values(society.structures ?? {})) {
    const share = structure.cultures.find(culture => culture.cultureId === cultureId)?.share;
    if (share) add(structure.profile, share);
  }
  if (weight <= 0) return undefined;

  return {
    people: Math.round(weight),
    development: development / weight,
    stability: stabilityWeight > 0 ? stability / stabilityWeight : null,
    prosperity: prosperityWeight > 0 ? prosperity / prosperityWeight : null,
    product,
    productPerPerson: product / weight,
    taxBurden: taxBurden / weight,
    corruption: corruption / weight,
    authority: measured ? "world" : "estimate",
    measured
  };
}

/** The system's whole settled population and land, across worlds, belts and structures. */
export function societyTotals(society: SystemSociety): { people: number; areaKm2: number } {
  let people = 0;
  let areaKm2 = 0;
  let hasBodyPopulation = false;
  for (const body of Object.values(society.bodies)) {
    if (body.population !== undefined) hasBodyPopulation = true;
    people += body.population ?? 0;
    areaKm2 += body.landAreaKm2 ?? 0;
  }
  if (!hasBodyPopulation) people = society.systemPopulation ?? 0;
  for (const structure of Object.values(society.structures ?? {})) {
    people += structure.population ?? 0;
    areaKm2 += structure.areaKm2 ?? 0;
  }
  for (const belt of Object.values(society.belts)) people += belt.population ?? 0;
  return { people, areaKm2 };
}
