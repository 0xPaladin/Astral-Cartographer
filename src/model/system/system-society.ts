import type { Alignment } from "@/data/culture-traits";
import { rollAlignment, rollValues } from "@/data/culture-traits";
import type { CultureType } from "@/data/culture-types";
import { clampDevelopment } from "@/data/development";
import { getSettingDevelopment, getSettingPack } from "@/data/settings";
import { systemPeopleFor, VOID_POPULATION_SHARE } from "@/model/physical/astral-naming";
import type { Belt } from "@/model/physical/astral-system/system";
import { resolveArchetype } from "@/model/physical/planetary-profile";
import { Cultures } from "@/model/society/cultures-generator";
import { Names } from "@/model/society/names/names-generator";
import { generateRegionMap } from "@/model/system/region-generator";
import type { CelestialBody } from "@/model/system/solar-system";
import { distributeSystemEconomy, splitAmount } from "@/model/system/system-economy";
import { allocateShares, normalizedShares, splitBodyRegions } from "@/model/system/system-population";
import {
  bodyCapacity,
  bodyLandAreaKm2,
  defaultSettledFraction,
  estimateBeltPopulation,
  estimateStructurePopulation,
  structureLandAreaKm2,
  targetBurgsForBody
} from "@/model/system/system-society-readout";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import { statOwnership } from "@/model/system/system-stats";
import type { SystemStructure } from "@/model/system/system-structures";
import { reconcileSystemOffworldEconomy, type SystemOffworldEconomy } from "@/model/system/wildland-economy";
import type { OrogenRegionRaster, RegionDetail, WorldRegion, WorldRegionMap } from "@/model/system/world-regions";
import type { PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import { getSectorColor } from "@/utils/color-utils";
import { minmax } from "@/utils/number-utils";
import { createRng, type Rng } from "@/utils/rng";

export type SystemCultureRegime = "auto" | "nearFuture" | "swordAndPlanet" | "sectorColony" | "shattered";
export type ResolvedSystemRegime = Exclude<SystemCultureRegime, "auto">;
export type BodySettlementRole = "cradle" | "colony_multi" | "charter" | "native_romantic" | "outpost" | "ruins";
export type CoreWorldsOption = "one" | "several" | "auto";

const clamp = (value: number, min: number, max: number): number => minmax(value, min, max);

/** A user-selected regime other than Auto is a wildland: independent of the sector empire. */
export function isWildlandRegime(regime: SystemCultureRegime | undefined): boolean {
  return regime !== undefined && regime !== "auto" && regime !== "sectorColony";
}

export interface SystemCultureRecord {
  id: string;
  name: string;
  base: string;
  color: string;
  ancestry?: string;
  type: CultureType;
  alignment: Alignment;
  values: string[];
  /** Target development level; values below the active setting floor act as intentional low-tech overrides. */
  development: number;
  belowFloor?: boolean;
  shield: string;
  parentCultureId?: string;
  /** a second root the culture was synthesized from, when two parented it */
  coParentCultureId?: string;
  homeBodyId: string;
  dialectNote?: string;
  lock?: boolean;
}

export type SystemPolityKind = "nation" | "house" | "charter" | "freehold" | "syndicate" | "possession";

export interface SystemPolityRecord {
  id: string;
  name: string;
  kind: SystemPolityKind;
  cultureId: string;
  /** the world whose nation owns this holding; the polity's own world when native */
  originBodyId: string;
  /** the share of the world's land this polity claims, 0..1; the rest is unclaimed */
  share: number;
  color: string;
  lock?: boolean;
  /** the holding's measured or estimated stat profile */
  profile?: StatProfile;
}

export interface BodyCultureShare {
  cultureId: string;
  share: number;
  status: "cradle" | "dominant" | "charter" | "native" | "synthesized";
}

export interface BodySociety {
  bodyId: string;
  role: BodySettlementRole;
  effectiveArchetype: PlanetaryArchetype | "gas_giant";
  effectiveHI: number;
  cultures: BodyCultureShare[];
  polities: SystemPolityRecord[];
  targetStates: number;
  targetBurgs: number;
  /** world population in people, calculated from the system total and this share */
  population?: number;
  /** share of the system population, 0..1; worlds, belts and structures sum to 1 */
  populationShare?: number;
  /** settled land in km², derived from the body's radius and hydrographics */
  landAreaKm2?: number;
  /** the world's measured or estimated stat profile */
  profile?: StatProfile;
  /** the top-down policy inherited from the sector state */
  policy?: PolityPolicy;
  /** the region-level world representation */
  detail?: RegionDetail;
  landBias?: number;
  requestedBurgs?: number;
  producedBurgs?: number;
  requestedStates?: number;
  producedStates?: number;
  regionMap?: WorldRegionMap;
  /** an authored/promoted map; generated maps rebuild deterministically and are not saved */
  regionMapAuthored?: boolean;
  summary: string;
}

/** Who holds slices of an asteroid belt: at most a syndicate or two, backed by the major powers. */
export interface BeltSociety {
  beltId: string;
  polities: SystemPolityRecord[];
  /** habitat and mining population in people, calculated from the system total and this share */
  population?: number;
  /** share of the system population, 0..1 */
  populationShare?: number;
  /** the belt's measured or estimated stat profile */
  profile?: StatProfile;
}

/** Polity claims and culture shares on a non-planetoid artificial structure. */
export interface StructureSociety {
  structureId: string;
  role: BodySettlementRole;
  cultures: BodyCultureShare[];
  polities: SystemPolityRecord[];
  /** population of the structure in people, calculated from the system total and this share */
  population?: number;
  /** share of the system population, 0..1 */
  populationShare?: number;
  /** settled land in km² (stations and Dyson swarms have none) */
  areaKm2?: number;
  /** share of the structure's surface actually inhabited */
  settledFraction?: number;
  /** the structure's measured or estimated stat profile */
  profile?: StatProfile;
  summary: string;
}

export interface SystemSociety {
  seed: string;
  requestedRegime: SystemCultureRegime;
  regime: ResolvedSystemRegime;
  settingId: string;
  cultureSet?: string;
  habitabilityBoost: boolean;
  localCultures: boolean;
  cradleBodyId: string;
  /** the people the system's worlds, belts and structures split by population share */
  systemPopulation: number;
  /** the system's effective stat profile: sector snapshot initially, measured or aggregated later */
  profile?: StatProfile;
  /** the top-down policy inherited from the sector state */
  policy?: PolityPolicy;
  /** the worlds that host major polities, in orbit order; the first is the cradle */
  cores: string[];
  /** asteroid-belt syndicates by belt id: mostly wild, at most a syndicate or two */
  belts: Record<string, BeltSociety>;
  /** structure holdings by structure id (manual-first: starts unclaimed) */
  structures: Record<string, StructureSociety>;
  cultures: SystemCultureRecord[];
  bodies: Record<string, BodySociety>;
  effectiveBodies: CelestialBody[];
  offworld?: SystemOffworldEconomy;
}

export interface SystemSocietyInput {
  systemSeed: string;
  societySeed?: string;
  bodies: CelestialBody[];
  homeworldId: string;
  regime?: SystemCultureRegime;
  cultureSet?: string;
  habitabilityBoost?: boolean;
  localCultures?: boolean;
  /** how many worlds host major polities */
  coreWorlds?: CoreWorldsOption;
  /** claimed-land shares by body id and polity culture id; anything missing is generated */
  polityShares?: Record<string, Record<string, number>>;
  /** the system's asteroid belts, rolled with the seed */
  belts?: Belt[];
  /** user-authored artificial structures in the system */
  structures?: SystemStructure[];
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  isSolPreset?: boolean;
  /** the sector system's population points; the budget is derived through the setting scale */
  systemPoints?: number;
  /** whether the sector system has a habitable world; false keeps only the void share */
  habitable?: boolean;
  /** an explicit system population budget in people, overriding systemPoints */
  systemPeople?: number;
  /** the sector state's stat snapshot, when the caller already extracted one */
  sectorProfile?: StatProfile;
  /** the sector state's fiscal policy, when the caller already extracted one */
  sectorPolicy?: PolityPolicy;
  /** override the regime's default region detail */
  regionDetail?: RegionDetail;
}

interface RootTemplate {
  name: string;
  base: string;
  color: string;
  type: CultureType;
  alignment: Alignment;
  shield: string;
  ancestry?: string;
}

const NEAR_FUTURE_ROOTS: readonly RootTemplate[] = [
  { name: "North Atlantic", base: "ENGLI", color: "#3b82f6", type: "Generic", alignment: "lawful", shield: "heater" },
  { name: "Pan-European", base: "FRENC", color: "#6366f1", type: "River", alignment: "good", shield: "french" },
  { name: "East Asian Union", base: "CHINE", color: "#ef4444", type: "Generic", alignment: "lawful", shield: "round" },
  { name: "Pacific Rim", base: "JAPAN", color: "#14b8a6", type: "Naval", alignment: "neutral", shield: "round" },
  {
    name: "Crescent Directorate",
    base: "ARABI",
    color: "#f59e0b",
    type: "Nomadic",
    alignment: "lawful",
    shield: "oval"
  },
  {
    name: "Eurasian Combine",
    base: "RUTHE",
    color: "#ec4899",
    type: "Highland",
    alignment: "neutral",
    shield: "pavise"
  },
  {
    name: "Southern Lusophone",
    base: "PORTU",
    color: "#22c55e",
    type: "Naval",
    alignment: "chaotic",
    shield: "spanish"
  },
  { name: "Deccan Syndicate", base: "KARNA", color: "#f97316", type: "River", alignment: "good", shield: "round" }
];

const SWORD_AND_PLANET_ROOTS: readonly RootTemplate[] = [
  {
    name: "Helion Highborn",
    base: "GREEK",
    color: "#e11d48",
    type: "Generic",
    alignment: "lawful",
    shield: "boeotian"
  },
  { name: "Zodangan Crown", base: "ROMAN", color: "#dc2626", type: "Highland", alignment: "evil", shield: "roman" },
  { name: "Thark Nomad", base: "TURKI", color: "#16a34a", type: "Nomadic", alignment: "chaotic", shield: "horsehead" },
  { name: "Kaldane Savant", base: "MESOP", color: "#8b5cf6", type: "Highland", alignment: "neutral", shield: "oval" },
  { name: "Canal Dynast", base: "IRANI", color: "#f59e0b", type: "River", alignment: "lawful", shield: "round" },
  { name: "Okar Ice-Clans", base: "NORDI", color: "#38bdf8", type: "Hunting", alignment: "chaotic", shield: "heater" },
  {
    name: "Korus Corsairs",
    base: "ELVEN",
    color: "#14b8a6",
    type: "Naval",
    alignment: "chaotic",
    shield: "vesicaPiscis"
  },
  {
    name: "Therns of the Poles",
    base: "ARABI",
    color: "#eab308",
    type: "Generic",
    alignment: "evil",
    shield: "fantasy5"
  }
];

const COLONY_SYNTHESIS_SUFFIXES: Record<PlanetaryArchetype, readonly string[]> = {
  terran: ["Compact", "Creole", "Commonwealth", "Freeholders", "Terrans"],
  martian: ["Redfolk", "Canal-Born", "Dustborn", "Valles", "Rustlanders"],
  lunar: ["Selenites", "Orbital", "Crater-Kin", "Voidborn", "Regolith"],
  icy_moon: ["Icebound", "Rimefolk", "Subglacial", "Tide-Born", "Cryo-Kin"],
  titan: ["Haze-Kin", "Methane Guild", "Duskborn", "Shroud", "Hydro-Nomads"],
  volcanic: ["Ashborn", "Caldera", "Forge-Kin", "Emberfolk", "Basalt"]
};

const ROMANTIC_PREFIXES: Record<PlanetaryArchetype, readonly string[]> = {
  terran: ["Emerald", "Verdant", "Cradle", "Sunlit"],
  martian: ["Crimson", "Ochre", "Dead-Sea", "Canal"],
  lunar: ["Silver", "Pale", "Crater", "Chalk"],
  icy_moon: ["Rime", "Glacial", "Glass", "Frost"],
  titan: ["Amber", "Mist", "Saffron", "Cloud"],
  volcanic: ["Cinder", "Basalt", "Radium", "Brimstone"]
};

const CHARTER_SUFFIXES = ["Consortium", "Directorate", "Concession", "Compact", "Trust", "Cartel"] as const;
const NATION_SUFFIXES = ["Union", "Federation", "Republic", "Commonwealth", "Coalition", "Bloc"] as const;
const HOUSE_SUFFIXES = ["Jeddakdom", "House", "Principality", "Dominion", "League", "Horde"] as const;
const OUTPOST_SUFFIXES = ["Collective", "Guild", "Relay", "Syndicate", "Enclave", "Station"] as const;

/** Infer whether a body is non-giant and capable of hosting settlements or ruins. */
function isSurfaceBody(body: CelestialBody): boolean {
  const subtype = body.astro.kind === "planet" ? body.astro.subtype : undefined;
  return body.colonizable && body.archetype !== "gas_giant" && subtype !== "Neptune-like";
}

/** Habitability rank used to pick the cradle and the core worlds: lower HI, more land, better archetype. */
export function habitabilityScore(body: CelestialBody): number {
  const hi = body.astro.HI;
  const hydro = body.astro.hydrographics ?? 0;
  let score = (6 - hi) * 100;
  if (body.kind === "planet") score += 20;
  if (body.archetype === "terran") score += 30;
  else if (body.archetype === "martian") score += 10;
  score += Math.min(Math.max(hydro, 0), 70) * 0.5;
  return score;
}

/** Pick the cradle: the most habitable surface world, keeping a habitable homeworld. */
export function selectCradle(bodies: CelestialBody[], homeworldId: string): CelestialBody | undefined {
  const surface = bodies.filter(isSurfaceBody);
  if (!surface.length) return bodies[0];
  const ranked = [...surface].sort((a, b) => habitabilityScore(b) - habitabilityScore(a));
  const best = ranked[0]!;
  const home = surface.find(body => body.id === homeworldId);
  return home && home.astro.HI <= 2 ? home : best;
}

/** Off-world role from habitability and regime; cores are resolved separately. */
function offWorldRole(body: CelestialBody, regime: ResolvedSystemRegime): BodySettlementRole {
  const hi = body.astro.HI;
  if (regime === "swordAndPlanet" && hi <= 3) return "native_romantic";
  if (hi <= 2) return "colony_multi";
  if (hi === 3) return "charter";
  if (hi === 4) return "outpost";
  return regime === "shattered" ? "ruins" : "outpost";
}

/** The detail a regime gets unless the caller overrides it. */
export function defaultRegionDetail(regime: ResolvedSystemRegime): RegionDetail {
  return regime === "nearFuture" || regime === "swordAndPlanet" ? "standard" : "sector";
}

/** (Re)build one body's RegionMap from its current culture and polity records. */
export function buildBodyRegionMap(
  society: BodySociety,
  body: CelestialBody,
  systemSeed: string,
  detail: RegionDetail,
  burgs = society.targetBurgs,
  cultureBases?: Record<string, string>,
  regime?: SystemCultureRegime,
  orogen?: OrogenRegionRaster,
  landBias = society.landBias,
  cultureDevelopments?: ReadonlyMap<string, number>,
  defaultDevelopment?: number
): void {
  const regionMap = generateRegionMap({
    bodyId: body.id,
    seed: systemSeed,
    detail,
    hi: body.astro.HI,
    archetype: body.archetype,
    landAreaKm2: society.landAreaKm2 ?? bodyLandAreaKm2(body),
    hydrographics: body.astro.hydrographics,
    orogen,
    landBias,
    role: society.role,
    population: society.population ?? 0,
    burgs,
    regime,
    ...(defaultDevelopment !== undefined ? { development: defaultDevelopment } : {}),
    cultures: society.cultures.map(share => ({
      id: share.cultureId,
      base: cultureBases?.[share.cultureId],
      expansionism: 0.6 + share.share * 1.4
    })),
    states: society.polities.map(polity => ({
      id: polity.id,
      cultureId: polity.cultureId,
      share: polity.share,
      kind: polity.kind,
      ...(cultureDevelopments?.get(polity.cultureId) !== undefined
        ? { development: cultureDevelopments.get(polity.cultureId) }
        : {}),
      offworldOrigin: polity.originBodyId !== body.id
    }))
  });
  society.detail = detail;
  if (landBias !== undefined) society.landBias = landBias;
  society.targetBurgs = burgs;
  society.requestedBurgs = burgs;
  society.producedBurgs = regionMap.burgs.length;
  society.requestedStates = society.targetStates;
  society.producedStates = regionMap.states.filter(id =>
    regionMap.regions.some(region => region.stateId === id)
  ).length;
  society.regionMap = regionMap;
}

/** Estimate every polity's stats from the regions it controls and the world baseline. */
function seedPolityProfiles(
  society: BodySociety,
  baseline: StatProfile | undefined,
  developmentByCulture: ReadonlyMap<string, number>,
  policy: PolityPolicy | undefined,
  topDown: boolean
): void {
  const regions = society.regionMap?.regions ?? [];
  const polityIds = new Set(society.polities.map(polity => polity.id));
  const profiles = new Map<SystemPolityRecord, StatProfile>();

  for (const polity of society.polities) {
    const claimed = regions.filter(region => region.stateId === polity.id);
    const people = claimed.length
      ? claimed.reduce((sum, region) => sum + region.population, 0)
      : (society.population ?? 0) * polity.share;
    const product = claimed.length
      ? claimed.reduce((sum, region) => sum + (region.product ?? 0), 0)
      : topDown
        ? 0
        : people * (baseline?.productPerPerson ?? 0);
    const prosperityBase = claimed.length
      ? (weightedAverage(
          claimed,
          region => region.prosperity ?? 0,
          region => region.population
        ) ?? 0)
      : (baseline?.prosperity ?? 0);
    const development =
      topDown && baseline?.development !== undefined
        ? baseline.development
        : (developmentByCulture.get(polity.cultureId) ?? baseline?.development ?? 50);
    const taxBurden = topDown && policy ? taxBurdenFromPolicy(policy, people, product) : 0;
    const regionCorruption = claimed.length
      ? weightedAverage(
          claimed,
          region => (region.corruption ?? 0) * 100,
          region => region.population
        )
      : null;
    const corruption = topDown && policy ? policy.corruption : Math.round((regionCorruption ?? 0) * 10) / 10;
    const prosperity = clamp(prosperityBase, 0, 1);
    const stability = topDown ? (baseline?.stability ?? null) : wildlandStability(prosperity, corruption);
    profiles.set(polity, {
      people: Math.round(people),
      development,
      stability,
      prosperity,
      product: Math.round(product),
      productPerPerson: people > 0 ? product / people : 0,
      taxBurden,
      corruption,
      treasury: 0,
      living: baseline?.living ?? { urban: null, rural: null },
      authority: topDown ? "sector" : "estimate",
      measured: false
    });
  }

  // Frontier regions have no polity of their own: their output belongs to the system capital.
  const frontier = regions.filter(region => !region.stateId || !polityIds.has(region.stateId));
  if (frontier.length && profiles.size) {
    const capitalId = capitalRegionState(society);
    const target =
      (capitalId ? [...profiles.keys()].find(polity => polity.id === capitalId) : undefined) ??
      [...profiles.entries()].sort(([, a], [, b]) => b.people - a.people)[0]?.[0];
    const profile = target ? profiles.get(target) : undefined;
    if (profile) {
      const frontierPeople = frontier.reduce((sum, region) => sum + region.population, 0);
      const frontierProduct = frontier.reduce((sum, region) => sum + (region.product ?? 0), 0);
      const frontierProsperity =
        weightedAverage(
          frontier,
          region => region.prosperity ?? 0,
          region => region.population
        ) ?? 0;
      const frontierCorruption =
        weightedAverage(
          frontier,
          region => (region.corruption ?? 0) * 100,
          region => region.population
        ) ?? 0;
      const totalPeople = profile.people + frontierPeople;
      const totalProduct = profile.product + frontierProduct;
      profile.prosperity =
        totalPeople > 0
          ? ((profile.prosperity ?? 0) * profile.people + frontierProsperity * frontierPeople) / totalPeople
          : profile.prosperity;
      if (!topDown && totalPeople > 0) {
        profile.corruption =
          Math.round(((profile.corruption * profile.people + frontierCorruption * frontierPeople) / totalPeople) * 10) /
          10;
        profile.stability = wildlandStability(profile.prosperity ?? 0, profile.corruption);
      }
      profile.people = Math.round(totalPeople);
      profile.product = Math.round(totalProduct);
      profile.productPerPerson = totalPeople > 0 ? totalProduct / totalPeople : 0;
    }
  }

  if (topDown && policy) {
    const entries = [...profiles.values()];
    const totalPeople = entries.reduce((sum, profile) => sum + profile.people, 0);
    let assigned = 0;
    entries.forEach((profile, index) => {
      const treasury =
        index === entries.length - 1
          ? policy.treasury - assigned
          : Math.round((policy.treasury * profile.people) / Math.max(totalPeople, 1));
      profile.treasury = treasury;
      assigned += treasury;
    });
  }

  for (const [polity, profile] of profiles) polity.profile = profile;
}

function capitalRegionState(society: BodySociety): string | undefined {
  const map = society.regionMap;
  if (!map) return undefined;
  const capitalBurg = map.burgs.find(burg => burg.kind === "capital");
  const region = capitalBurg ? map.regions.find(entry => entry.id === capitalBurg.regionId) : undefined;
  return region?.stateId;
}

function weightedAverage<T>(
  items: readonly T[],
  value: (item: T) => number,
  weight: (item: T) => number
): number | null {
  let total = 0;
  let weights = 0;
  for (const item of items) {
    const amount = weight(item);
    if (amount <= 0) continue;
    total += value(item) * amount;
    weights += amount;
  }
  return weights > 0 ? total / weights : null;
}

function taxBurdenFromPolicy(policy: PolityPolicy, people: number, product: number): number {
  const sales = Math.max(0, policy.salesTax ?? 0);
  const poll = Math.max(0, policy.pollTax ?? 0) * Math.max(0, people);
  const fee = Math.max(0, policy.marketFee ?? 0);
  const feeShare = fee > 1 ? fee / 100 : fee;
  const taxes = product * sales + poll + product * feeShare;
  return product > 0 ? clamp(taxes / product, 0, 1) : 0;
}

function wildlandStability(prosperity: number, corruption: number): number {
  return clamp(0.35 + prosperity * 0.5 - corruption / 200, 0, 1);
}

/** Split the body's product budget across its regions by production value, then people. */
function applyRegionProducts(
  society: BodySociety,
  budget: number | undefined,
  goodValues: ReadonlyMap<string, number>
): void {
  const regions = society.regionMap?.regions;
  if (!regions?.length || budget === undefined) return;
  const target = Math.max(0, Math.round(budget));
  const weights = regions.map(region =>
    region.terrain === "sea" ? 0 : productionValue(region, goodValues) || region.population || 1
  );
  const shares = splitAmount(target, weights);
  for (const [index, region] of regions.entries()) region.product = shares[index] ?? 0;
}

/** What a region's snapshot goods are worth: units times the good's value. */
function productionValue(region: WorldRegion, goodValues: ReadonlyMap<string, number>): number {
  let value = 0;
  for (const [key, units] of Object.entries(region.production ?? {})) value += units * (goodValues.get(key) ?? 1);
  return value;
}

/** Build a body profile from its polities: top-down product/people, region-led prosperity. */
function bodyProfileFromPolities(
  society: BodySociety,
  baseline: StatProfile | undefined,
  developmentByCulture: ReadonlyMap<string, number>,
  topDown: boolean,
  productBudget?: number
): StatProfile {
  const regions = society.regionMap?.regions ?? [];
  const polities = society.polities
    .map(polity => polity.profile)
    .filter((profile): profile is StatProfile => Boolean(profile));
  const regionPeople = regions.reduce((sum, region) => sum + region.population, 0);
  const regionProduct = regions.reduce((sum, region) => sum + (region.product ?? 0), 0);
  const people = topDown
    ? (society.population ??
      (polities.length ? polities.reduce((sum, profile) => sum + profile.people, 0) : regionPeople))
    : polities.length
      ? polities.reduce((sum, profile) => sum + profile.people, 0)
      : regionPeople || society.population || 0;
  const product =
    productBudget ?? (polities.length ? polities.reduce((sum, profile) => sum + profile.product, 0) : regionProduct);
  const totalShare = society.cultures.reduce((sum, share) => sum + share.share, 0);
  const cultureDevelopment =
    totalShare > 0
      ? society.cultures.reduce(
          (sum, share) =>
            sum + (developmentByCulture.get(share.cultureId) ?? baseline?.development ?? 50) * share.share,
          0
        ) / totalShare
      : (baseline?.development ?? 50);
  const development = polities.length
    ? (weightedAverage(
        polities,
        profile => profile.development,
        profile => profile.people
      ) ?? cultureDevelopment)
    : cultureDevelopment;
  const stability = polities.length
    ? weightedNullable(
        polities,
        profile => profile.stability,
        profile => profile.people
      )
    : (baseline?.stability ?? null);
  const prosperity = polities.length
    ? weightedNullable(
        polities,
        profile => profile.prosperity,
        profile => profile.people
      )
    : (weightedNullable(
        regions,
        region => region.prosperity ?? 0,
        region => region.population
      ) ?? 0);
  const taxBurden = polities.length
    ? (weightedAverage(
        polities,
        profile => profile.taxBurden,
        profile => profile.product
      ) ?? 0)
    : 0;
  const corruption = polities.length
    ? (weightedAverage(
        polities,
        profile => profile.corruption,
        profile => profile.people
      ) ?? 0)
    : topDown
      ? 0
      : Math.round(
          (weightedAverage(
            regions,
            region => (region.corruption ?? 0) * 100,
            region => region.population
          ) ?? 0) * 10
        ) / 10;
  const treasury = polities.length
    ? polities.reduce((sum, profile) => sum + (profile.treasury ?? 0), 0)
    : (baseline?.treasury ?? 0);
  return {
    people: Math.round(people),
    development,
    stability,
    prosperity,
    product: Math.round(product),
    productPerPerson: people > 0 ? product / people : 0,
    taxBurden,
    corruption,
    treasury,
    living: baseline?.living ?? { urban: null, rural: null },
    authority: topDown ? "sector" : "estimate",
    measured: false
  };
}

function weightedNullable<T>(
  items: readonly T[],
  value: (item: T) => number | null | undefined,
  weight: (item: T) => number
): number | null {
  let total = 0;
  let weights = 0;
  for (const item of items) {
    const amount = value(item);
    if (amount === null || amount === undefined) continue;
    const itemWeight = weight(item);
    if (itemWeight <= 0) continue;
    total += amount * itemWeight;
    weights += itemWeight;
  }
  return weights > 0 ? total / weights : null;
}

/**
 * Auto worlds inherit the sector policy: the body budget is split over regions by production,
 * while prosperity flows the other way from regions to polity to world. Wildlands keep their own
 * region economy and aggregate upward.
 */
function seedTopDownStats(
  society: BodySociety,
  profile: StatProfile | undefined,
  policy: PolityPolicy | undefined,
  topDown: boolean,
  developmentByCulture: ReadonlyMap<string, number>,
  productBudget?: number,
  goodValues: ReadonlyMap<string, number> = new Map()
): void {
  if (topDown) {
    if (policy) society.policy = structuredClone(policy);
    applyRegionProducts(society, productBudget ?? profile?.product, goodValues);
  }
  seedPolityProfiles(society, profile, developmentByCulture, policy, topDown);
  society.profile = bodyProfileFromPolities(
    society,
    profile,
    developmentByCulture,
    topDown,
    topDown ? (productBudget ?? profile?.product) : undefined
  );
}

/** Extract a clean stem from a body name (e.g. "Mars" -> "Mars", "Altair III b" -> "Altair"). */
function bodyNameStem(name: string): string {
  const stripped = name
    .replace(/\s+(I|II|III|IV|V|VI|VII|VIII|IX|X)(\s+[a-j])?$/i, "")
    .replace(/^(GL|HD|KL|TYC|ROSS|WOLF)-\d+\s*/i, "")
    .trim();
  const token = (stripped || name).split(/\s+/)[0] || "Outworld";
  return token.replace(/[^A-Za-z-]/g, "") || "Outworld";
}

function parentRootWord(name: string): string {
  return (
    name
      .replace(/\s*\([^)]*\)/g, "")
      .trim()
      .split(/[\s-]+/)[0] || "Origin"
  );
}

function uniqueCultureName(candidate: string, taken: Set<string>, stem: string): string {
  if (!taken.has(candidate)) {
    taken.add(candidate);
    return candidate;
  }
  const fallback = `${stem} ${candidate}`;
  if (!taken.has(fallback)) {
    taken.add(fallback);
    return fallback;
  }
  let idx = 2;
  while (taken.has(`${candidate} ${idx}`)) idx += 1;
  const numbered = `${candidate} ${idx}`;
  taken.add(numbered);
  return numbered;
}

const round4 = (value: number): number => Math.round(value * 1e4) / 1e4;

/** One entry of a world's culture ring, in draw order. */
interface CultureSlot {
  culture: SystemCultureRecord;
  status: BodyCultureShare["status"];
}

/** One weighted draw from `weights`; all-zero weights fall back to a uniform roll. */
function drawWeightedIndex(weights: number[], rng: Rng): number {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (total <= 0) return rng.int(0, weights.length - 1);
  let roll = rng.next() * total;
  for (const [idx, weight] of weights.entries()) {
    roll -= Math.max(0, weight);
    if (roll < 0) return idx;
  }
  return weights.length - 1;
}

/** Weighted draws without replacement: the core world's percents decide who holds a colony. */
function drawWeightedWithout<T>(items: T[], weights: number[], count: number, rng: Rng): T[] {
  const pool = items.map((item, idx) => ({ item, weight: Math.max(0, weights[idx] ?? 0) }));
  const picked: T[] = [];
  for (let n = 0; n < count && pool.length; n++) {
    const idx = drawWeightedIndex(
      pool.map(entry => entry.weight),
      rng
    );
    picked.push(pool.splice(idx, 1)[0]!.item);
  }
  return picked;
}

/** A core world's claimed total and its natives' shares: a dominant power, then shrinking weights. */
function nativeShares(count: number, rng: Rng): number[] {
  const claimedTotal = rng.range(0.6, 0.9);
  const dominant = count <= 1 ? claimedTotal : minmax(rng.range(0.3, 0.5), 0.25, claimedTotal - 0.05);
  const weights = Array.from({ length: count - 1 }, (_, idx) => rng.range(0.5, 1) / (idx + 1));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  return [dominant, ...weights.map(weight => (weight / weightSum) * (claimedTotal - dominant))].map(round4);
}

/**
 * A world's culture shares: each polity's culture takes its polity's claim, and the unclaimed
 * remainder is absorbed by the local cultures in proportion to their claims.
 */
function culturePartition(
  slots: CultureSlot[],
  polities: SystemPolityRecord[],
  locals: SystemCultureRecord[]
): BodyCultureShare[] {
  const claimed = new Map<string, number>();
  for (const polity of polities) claimed.set(polity.cultureId, (claimed.get(polity.cultureId) ?? 0) + polity.share);
  const remainder = 1 - [...claimed.values()].reduce((sum, share) => sum + share, 0);
  const localIds = new Set(locals.map(cult => cult.id));
  const localBase = locals.map(cult => claimed.get(cult.id) ?? 0);
  const localSum = localBase.reduce((sum, share) => sum + share, 0);
  return slots.map(({ culture, status }) => {
    const base = claimed.get(culture.id) ?? 0;
    const bonus =
      remainder <= 0 || !localIds.has(culture.id)
        ? 0
        : localSum > 0
          ? (base / localSum) * remainder
          : remainder / locals.length;
    return { cultureId: culture.id, share: round4(base + bonus), status };
  });
}

/** The origin facts a regime decision reads; a full context is a valid source. */
type SystemRegimeOrigin = Partial<SystemOriginContext> & Pick<SystemOriginContext, "isCapital" | "port">;

/** Derive the active culture regime for a star system from user choice or sector context. */
export function resolveSystemRegime(
  requested: SystemCultureRegime = "auto",
  opts: {
    sectorSetting?: string;
    originContext?: SystemRegimeOrigin;
    isSolPreset?: boolean;
  } = {}
): ResolvedSystemRegime {
  if (requested !== "auto") return requested;
  if (opts.isSolPreset) return "nearFuture";
  if (opts.originContext) {
    if (opts.sectorSetting === "grimdark" && !opts.originContext.isCapital) {
      return opts.originContext.port ? "swordAndPlanet" : "shattered";
    }
    return "sectorColony";
  }
  return "nearFuture";
}

/** Map a resolved regime to the SettingPack id governing its development band, eras, and vocabulary. */
export function resolveSettingForRegime(regime: ResolvedSystemRegime, sectorSetting?: string): string {
  if (regime === "nearFuture") return "nearFuture";
  if (regime === "swordAndPlanet") return "swordAndPlanet";
  const pack = getSettingPack(sectorSetting);
  return pack.sciFi ? pack.id : "astralTrek";
}

/** Default FMG culture set for a system regime: nearFuture -> All-world, swordAndPlanet -> RPG Fantasy, sector -> sector default. */
export function defaultSystemCultureSetForRegime(
  regime: SystemCultureRegime = "auto",
  opts: {
    sectorSetting?: string;
    originContext?: SystemRegimeOrigin;
    isSolPreset?: boolean;
    fallback?: string;
  } = {}
): string {
  const resolved = resolveSystemRegime(regime, opts);
  if (resolved === "nearFuture") return "world";
  if (resolved === "swordAndPlanet") return "rpgFantasy";
  return getSettingPack(opts.sectorSetting).cultureSet ?? opts.fallback ?? "astralTrek";
}

/**
 * Push rocky inner/mid-zone planets and major moons toward habitable planetary-romance conditions
 * when `enabled` is true. Keeps gas giants untouched and leaves dry Mars-like worlds in `"martian"`.
 */
export function applyHabitabilityBoost(bodies: CelestialBody[], seed: string, enabled: boolean): CelestialBody[] {
  if (!enabled) return bodies;
  const rng = createRng(`${seed}/hab-boost`);
  let habitableCount = bodies.filter(b => isSurfaceBody(b) && b.astro.HI <= 2).length;

  return bodies.map(body => {
    if (!isSurfaceBody(body)) return body;
    const astro = structuredClone(body.astro);
    const currentArchetype = body.archetype === "gas_giant" ? "terran" : body.archetype;
    const insolation = astro.insolation ?? 1;
    const isTooFrozen = (astro.temp === "frozen" || insolation < 0.04) && habitableCount >= 2;
    const shouldUplift =
      astro.HI >= 2 && !isTooFrozen && (body.kind === "planet" || insolation >= 0.08 || rng.chance(0.45));

    if (!shouldUplift) return body;

    if (currentArchetype === "martian" || (currentArchetype === "lunar" && body.kind === "planet")) {
      // Barsoomian dry canal world: breathable thin air, habitable temperature, modest water so archetype stays martian.
      astro.atmosphere = rng.chance(0.75) ? "Breathable" : "Filterable";
      astro.hydrographics = Math.max(astro.hydrographics, rng.int(10, 22));
      astro.temp = rng.choice(["cool", "temperate", "warm"]);
      astro.tempC = String(rng.int(4, 24));
      astro.HI = 2;
    } else if (currentArchetype === "volcanic") {
      // Swampy/steaming inner planetary romance (Venus-analog): breathable, humid, warm terran jungle world.
      astro.atmosphere = rng.chance(0.7) ? "Breathable" : "Filterable";
      astro.hydrographics = rng.int(34, 62);
      astro.temp = rng.choice(["warm", "hot"]);
      astro.tempC = String(rng.int(26, 42));
      astro.HI = 1;
    } else {
      // Cold moons or outer rocky worlds thaw into habitable frontiers.
      astro.atmosphere = rng.chance(0.65) ? "Breathable" : "Filterable";
      astro.hydrographics = Math.max(astro.hydrographics, rng.int(16, 48));
      astro.temp = "cool";
      astro.tempC = String(rng.int(-4, 15));
      astro.HI = Math.min(astro.HI, astro.hydrographics >= 25 ? 1 : 2);
    }

    const nextArchetype = resolveArchetype(astro);
    if (astro.HI <= 2) habitableCount += 1;
    return {
      ...body,
      archetype: nextArchetype,
      astro
    };
  });
}

function archetypeCultureType(
  archetype: PlanetaryArchetype,
  isMoon: boolean,
  regime: ResolvedSystemRegime,
  fallback: CultureType
): CultureType {
  if (regime === "swordAndPlanet") {
    if (archetype === "martian") return "River"; // canal dynasts
    if (archetype === "icy_moon") return "Hunting";
    if (archetype === "lunar") return isMoon ? "Naval" : "Highland"; // sky-corsairs / plateau clans
    if (archetype === "volcanic") return "Highland";
    return fallback;
  }
  if (isMoon || archetype === "lunar") return "Naval"; // Orbital
  if (archetype === "martian") return "Highland";
  if (archetype === "icy_moon" || archetype === "titan") return "Hunting";
  if (archetype === "volcanic") return "Highland";
  return fallback;
}

function adjustValuesForEnvironment(
  baseValues: string[],
  archetype: PlanetaryArchetype,
  regime: ResolvedSystemRegime,
  rng: Rng
): string[] {
  const result = [...baseValues];
  const nudge =
    archetype === "martian"
      ? regime === "swordAndPlanet"
        ? "honor"
        : "self-reliance"
      : archetype === "lunar"
        ? "commerce"
        : archetype === "icy_moon" || archetype === "titan"
          ? "tenacity"
          : archetype === "volcanic"
            ? "industry"
            : null;
  if (nudge && result.length < 2 && !result.includes(nudge) && rng.chance(0.65)) {
    result.push(nudge);
  }
  return result;
}

/** Map the Core Worlds choice to one or several cores, honoring the regime's own pull. */
export function resolveCoreWorlds(
  requested: CoreWorldsOption = "auto",
  regime: ResolvedSystemRegime,
  opts: { habitableCount: number; hasOriginContext: boolean; isSolPreset?: boolean }
): "one" | "several" {
  if (requested !== "auto") return requested;
  if (regime === "sectorColony" || opts.isSolPreset) return "one";
  return opts.habitableCount >= 2 && !opts.hasOriginContext ? "several" : "one";
}

function buildRootCultures(
  regime: ResolvedSystemRegime,
  settingId: string,
  cultureSet: string | undefined,
  cores: string[],
  originContext: SystemOriginContext | undefined,
  sectorSetting: string | undefined,
  isSolPreset: boolean | undefined,
  takenNames: Set<string>,
  rng: Rng
): SystemCultureRecord[] {
  const band = getSettingDevelopment(settingId);
  const clampDev = (raw: number, allowBelowFloor = false) => {
    if (!band) return clampDevelopment(raw, 1, 100);
    return allowBelowFloor ? clampDevelopment(raw, 1, band.max) : clampDevelopment(raw, band.min, band.max);
  };
  const baseDev = band?.baseline ?? (regime === "swordAndPlanet" ? 24 : 56);
  const spread = band?.spread ?? 10;
  const regressed = regime === "shattered";

  if (!cultureSet && (regime === "sectorColony" || regime === "shattered") && originContext?.culture) {
    const primary = originContext.culture;
    const roots: SystemCultureRecord[] = [];
    const dev = clampDev(regressed ? Math.min(26, baseDev - 24) : baseDev + Math.round(spread * 0.25), regressed);
    const primaryName = uniqueCultureName(primary.name, takenNames, "Origin");
    roots.push({
      id: "sys-cult-0",
      name: primaryName,
      base: primary.base,
      color: primary.color || "#3b82f6",
      ancestry: primary.ancestry,
      type: (primary.type as CultureType) || "Generic",
      alignment: primary.alignment ?? rollAlignment(rng),
      values: primary.values?.length ? [...primary.values] : rollValues(rng, primary.alignment ?? "neutral"),
      development: dev,
      belowFloor: Boolean(band && dev < band.min),
      shield: primary.shield || "round",
      homeBodyId: cores[0]!
    });

    for (const [idx, minority] of (originContext.minorityCultures ?? []).slice(0, 3).entries()) {
      const mDev = clampDev(regressed ? dev - rng.int(2, 8) : baseDev + rng.int(-4, 4), regressed);
      const name = uniqueCultureName(minority.name, takenNames, "Origin");
      roots.push({
        id: `sys-cult-${roots.length}`,
        name,
        base: minority.base,
        color: minority.color || getSectorColor(roots[0]!.color, idx + 1),
        ancestry: minority.ancestry,
        type: (minority.type as CultureType) || "Generic",
        alignment: minority.alignment ?? rollAlignment(rng, roots[0]!.alignment),
        values: minority.values?.length ? [...minority.values] : rollValues(rng, minority.alignment ?? "neutral"),
        development: mDev,
        belowFloor: Boolean(band && mDev < band.min),
        shield: minority.shield || "round",
        homeBodyId: cores[0]!
      });
    }
    return roots;
  }

  // Spread the budget across the cores: one each first, then round-robin capped when cores are shared.
  const budget = regime === "nearFuture" ? rng.int(4, 6) : rng.int(3, 5);
  const cap = cores.length === 1 ? budget : 3;
  const perCore = new Map(cores.map(core => [core, 0]));
  const slots: string[] = [];
  for (const core of cores) {
    slots.push(core);
    perCore.set(core, 1);
  }
  let spare = budget - slots.length;
  while (spare > 0) {
    let placed = false;
    for (const core of cores) {
      if (spare <= 0) break;
      if ((perCore.get(core) ?? 0) >= cap) continue;
      slots.push(core);
      perCore.set(core, (perCore.get(core) ?? 0) + 1);
      spare--;
      placed = true;
    }
    if (!placed) break;
  }

  // Draw root cultures from the active Culture Set; Regime governs development levels and distribution.
  const activeSet =
    cultureSet ??
    defaultSystemCultureSetForRegime(regime, {
      sectorSetting,
      originContext,
      isSolPreset
    });
  const setEntries = Cultures.getDefault(budget, activeSet);
  const fallbackPool = [...(regime === "swordAndPlanet" ? SWORD_AND_PLANET_ROOTS : NEAR_FUTURE_ROOTS)];
  const pool: RootTemplate[] = setEntries.length
    ? setEntries.map((entry, idx) => {
        const alignment = rollAlignment(rng);
        return {
          name: entry.name || Names.getBase(entry.base || "english"),
          base: entry.base || "english",
          color: getSectorColor("#3b82f6", idx),
          type: "Generic",
          alignment,
          shield: entry.shield || "round",
          ...(entry.ancestry ? { ancestry: entry.ancestry } : {})
        };
      })
    : fallbackPool;

  const picked: SystemCultureRecord[] = [];
  for (const homeBodyId of slots) {
    if (!pool.length) break;
    const idx = rng.int(0, pool.length - 1);
    const tpl = pool.splice(idx, 1)[0]!;
    const name = uniqueCultureName(tpl.name, takenNames, "Cradle");
    const devOffset = rng.int(-Math.round(spread * 0.4), Math.round(spread * 0.5));
    const targetDev = regressed ? Math.min(26, baseDev - 24) + devOffset : baseDev + devOffset;
    const dev = clampDev(targetDev, regime === "swordAndPlanet" || regime === "shattered");
    picked.push({
      id: `sys-cult-${picked.length}`,
      name,
      base: tpl.base,
      color: tpl.color,
      ancestry: tpl.ancestry,
      type: tpl.type,
      alignment: tpl.alignment,
      values: rollValues(rng, tpl.alignment),
      development: dev,
      belowFloor: Boolean(band && dev < band.min),
      shield: tpl.shield,
      homeBodyId
    });
  }
  return picked;
}

function synthesizeOffworldCulture(opts: {
  id: string;
  parent: SystemCultureRecord;
  coParent?: SystemCultureRecord;
  body: CelestialBody;
  archetype: PlanetaryArchetype;
  regime: ResolvedSystemRegime;
  settingId: string;
  branchIndex: number;
  takenNames: Set<string>;
  rng: Rng;
}): SystemCultureRecord {
  const { id, parent, coParent, body, archetype, regime, settingId, branchIndex, takenNames, rng } = opts;
  const stem = bodyNameStem(body.name);
  const parentStem = parentRootWord(parent.name);
  const coStem = coParent ? parentRootWord(coParent.name) : null;

  let rawName: string;
  if (regime === "swordAndPlanet") {
    const prefix = rng.choice(ROMANTIC_PREFIXES[archetype]);
    const suffix = rng.choice(COLONY_SYNTHESIS_SUFFIXES[archetype]);
    rawName = rng.chance(0.55) ? `${stem} ${suffix}` : `${prefix} ${parentStem}`;
  } else if (coStem && rng.chance(0.5)) {
    const suffix = rng.choice(COLONY_SYNTHESIS_SUFFIXES[archetype]);
    rawName = `${parentStem}-${coStem} ${suffix}`;
  } else {
    const suffix = rng.choice(COLONY_SYNTHESIS_SUFFIXES[archetype]);
    rawName = `${stem} ${suffix}`;
  }

  const name = uniqueCultureName(rawName, takenNames, stem);
  const alignment = rollAlignment(rng, parent.alignment);
  const values = adjustValuesForEnvironment(rollValues(rng, alignment), archetype, regime, rng);
  const type = archetypeCultureType(archetype, body.kind === "moon", regime, parent.type);

  const band = getSettingDevelopment(settingId);
  const baseDev = band?.baseline ?? parent.development;
  const hiDelta = body.astro.HI <= 2 ? 0 : body.astro.HI === 3 ? -6 : -12;
  const regimeDelta = regime === "shattered" ? -18 : regime === "swordAndPlanet" ? rng.int(-4, 6) : rng.int(-3, 5);
  const rawDev = parent.development * 0.55 + baseDev * 0.45 + hiDelta + regimeDelta;
  const belowAllowed = regime === "swordAndPlanet" || regime === "shattered";
  const dev = band ? clampDevelopment(rawDev, belowAllowed ? 8 : band.min, band.max) : clampDevelopment(rawDev, 1, 100);

  return {
    id,
    name,
    base: coParent && rng.chance(0.4) ? coParent.base : parent.base,
    color: getSectorColor(parent.color, branchIndex),
    ancestry: parent.ancestry,
    type,
    alignment,
    values,
    development: dev,
    belowFloor: Boolean(band && dev < band.min),
    shield: parent.shield,
    parentCultureId: parent.id,
    ...(coParent ? { coParentCultureId: coParent.id } : {}),
    homeBodyId: body.id,
    dialectNote: coParent
      ? `Synthesized from ${parent.name} & ${coParent.name} on ${body.name}`
      : `Diverged from ${parent.name} on ${body.name}`
  };
}

function buildPolityName(
  body: CelestialBody,
  culture: SystemCultureRecord,
  kind: SystemPolityRecord["kind"],
  rng: Rng
): string {
  const stem = bodyNameStem(body.name);
  const root = parentRootWord(culture.name);
  switch (kind) {
    case "nation":
      return `${root} ${rng.choice(NATION_SUFFIXES)}`;
    case "house":
      return rng.chance(0.5) ? `${stem} ${rng.choice(HOUSE_SUFFIXES)}` : `${root} ${rng.choice(HOUSE_SUFFIXES)}`;
    case "charter":
      return `${root} ${stem} ${rng.choice(CHARTER_SUFFIXES)}`;
    case "freehold":
      return `${stem} ${rng.choice(OUTPOST_SUFFIXES)}`;
    case "syndicate":
      return `${stem} ${root} ${rng.choice(OUTPOST_SUFFIXES)}`;
    case "possession":
      return `${stem} ${rng.choice(NATION_SUFFIXES)}`;
  }
}

/** Generate a deterministic system-wide culture & polity profile spanning all bodies in the system. */
export function generateSystemSociety(input: SystemSocietyInput): SystemSociety {
  const regime = resolveSystemRegime(input.regime ?? "auto", {
    sectorSetting: input.sectorSetting,
    originContext: input.originContext,
    isSolPreset: input.isSolPreset
  });
  const settingId = resolveSettingForRegime(regime, input.sectorSetting);
  const regionDetail = input.regionDetail ?? defaultRegionDetail(regime);
  const sectorProfile = input.sectorProfile ?? input.originContext?.profile;
  const sectorPolicy = input.sectorPolicy ?? input.originContext?.policy;
  const topDown = statOwnership(regime).stability === "sector";
  const habitabilityBoost = input.habitabilityBoost ?? regime === "swordAndPlanet";
  const localCultures = input.localCultures ?? false;
  const effectiveBodies = applyHabitabilityBoost(input.bodies, input.systemSeed, habitabilityBoost);

  const rng = createRng(
    `${input.societySeed || input.systemSeed}/society/${regime}/${input.cultureSet ?? "auto"}/${habitabilityBoost ? "boost" : "raw"}/${localCultures ? "local" : "roots"}`
  );
  const cradle = selectCradle(effectiveBodies, input.homeworldId);
  const cradleBodyId = cradle?.id ?? input.homeworldId;

  const takenNames = new Set<string>();
  const habitable = effectiveBodies.filter(body => isSurfaceBody(body) && body.astro.HI <= 2);
  const multiCore =
    resolveCoreWorlds(input.coreWorlds, regime, {
      habitableCount: habitable.length,
      hasOriginContext: Boolean(input.originContext),
      isSolPreset: input.isSolPreset
    }) === "several";
  const rankedHabitable = [...habitable].sort((a, b) => habitabilityScore(b) - habitabilityScore(a));
  const coreCandidates = [...new Set([cradleBodyId, ...rankedHabitable.map(body => body.id)])];
  const cores = coreCandidates.slice(0, multiCore ? Math.min(coreCandidates.length, rng.int(2, 3)) : 1);

  const cultures = buildRootCultures(
    regime,
    settingId,
    input.cultureSet,
    cores,
    input.originContext,
    input.sectorSetting,
    input.isSolPreset,
    takenNames,
    rng
  );
  const rootCultures = [...cultures];
  const bodies: Record<string, BodySociety> = {};
  let branchIndex = 1;

  // Several cores must each seat a native power: origin-context roots all live on the cradle, so
  // synthesize a native branch on every further core until it has one.
  if (cores.length > 1) {
    for (const core of cores.slice(1)) {
      if (rootCultures.some(cult => cult.homeBodyId === core)) continue;
      const coreBody = effectiveBodies.find(entry => entry.id === core)!;
      const native = synthesizeOffworldCulture({
        id: `sys-cult-${cultures.length}`,
        parent: rng.choice(rootCultures),
        body: coreBody,
        archetype: coreBody.archetype === "gas_giant" ? "terran" : coreBody.archetype,
        regime,
        settingId,
        branchIndex: branchIndex++,
        takenNames,
        rng
      });
      cultures.push(native);
      rootCultures.push(native);
    }
  }

  // Native shares per core, then each core's polities — a foreign power may contest a slice.
  const nativeRolls = new Map<string, number[]>();
  for (const core of cores) {
    const count = rootCultures.filter(cult => cult.homeBodyId === core).length;
    nativeRolls.set(core, count > 0 ? nativeShares(count, rng) : []);
  }
  const cultureBases = Object.fromEntries(rootCultures.map(cult => [cult.id, cult.base]));
  const developmentByCulture = new Map(rootCultures.map(cult => [cult.id, cult.development]));
  const rollWeights = new Map<string, number>();
  for (const core of cores) {
    const roll = nativeRolls.get(core)!;
    rootCultures
      .filter(cult => cult.homeBodyId === core)
      .forEach((cult, idx) => {
        rollWeights.set(cult.id, roll[idx] ?? 0);
      });
  }
  const coreWeights = new Map<string, number>();
  const corePolities = new Map<string, SystemPolityRecord[]>();
  for (const [coreIdx, core] of cores.entries()) {
    const coreBody = effectiveBodies.find(entry => entry.id === core);
    if (!coreBody) {
      corePolities.set(core, []);
      continue;
    }
    const natives = rootCultures.filter(cult => cult.homeBodyId === core);
    const roll = nativeRolls.get(core)!;
    const supplied = input.polityShares?.[core];
    const kind: SystemPolityKind = regime === "swordAndPlanet" ? "house" : "nation";
    const polities: SystemPolityRecord[] = natives.map((cult, idx) => ({
      id: `pol-${core}-${idx}`,
      name:
        regime === "sectorColony" && coreIdx === 0 && idx === 0 && input.originContext?.state?.name
          ? `${input.originContext.state.name} Authority`
          : buildPolityName(coreBody, cult, kind, rng),
      kind,
      cultureId: cult.id,
      originBodyId: core,
      share: round4(supplied?.[cult.id] ?? roll[idx] ?? 0),
      color: cult.color
    }));
    // An imperial bloc has one or two nations; every other native holding is a charter.
    if (regime === "sectorColony" && polities.length > 2) {
      for (const polity of polities.slice(2)) polity.kind = "charter";
    }
    // If a further core received no native root (e.g., sectorColony with !localCultures), seed a frontier charter from rootCultures.
    if (natives.length === 0 && rootCultures.length > 0) {
      const patron = rootCultures[coreIdx % rootCultures.length]!;
      polities.push({
        id: `pol-${core}-charter`,
        name: buildPolityName(coreBody, patron, "charter", rng),
        kind: "charter",
        cultureId: patron.id,
        originBodyId: patron.homeBodyId,
        share: round4(supplied?.[patron.id] ?? rng.range(0.45, 0.7)),
        color: patron.color
      });
    } else if (cores.length > 1 && natives.length > 0 && rng.chance(0.25)) {
      const foreigners = rootCultures.filter(cult => cult.homeBodyId !== core);
      const invader =
        foreigners[
          drawWeightedIndex(
            foreigners.map(cult => rollWeights.get(cult.id) ?? 0),
            rng
          )
        ]!;
      const slice = rng.range(0.1, 0.25);
      const claimed = polities.reduce((sum, entry) => sum + entry.share, 0) || 1;
      const keep = Math.max(0, 1 - slice / claimed);
      for (const entry of polities) entry.share = round4(entry.share * keep);
      polities.push({
        id: `pol-${core}-inv`,
        name: buildPolityName(coreBody, invader, "charter", rng),
        kind: "charter",
        cultureId: invader.id,
        originBodyId: invader.homeBodyId,
        share: round4(slice),
        color: invader.color
      });
    }
    corePolities.set(core, polities);
  }
  // Holding draws follow each power's final share of its own world, supplied shares included.
  for (const polities of corePolities.values()) {
    for (const polity of polities) coreWeights.set(polity.cultureId, polity.share);
  }
  const rootWeights = rootCultures.map(cult => coreWeights.get(cult.id) ?? 0);

  // The sector system's people are the budget; procedural worlds split it by carrying capacity.
  // Authored megastructures and belts carry their own absolute population instead.
  const development = getSettingDevelopment(settingId)?.baseline ?? 50;
  const bodyRoles = new Map<string, BodySettlementRole>();
  const bodyCapacities = new Map<string, number>();
  const surfaceBodies = effectiveBodies.filter(isSurfaceBody);

  // Auto systems settle every habitable planet/moon plus a seeded 2-4 of the hostile
  // planets/moons; other bodies are left uninhabited.
  const inhabited = new Set(
    surfaceBodies.filter(body => body.astro.HI <= 2 || cores.includes(body.id)).map(body => body.id)
  );
  if ((input.coreWorlds ?? "auto") === "auto") {
    const candidates = surfaceBodies.filter(
      body => !inhabited.has(body.id) && (body.astro.HI === 3 || body.astro.HI === 4)
    );
    const rng = createRng(
      `${input.societySeed || input.systemSeed}/society/population/${regime}/${input.cultureSet ?? "auto"}`
    );
    const count = Math.min(candidates.length, rng.int(2, 4));
    for (let i = 0; i < count; i += 1) {
      const index = rng.int(0, candidates.length - 1);
      inhabited.add(candidates[index]!.id);
      candidates.splice(index, 1);
    }
  } else {
    for (const body of surfaceBodies) inhabited.add(body.id);
  }

  for (const body of effectiveBodies) {
    const surface = isSurfaceBody(body);
    const role: BodySettlementRole = !surface
      ? "outpost"
      : cores.includes(body.id)
        ? regime === "swordAndPlanet"
          ? "native_romantic"
          : "cradle"
        : offWorldRole(body, regime);
    bodyRoles.set(body.id, role);
    bodyCapacities.set(body.id, surface && inhabited.has(body.id) ? bodyCapacity(body, role, development) : 0);
  }
  const settledBodies = surfaceBodies.filter(body => inhabited.has(body.id));
  const populationItems = [
    ...settledBodies.map(body => ({
      kind: "body" as const,
      id: body.id,
      weight: bodyCapacities.get(body.id) ?? 0
    })),
    ...(input.belts ?? []).map(belt => ({
      kind: "belt" as const,
      id: belt.id,
      weight: estimateBeltPopulation(belt, development)
    })),
    ...(input.structures ?? []).map(structure => ({
      kind: "structure" as const,
      id: structure.id,
      weight: estimateStructurePopulation(structure, development)
    }))
  ];
  const weightTotal = populationItems.reduce((sum, item) => sum + item.weight, 0);
  const systemPopulation =
    input.systemPeople ??
    (input.systemPoints !== undefined
      ? Math.round(
          systemPeopleFor(input.systemPoints, settingId, regime) *
            (input.habitable === false ? VOID_POPULATION_SHARE : 1)
        )
      : undefined) ??
    Math.round(weightTotal);
  const shares = normalizedShares(populationItems.map(item => item.weight));
  const allocations = allocateShares(systemPopulation, shares);
  const populationShare = new Map(
    populationItems.map((item, index) => [`${item.kind}:${item.id}`, shares[index] ?? 0])
  );
  const populationCount = new Map(
    populationItems.map((item, index) => [`${item.kind}:${item.id}`, allocations[index] ?? 0])
  );
  const populationFor = (bodyId: string): number => populationCount.get(`body:${bodyId}`) ?? 0;
  const bodyShareFor = (bodyId: string): number => populationShare.get(`body:${bodyId}`) ?? 0;
  const productFor = (bodyId: string): number | undefined => {
    const total = input.originContext?.product;
    if (!topDown || total === undefined || systemPopulation <= 0) return undefined;
    return total * ((bodies[bodyId]?.population ?? 0) / systemPopulation);
  };

  for (const body of effectiveBodies) {
    if (!isSurfaceBody(body)) {
      bodies[body.id] = {
        bodyId: body.id,
        role: "outpost",
        effectiveArchetype: body.archetype,
        effectiveHI: body.astro.HI,
        cultures: [],
        polities: [],
        targetStates: 0,
        targetBurgs: 0,
        population: 0,
        populationShare: 0,
        landAreaKm2: 0,
        detail: regionDetail,
        requestedBurgs: 0,
        producedBurgs: 0,
        requestedStates: 0,
        producedStates: 0,
        summary: "Gas/Ice Giant — no solid surface"
      };
      continue;
    }

    const archetype = body.archetype === "gas_giant" ? "terran" : body.archetype;
    const hi = body.astro.HI;
    const coreIndex = cores.indexOf(body.id);
    const landAreaKm2 = bodyLandAreaKm2(body);
    const population = populationFor(body.id);

    // worlds outside the auto settlement pool stay empty: no outposts, charters, cultures or states
    if (population <= 0 && coreIndex < 0) {
      bodies[body.id] = {
        bodyId: body.id,
        role: offWorldRole(body, regime) === "ruins" ? "ruins" : "outpost",
        effectiveArchetype: archetype,
        effectiveHI: hi,
        cultures: [],
        polities: [],
        targetStates: 0,
        targetBurgs: 0,
        population: 0,
        populationShare: 0,
        landAreaKm2,
        detail: regionDetail,
        requestedBurgs: 0,
        producedBurgs: 0,
        requestedStates: 0,
        producedStates: 0,
        summary: "Uninhabited — no settlements"
      };
      // a terrain map still exists for the regions editor; it carries no people, claims or markets
      buildBodyRegionMap(
        bodies[body.id]!,
        body,
        input.systemSeed,
        regionDetail,
        0,
        cultureBases,
        regime,
        undefined,
        undefined,
        developmentByCulture,
        development
      );
      const deserted = bodies[body.id]!.regionMap;
      if (deserted) {
        deserted.economy = deserted.economy ? { ...deserted.economy, markets: [], trade: [] } : deserted.economy;
        for (const region of deserted.regions) {
          delete region.economyRole;
          delete region.marketId;
        }
      }
      bodies[body.id] = splitBodyRegions(bodies[body.id]!);
      continue;
    }

    if (coreIndex >= 0) {
      const polities = corePolities.get(body.id)!;
      const natives = rootCultures.filter(cult => cult.homeBodyId === body.id);
      const slots: CultureSlot[] = natives.map((cult, idx) => ({
        culture: cult,
        status: coreIndex === 0 && idx === 0 ? "cradle" : "dominant"
      }));
      for (const foreign of polities) {
        if (foreign.originBodyId === body.id) continue;
        const cult = rootCultures.find(entry => entry.id === foreign.cultureId);
        if (cult) slots.push({ culture: cult, status: "charter" });
      }
      const role: BodySettlementRole = regime === "swordAndPlanet" ? "native_romantic" : "cradle";
      const targetStates =
        regime === "sectorColony" ? Math.min(3, Math.max(1, polities.length)) : Math.max(3, polities.length);
      const targetBurgs = targetBurgsForBody(body, role);
      bodies[body.id] = {
        bodyId: body.id,
        role,
        effectiveArchetype: archetype,
        effectiveHI: hi,
        cultures: culturePartition(slots, polities, natives),
        polities,
        targetStates,
        targetBurgs,
        population,
        populationShare: bodyShareFor(body.id),
        landAreaKm2,
        summary: `${polities.length} ${regime === "swordAndPlanet" ? "sovereign houses" : "major powers"} · ${natives.length} native cultures`
      };
      buildBodyRegionMap(
        bodies[body.id]!,
        body,
        input.systemSeed,
        regionDetail,
        bodies[body.id]!.targetBurgs,
        cultureBases,
        regime,
        undefined,
        undefined,
        developmentByCulture,
        development
      );
      bodies[body.id] = splitBodyRegions(bodies[body.id]!);
      continue;
    }

    // Off-world body: role is pre-resolved; optionally synthesize diverged local culture(s)
    const weights = rootWeights;
    const role = bodyRoles.get(body.id)!;
    let sponsors: SystemCultureRecord[] = [];
    if (role === "colony_multi") {
      sponsors = drawWeightedWithout(rootCultures, weights, rng.int(1, Math.min(3, rootCultures.length)), rng);
    }
    const parent =
      role === "colony_multi" && sponsors.length === 1 && rng.chance(0.75)
        ? sponsors[0]!
        : rootCultures[drawWeightedIndex(weights, rng)]!;
    const rivals = rootCultures.filter(cult => cult.id !== parent.id);
    const coParent =
      rivals.length > 0
        ? rivals[
            drawWeightedIndex(
              rivals.map(cult => coreWeights.get(cult.id) ?? 0),
              rng
            )
          ]
        : undefined;
    const synthMain = localCultures
      ? synthesizeOffworldCulture({
          id: `sys-cult-${cultures.length}`,
          parent,
          coParent,
          body,
          archetype,
          regime,
          settingId,
          branchIndex: branchIndex++,
          takenNames,
          rng
        })
      : null;
    if (synthMain) cultures.push(synthMain);

    let targetStates = 1;
    let targetBurgs = 10;
    const polities: SystemPolityRecord[] = [];
    const slots: CultureSlot[] = [];
    const locals: SystemCultureRecord[] = [];

    const supplied = input.polityShares?.[body.id];
    const polity = (cult: SystemCultureRecord, kind: SystemPolityKind, share: number): SystemPolityRecord => ({
      id: `pol-${body.id}-${polities.length}`,
      name: buildPolityName(body, cult, kind, rng),
      kind,
      cultureId: cult.id,
      originBodyId:
        kind === "charter" || kind === "possession"
          ? coreWeights.has(cult.id)
            ? cult.homeBodyId
            : cradleBodyId
          : body.id,
      share: round4(supplied?.[cult.id] ?? share),
      color: cult.color
    });

    if (role === "native_romantic") {
      if (synthMain) {
        const rivalCulture = synthesizeOffworldCulture({
          id: `sys-cult-${cultures.length}`,
          parent: coParent ?? parent,
          body,
          archetype,
          regime,
          settingId,
          branchIndex: branchIndex++,
          takenNames,
          rng
        });
        cultures.push(rivalCulture);
        const claimed = rng.range(0.55, 0.85);
        const rivalShare = claimed * rng.range(0.35, 0.45);
        polities.push(polity(synthMain, "house", claimed - rivalShare), polity(rivalCulture, "house", rivalShare));
        slots.push({ culture: synthMain, status: "native" }, { culture: rivalCulture, status: "native" });
        locals.push(synthMain, rivalCulture);
      } else {
        const claimed = rng.range(0.55, 0.85);
        if (coParent) {
          const rivalShare = claimed * rng.range(0.35, 0.45);
          polities.push(polity(parent, "house", claimed - rivalShare), polity(coParent, "house", rivalShare));
          slots.push({ culture: parent, status: "dominant" }, { culture: coParent, status: "dominant" });
        } else {
          polities.push(polity(parent, "house", claimed));
          slots.push({ culture: parent, status: "dominant" });
        }
      }
      targetStates = hi <= 2 ? rng.int(3, 6) : rng.int(2, 4);
      targetBurgs = targetBurgsForBody(body, role);
    } else if (role === "colony_multi") {
      const claimed = rng.range(0.5, 0.8);
      if (sponsors.length === 1) {
        polities.push(polity(sponsors[0]!, "possession", claimed));
        slots.push({ culture: sponsors[0]!, status: "charter" });
      } else if (synthMain) {
        const local = claimed * rng.range(0.35, 0.6);
        const sponsorSum = sponsors.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
        const sponsorTotal = claimed - local;
        sponsors.forEach(cult => {
          polities.push(polity(cult, "charter", ((coreWeights.get(cult.id) ?? 0) / sponsorSum) * sponsorTotal));
          slots.push({ culture: cult, status: "charter" });
        });
        polities.push(polity(synthMain, "freehold", local));
        locals.push(synthMain);
      } else {
        const sponsorSum = sponsors.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
        sponsors.forEach(cult => {
          polities.push(polity(cult, "charter", ((coreWeights.get(cult.id) ?? 0) / sponsorSum) * claimed));
          slots.push({ culture: cult, status: "charter" });
        });
      }
      if (synthMain) {
        slots.unshift({ culture: synthMain, status: "synthesized" });
        if (!locals.includes(synthMain)) locals.push(synthMain);
      }
      targetStates = polities.length;
      targetBurgs = targetBurgsForBody(body, role);
    } else if (role === "charter") {
      const claimed = rng.range(0.2, 0.45);
      const frontier = drawWeightedWithout(rootCultures, weights, rng.int(1, Math.min(2, rootCultures.length)), rng);
      const frontierSum = frontier.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
      frontier.forEach(cult => {
        polities.push(polity(cult, "charter", ((coreWeights.get(cult.id) ?? 0) / frontierSum) * claimed));
        slots.push({ culture: cult, status: "charter" });
      });
      if (synthMain) {
        slots.unshift({ culture: synthMain, status: "synthesized" });
        locals.push(synthMain);
      }
      targetStates = regime === "nearFuture" ? Math.max(2, polities.length) : polities.length;
      targetBurgs = targetBurgsForBody(body, role);
    } else if (hi === 4) {
      const outpostCult = synthMain ?? parent;
      const outpostKind = regime === "shattered" ? "syndicate" : "charter";
      polities.push({
        ...polity(outpostCult, outpostKind, rng.range(0.05, 0.2)),
        originBodyId: outpostCult.homeBodyId
      });
      slots.push({ culture: outpostCult, status: synthMain ? "synthesized" : "charter" });
      if (synthMain) locals.push(synthMain);
      targetStates = 1;
      targetBurgs = targetBurgsForBody(body, role);
    } else {
      // uninhabitable outpost or shattered ruins
      if (synthMain) {
        slots.push({ culture: synthMain, status: "synthesized" });
        locals.push(synthMain);
      }
      targetStates = role === "ruins" ? 0 : 1;
      targetBurgs = role === "ruins" ? 0 : targetBurgsForBody(body, role);
    }

    const politySummary =
      polities.length > 0
        ? polities
            .map(p => p.name)
            .slice(0, 2)
            .join(" / ")
        : "Unclaimed frontier";
    const leadCulture = synthMain?.name ?? slots[0]?.culture.name ?? "Barren";
    const summary = `${role.replace("_", " ")} · ${leadCulture} · ${politySummary}`;

    bodies[body.id] = {
      bodyId: body.id,
      role,
      effectiveArchetype: archetype,
      effectiveHI: hi,
      cultures: culturePartition(slots, polities, locals),
      polities,
      targetStates,
      targetBurgs,
      population,
      populationShare: bodyShareFor(body.id),
      landAreaKm2,
      summary
    };
    buildBodyRegionMap(
      bodies[body.id]!,
      body,
      input.systemSeed,
      regionDetail,
      bodies[body.id]!.targetBurgs,
      cultureBases,
      regime,
      undefined,
      undefined,
      developmentByCulture,
      development
    );
    bodies[body.id] = splitBodyRegions(bodies[body.id]!);
  }

  if (topDown) {
    distributeSystemEconomy({
      bodies,
      cradleBodyId,
      snapshot: input.originContext?.economy,
      ...(sectorProfile?.prosperity !== undefined && sectorProfile.prosperity !== null
        ? { prosperity: sectorProfile.prosperity }
        : {})
    });
  }
  const goodValues = new Map((input.originContext?.economy?.goods ?? []).map(good => [good.key, good.value]));
  for (const [bodyId, society] of Object.entries(bodies)) {
    seedTopDownStats(
      society,
      topDown ? sectorProfile : undefined,
      topDown ? sectorPolicy : undefined,
      topDown,
      developmentByCulture,
      productFor(bodyId),
      goodValues
    );
  }

  // Asteroid belts: auto systems always seat a mining syndicate; other systems stay mostly wild.
  const belts: Record<string, BeltSociety> = {};
  const autoBelts = (input.coreWorlds ?? "auto") === "auto";
  for (const belt of input.belts ?? []) {
    const claimedTotal = rng.range(0.05, 0.35);
    const count = autoBelts ? rng.int(1, 2) : rng.int(0, 2);
    const sponsors =
      count > 0 ? drawWeightedWithout(rootCultures, rootWeights, Math.min(count, rootCultures.length), rng) : [];
    const sponsorSum = sponsors.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
    belts[belt.id] = {
      beltId: belt.id,
      population: populationCount.get(`belt:${belt.id}`) ?? 0,
      populationShare: populationShare.get(`belt:${belt.id}`) ?? 0,
      polities: sponsors.map((cult, idx) => ({
        id: `pol-${belt.id}-${idx}`,
        name: `${belt.name} ${rng.choice(OUTPOST_SUFFIXES)}`,
        kind: "syndicate",
        cultureId: cult.id,
        originBodyId: cult.homeBodyId,
        share: round4(((coreWeights.get(cult.id) ?? 0) / sponsorSum) * claimedTotal),
        color: cult.color
      }))
    };
  }

  // Artificial structures: manual-first claims, but their population and area are absolute.
  const structures: Record<string, StructureSociety> = {};
  for (const structure of input.structures ?? []) {
    const role: BodySettlementRole =
      structure.kind === "orbital" || structure.kind === "ringworld" ? "charter" : "outpost";
    const settledFraction = defaultSettledFraction(structure.kind);
    structures[structure.id] = {
      structureId: structure.id,
      role,
      cultures: [],
      polities: [],
      population: populationCount.get(`structure:${structure.id}`) ?? 0,
      populationShare: populationShare.get(`structure:${structure.id}`) ?? 0,
      areaKm2: structureLandAreaKm2(structure, settledFraction),
      ...(settledFraction > 0 ? { settledFraction } : {}),
      summary: `${role.replace("_", " ")} · Unclaimed`
    };
  }

  const society: SystemSociety = {
    seed: input.systemSeed,
    requestedRegime: input.regime ?? "auto",
    regime,
    settingId,
    ...(input.cultureSet !== undefined ? { cultureSet: input.cultureSet } : {}),
    habitabilityBoost,
    localCultures,
    cradleBodyId,
    systemPopulation,
    ...(sectorProfile ? { profile: structuredClone(sectorProfile) } : {}),
    ...(sectorPolicy ? { policy: structuredClone(sectorPolicy) } : {}),
    cores,
    belts,
    structures,
    cultures,
    bodies,
    effectiveBodies
  };
  if (!topDown) {
    reconcileSystemOffworldEconomy(society, {
      belts: input.belts,
      structures: input.structures
    });
  }
  return society;
}
