import type { Alignment } from "@/data/culture-traits";
import { rollAlignment, rollValues } from "@/data/culture-traits";
import type { CultureType } from "@/data/culture-types";
import { clampDevelopment } from "@/data/development";
import { getSettingDevelopment, getSettingPack } from "@/data/settings";
import { resolveArchetype } from "@/model/physical/planetary-profile";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import { getSectorColor } from "@/utils/color-utils";
import { minmax } from "@/utils/number-utils";
import { createRng, type Rng } from "@/utils/rng";

export type SystemCultureRegime = "auto" | "nearFuture" | "swordAndPlanet" | "sectorColony" | "shattered";
export type ResolvedSystemRegime = Exclude<SystemCultureRegime, "auto">;
export type BodySettlementRole = "cradle" | "colony_multi" | "charter" | "native_romantic" | "outpost" | "ruins";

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
  summary: string;
}

export interface SystemSociety {
  seed: string;
  requestedRegime: SystemCultureRegime;
  regime: ResolvedSystemRegime;
  settingId: string;
  habitabilityBoost: boolean;
  cradleBodyId: string;
  /** the worlds that host major polities, in orbit order; the first is the cradle */
  cores: string[];
  cultures: SystemCultureRecord[];
  bodies: Record<string, BodySociety>;
  effectiveBodies: CelestialBody[];
}

export interface SystemSocietyInput {
  systemSeed: string;
  societySeed?: string;
  bodies: CelestialBody[];
  homeworldId: string;
  regime?: SystemCultureRegime;
  habitabilityBoost?: boolean;
  /** how many worlds host major polities; `several` arrives with multi-core ownership */
  coreWorlds?: "one" | "several" | "auto";
  /** claimed-land shares by body id and polity culture id; anything missing is generated */
  polityShares?: Record<string, Record<string, number>>;
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  isSolPreset?: boolean;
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

/** Derive the active culture regime for a star system from user choice or sector context. */
export function resolveSystemRegime(
  requested: SystemCultureRegime = "auto",
  opts: { sectorSetting?: string; originContext?: SystemOriginContext; isSolPreset?: boolean } = {}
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

function buildRootCultures(
  regime: ResolvedSystemRegime,
  settingId: string,
  cradleBodyId: string,
  originContext: SystemOriginContext | undefined,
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

  if ((regime === "sectorColony" || regime === "shattered") && originContext?.culture) {
    const primary = originContext.culture;
    const roots: SystemCultureRecord[] = [];
    const regressed = regime === "shattered";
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
      homeBodyId: cradleBodyId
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
        homeBodyId: cradleBodyId
      });
    }
    return roots;
  }

  const pool = [...(regime === "swordAndPlanet" ? SWORD_AND_PLANET_ROOTS : NEAR_FUTURE_ROOTS)];
  const count = regime === "nearFuture" ? rng.int(4, 6) : rng.int(3, 5);
  const picked: SystemCultureRecord[] = [];
  for (let i = 0; i < count && pool.length; i++) {
    const idx = rng.int(0, pool.length - 1);
    const tpl = pool.splice(idx, 1)[0]!;
    const name = uniqueCultureName(tpl.name, takenNames, "Cradle");
    const devOffset = rng.int(-Math.round(spread * 0.4), Math.round(spread * 0.5));
    const dev = clampDev(baseDev + devOffset, regime === "swordAndPlanet" || regime === "shattered");
    picked.push({
      id: `sys-cult-${i}`,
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
      homeBodyId: cradleBodyId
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
  const habitabilityBoost = input.habitabilityBoost ?? regime === "swordAndPlanet";
  const effectiveBodies = applyHabitabilityBoost(input.bodies, input.systemSeed, habitabilityBoost);

  const rng = createRng(
    `${input.societySeed || input.systemSeed}/society/${regime}/${habitabilityBoost ? "boost" : "raw"}`
  );
  const cradle =
    effectiveBodies.find(b => b.id === input.homeworldId && isSurfaceBody(b)) ??
    effectiveBodies.find(b => isSurfaceBody(b) && b.archetype === "terran") ??
    effectiveBodies.find(b => isSurfaceBody(b)) ??
    effectiveBodies[0];
  const cradleBodyId = cradle?.id ?? input.homeworldId;

  const takenNames = new Set<string>();
  const cultures = buildRootCultures(regime, settingId, cradleBodyId, input.originContext, takenNames, rng);
  const rootCultures = [...cultures];
  const bodies: Record<string, BodySociety> = {};

  // Phase 1 keeps a single core; `coreWorlds: "several"` spreads the natives in a later phase.
  const cores = [cradleBodyId];
  const cradleBody = effectiveBodies.find(entry => entry.id === cradleBodyId);
  const cradleRoll = cradleBody ? nativeShares(rootCultures.length, rng) : [];
  const cradleSupplied = input.polityShares?.[cradleBodyId];
  const cradleKind: SystemPolityKind = regime === "swordAndPlanet" ? "house" : "nation";
  const cradlePolities: SystemPolityRecord[] = cradleBody
    ? rootCultures.map((cult, idx) => ({
        id: `pol-${cradleBodyId}-${idx}`,
        name:
          regime === "sectorColony" && idx === 0 && input.originContext?.state?.name
            ? `${input.originContext.state.name} Authority`
            : buildPolityName(cradleBody, cult, cradleKind, rng),
        kind: cradleKind,
        cultureId: cult.id,
        originBodyId: cradleBodyId,
        share: round4(cradleSupplied?.[cult.id] ?? cradleRoll[idx] ?? 0),
        color: cult.color
      }))
    : [];
  const coreWeights = new Map(cradlePolities.map(polity => [polity.cultureId, polity.share]));

  let branchIndex = 1;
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
        summary: "Gas/Ice Giant — no solid surface"
      };
      continue;
    }

    const archetype = body.archetype === "gas_giant" ? "terran" : body.archetype;
    const hi = body.astro.HI;
    const isCradle = body.id === cradleBodyId;

    if (isCradle) {
      const slots: CultureSlot[] = rootCultures.map((cult, idx) => ({
        culture: cult,
        status: idx === 0 ? "cradle" : "dominant"
      }));
      const role: BodySettlementRole = regime === "swordAndPlanet" ? "native_romantic" : "cradle";
      const targetStates =
        regime === "sectorColony"
          ? Math.min(3, Math.max(1, cradlePolities.length))
          : Math.max(3, cradlePolities.length);
      const targetBurgs = regime === "swordAndPlanet" ? 28 : 36;
      bodies[body.id] = {
        bodyId: body.id,
        role,
        effectiveArchetype: archetype,
        effectiveHI: hi,
        cultures: culturePartition(slots, cradlePolities, rootCultures),
        polities: cradlePolities,
        targetStates,
        targetBurgs,
        summary: `${cradlePolities.length} ${regime === "swordAndPlanet" ? "sovereign houses" : "major powers"} · ${rootCultures.length} cultures`
      };
      continue;
    }

    // Off-world body: assign role by habitability & regime, synthesize diverged culture(s)
    const weights = rootCultures.map(cult => coreWeights.get(cult.id) ?? 0);
    const primaryParent = rootCultures[drawWeightedIndex(weights, rng)]!;
    const rivals = rootCultures.filter(cult => cult.id !== primaryParent.id);
    const secondaryParent =
      rivals.length > 0
        ? rivals[
            drawWeightedIndex(
              rivals.map(cult => coreWeights.get(cult.id) ?? 0),
              rng
            )
          ]
        : undefined;
    const synthMain = synthesizeOffworldCulture({
      id: `sys-cult-${cultures.length}`,
      parent: primaryParent,
      coParent: secondaryParent,
      body,
      archetype,
      regime,
      settingId,
      branchIndex: branchIndex++,
      takenNames,
      rng
    });
    cultures.push(synthMain);

    let role: BodySettlementRole;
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
      originBodyId: kind === "charter" || kind === "possession" ? cradleBodyId : body.id,
      share: round4(supplied?.[cult.id] ?? share),
      color: cult.color
    });

    if (regime === "swordAndPlanet" && hi <= 3) {
      role = "native_romantic";
      const rivalCulture = synthesizeOffworldCulture({
        id: `sys-cult-${cultures.length}`,
        parent: secondaryParent ?? primaryParent,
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
      targetStates = hi <= 2 ? rng.int(3, 6) : rng.int(2, 4);
      targetBurgs = hi <= 2 ? 22 : 12;
    } else if (hi <= 2) {
      role = "colony_multi";
      const claimed = rng.range(0.5, 0.8);
      const local = claimed * rng.range(0.35, 0.6);
      const sponsors = drawWeightedWithout(rootCultures, weights, rng.int(1, Math.min(3, rootCultures.length)), rng);
      const sponsorSum = sponsors.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
      const sponsorTotal = claimed - local;
      sponsors.forEach(cult => {
        polities.push(polity(cult, "charter", ((coreWeights.get(cult.id) ?? 0) / sponsorSum) * sponsorTotal));
        slots.push({ culture: cult, status: "charter" });
      });
      polities.push(polity(synthMain, "freehold", local));
      slots.unshift({ culture: synthMain, status: "synthesized" });
      locals.push(synthMain);
      targetStates = polities.length;
      targetBurgs = 24;
    } else if (hi === 3) {
      role = "charter";
      const claimed = rng.range(0.2, 0.45);
      const sponsors = drawWeightedWithout(rootCultures, weights, rng.int(1, Math.min(2, rootCultures.length)), rng);
      const sponsorSum = sponsors.reduce((sum, cult) => sum + (coreWeights.get(cult.id) ?? 0), 0) || 1;
      sponsors.forEach(cult => {
        polities.push(polity(cult, "charter", ((coreWeights.get(cult.id) ?? 0) / sponsorSum) * claimed));
        slots.push({ culture: cult, status: "charter" });
      });
      slots.unshift({ culture: synthMain, status: "synthesized" });
      locals.push(synthMain);
      targetStates = regime === "nearFuture" ? Math.max(2, polities.length) : polities.length;
      targetBurgs = 12;
    } else if (hi === 4) {
      role = "outpost";
      polities.push(polity(synthMain, regime === "shattered" ? "syndicate" : "charter", rng.range(0.05, 0.2)));
      slots.push({ culture: synthMain, status: "synthesized" });
      locals.push(synthMain);
      targetStates = 1;
      targetBurgs = 6;
    } else {
      role = regime === "shattered" ? "ruins" : "outpost";
      slots.push({ culture: synthMain, status: "synthesized" });
      locals.push(synthMain);
      targetStates = 0;
      targetBurgs = 0;
    }

    const politySummary =
      polities.length > 0
        ? polities
            .map(p => p.name)
            .slice(0, 2)
            .join(" / ")
        : "Unclaimed frontier";
    const summary = `${role.replace("_", " ")} · ${synthMain.name} · ${politySummary}`;

    bodies[body.id] = {
      bodyId: body.id,
      role,
      effectiveArchetype: archetype,
      effectiveHI: hi,
      cultures: culturePartition(slots, polities, locals),
      polities,
      targetStates,
      targetBurgs,
      summary
    };
  }

  return {
    seed: input.systemSeed,
    requestedRegime: input.regime ?? "auto",
    regime,
    settingId,
    habitabilityBoost,
    cradleBodyId,
    cores,
    cultures,
    bodies,
    effectiveBodies
  };
}
