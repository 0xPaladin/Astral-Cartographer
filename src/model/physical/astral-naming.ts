// The Astral mapping: FMG's world read as a star map. Polities, sectors and star systems.
// The content (the name bases and their groups) lives in src/data/name-bases.ts; this module
// only reads it and applies it. See docs/wiki/Astral-Cartographer.md
import { getSettingPack } from "@/data/settings";
import { type SystemHookRead, systemHookFor, systemHooksMap } from "@/model/astral/system-hooks";
import { worldTagsFor } from "@/model/story/world-tags";
import { type SpaceportTier, spaceportTierFor } from "./astral-spaceports";
import { createRng } from "./astral-system/rng";
import { SPECTRAL_TABLE } from "./astral-system/stars";
import { generateSystem } from "./astral-system/system";
import { pickWeighted } from "./astral-system/util";

export {
  ASTRAL_SETS,
  applyNaming,
  groupsOf,
  isAstralMap,
  pickFor,
  polityWordFor,
  SECTOR_WORDS,
  sectorWordFor
} from "./polity-naming";

export interface StarClass {
  /** the spectral class, as a letter */
  class: string;
  /** what the class is called in words */
  name: string;
}

/** What each spectral class is called in words */
const CLASS_NAMES: Record<string, string> = {
  O: "blue supergiant",
  B: "blue giant",
  A: "white star",
  F: "white-yellow star",
  G: "yellow dwarf",
  K: "orange dwarf",
  M: "red dwarf"
};

/** From this population up, the fantasy roll narrows to the habitable F/G/K band */
const CORE_POPULATION = 10_000;

/**
 * Whether a burg is a capital: state capital (burg.capital or state.capital)
 * or province capital (province.burg).
 */
export function isCapital(burg: { i: number; capital?: number; state?: number }): boolean {
  if (burg.capital) return true;
  if (typeof pack !== "undefined" && pack) {
    if (burg.state && pack.states?.[burg.state]?.capital === burg.i) return true;
    if (pack.states?.some(s => s?.i && !s.removed && s.capital === burg.i)) return true;
    if (pack.provinces?.some(p => p?.i && !p.removed && p.burg === burg.i && p.i > 0)) return true;
  }
  return false;
}

/**
 * Whether a burg is considered a core world or a capital (state or province).
 * Core worlds sit at or above the setting's population-point threshold; capitals are polities'
 * seats of government. The threshold is in points, so star classes do not move with the setting's
 * people scale.
 */
export function isCoreOrCapital(burg: { i: number; population?: number; capital?: number; state?: number }): boolean {
  const system = systemPopulationScale();
  const core = system ? (burg.population ?? 0) >= system.corePoints : peopleOf(burg) >= CORE_POPULATION;
  return core || isCapital(burg);
}

export interface SystemSocietyScaleMeta {
  settingId: string;
  regime: string;
  /** the user's requested regime key: auto, nearFuture, swordAndPlanet or shattered */
  requestedRegime?: string;
  cultureSet: string;
  cultureRegimeLabel: string;
  cultureSetLabel: string;
}

type SystemSocietyResolver = (burgId: number) => SystemSocietyScaleMeta | undefined;
let systemSocietyResolver: SystemSocietyResolver | undefined;

/** Register a shell resolver so population and overview readouts follow each system's Culture Regime and Culture Set. */
export function setSystemSocietyResolver(resolver: SystemSocietyResolver | undefined): void {
  systemSocietyResolver = resolver;
}

/** Resolve the effective setting/regime metadata for a burg if the shell has registered a resolver. */
export function resolveSystemSocietyMeta(burgId?: number): SystemSocietyScaleMeta | undefined {
  return burgId ? systemSocietyResolver?.(burgId) : undefined;
}

/** The active setting's system-population scale, or undefined for the fantasy units. */
export function systemPopulationScale(settingId?: string) {
  const setting = settingId ?? (typeof options === "undefined" ? undefined : options.generation?.setting);
  return getSettingPack(setting).systemPopulation;
}

/** System people from FMG population points, through the setting's scale. */
export function systemPeopleFor(points: number, settingId?: string, regime?: string): number {
  const system = systemPopulationScale(settingId);
  const factor = regime === "shattered" ? 0.25 : 1;
  if (system) return Math.round(system.peopleAtOne * factor * Math.max(0, points) ** system.exponent);
  const popUnits = typeof options === "undefined" ? undefined : options?.map?.units?.population;
  const scale = popUnits?.scale ?? 1000;
  const rate = popUnits?.urbanization?.rate ?? 1;
  return Math.round(Math.max(0, points) * scale * rate);
}

/** Rural people from FMG rural points: fantasy units only; a system scale has no rural count. */
export function ruralPeopleFor(points: number): number {
  if (systemPopulationScale()) return 0;
  const scale = (typeof options === "undefined" ? undefined : options?.map?.units?.population?.scale) ?? 1000;
  return Math.round(Math.max(0, points) * scale);
}

/** FMG population points from system people, the inverse of systemPeopleFor. */
export function systemPointsForPeople(people: number, settingId?: string, regime?: string): number {
  const system = systemPopulationScale(settingId);
  const count = Math.max(0, people);
  const factor = regime === "shattered" ? 0.25 : 1;
  if (system) return (count / (system.peopleAtOne * factor)) ** (1 / system.exponent);
  const popUnits = typeof options === "undefined" ? undefined : options?.map?.units?.population;
  const scale = popUnits?.scale ?? 1000;
  const rate = popUnits?.urbanization?.rate ?? 1;
  return count / scale / rate;
}

/** The burg fields a system's habitability reads: its identity, points and the stored override */
export type HabitableBurg = {
  i?: number;
  population?: number;
  capital?: number;
  state?: number;
  /** whether the system has a habitable world; absent until forced, else derived from the seeded roll */
  habitable?: boolean;
};

/** Share of its points a system with no habitable world keeps: stations, belts and outposts */
export const VOID_POPULATION_SHARE = 0.05;

const habitableCache = new WeakMap<object, { seed: string; forced: boolean; habitable: boolean }>();

/** Whether a system model built from these options has at least one habitable world */
export function modelHabitable(seed: string, starClass: string | undefined, forceHabitable: boolean): boolean {
  const system = generateSystem(seed, {
    primaryType: forceHabitable ? undefined : starClass,
    forceHabitable
  });
  return system.HI[0].length > 0 || system.HI[1].length > 0;
}

/**
 * Whether the system has at least one habitable world: the stored flag when set, else the seeded
 * roll of the same system model the System Editor opens (core worlds and capitals are forced).
 */
export function systemHabitable(burg: HabitableBurg): boolean {
  if (typeof burg.habitable === "boolean") return burg.habitable;
  const id = burg.i;
  if (!id) return true; // no system identity: a plain points object
  const known = { ...burg, i: id };
  const seed = `${options?.map?.seed ?? ""}/astral/system/${id}/astral/system`;
  const forced = isCoreOrCapital(known);
  const cached = habitableCache.get(burg);
  if (cached && cached.seed === seed && cached.forced === forced) return cached.habitable;
  const habitable = modelHabitable(seed, forced ? undefined : starClassFor(known).class, forced);
  habitableCache.set(burg, { seed, forced, habitable });
  return habitable;
}

/** Share of the setting's people a system holds: a void system keeps only a twentieth */
export function populationShare(burg: HabitableBurg, settingId?: string): number {
  if (!systemPopulationScale(settingId)) return 1; // fantasy units, no star systems
  return systemHabitable(burg) ? 1 : VOID_POPULATION_SHARE;
}

/** System people living in a state's burgs. */
export function stateSystemPeople(stateId: number): number {
  if (typeof pack === "undefined" || !pack?.burgs) return 0;
  return pack.burgs.reduce(
    (total, burg) => (burg?.i && !burg.removed && burg.state === stateId ? total + peopleOf(burg) : total),
    0
  );
}

/** System people living in the burgs on a province's cells. */
export function provinceSystemPeople(provinceId: number): number {
  if (typeof pack === "undefined" || !pack?.burgs) return 0;
  const provinces = pack.cells?.province;
  return pack.burgs.reduce(
    (total, burg) =>
      burg?.i && !burg.removed && provinces?.[burg.cell] === provinceId ? total + peopleOf(burg) : total,
    0
  );
}

/** System people living in a culture's burgs. */
export function cultureSystemPeople(cultureId: number): number {
  if (typeof pack === "undefined" || !pack?.burgs) return 0;
  return pack.burgs.reduce(
    (total, burg) => (burg?.i && !burg.removed && burg.culture === cultureId ? total + peopleOf(burg) : total),
    0
  );
}

/** System people living in a religion's burgs. */
export function religionSystemPeople(religionId: number): number {
  if (typeof pack === "undefined" || !pack?.burgs) return 0;
  const religions = pack.cells?.religion;
  return pack.burgs.reduce(
    (total, burg) =>
      burg?.i && !burg.removed && religions?.[burg.cell] === religionId ? total + peopleOf(burg) : total,
    0
  );
}

/**
 * The star's class, rolled from the standard astro spectral distribution.
 *
 * The roll is seeded by the map seed and the burg id, so a system keeps its star across opens,
 * edits and save/load. For core worlds and state/province capitals, the system generation uses
 * forceHabitable: true without forcing a star type, rolling an F, G, or K star from the system seed.
 * Fringe worlds roll from the standard spectral distribution (minus O group).
 */
const HABITABLE_TYPES = ["F", "G", "K"];
const HABITABLE_WEIGHTS = [25, 45, 30];
const FRINGE_STARS = SPECTRAL_TABLE.filter(star => star.type !== "O");
const FRINGE_TYPES = FRINGE_STARS.map(star => star.type);
const FRINGE_WEIGHTS = FRINGE_STARS.map(star => star.weight);

export function starClassFor(burg: { i: number; population?: number; capital?: number; state?: number }): StarClass {
  if (isCoreOrCapital(burg)) {
    const rng = createRng(`${options?.map?.seed ?? ""}/astral/system/${burg.i}/star`);
    const cls = pickWeighted(rng, HABITABLE_TYPES, HABITABLE_WEIGHTS);
    return { class: cls, name: CLASS_NAMES[cls] };
  }

  const rng = createRng(`${options?.map?.seed ?? ""}/astral/class/${burg.i}/fringe`);
  const cls = pickWeighted(rng, FRINGE_TYPES, FRINGE_WEIGHTS);
  return { class: cls, name: CLASS_NAMES[cls] };
}

/** How many people live in a system, in people */
export function peopleOf(burg: HabitableBurg, settingId?: string, regime?: string): number {
  const meta = settingId === undefined && regime === undefined ? resolveSystemSocietyMeta(burg.i) : undefined;
  const setting = settingId ?? meta?.settingId;
  const base = systemPeopleFor(burg.population ?? 0, setting, regime ?? meta?.regime);
  const share = populationShare(burg, setting);
  return share === 1 ? base : Math.round(base * share);
}

/** Population points that read as `people` for a system: the inverse of peopleOf, share included */
export function pointsForPeople(burg: HabitableBurg, people: number, settingId?: string, regime?: string): number {
  const meta = settingId === undefined && regime === undefined ? resolveSystemSocietyMeta(burg.i) : undefined;
  const setting = settingId ?? meta?.settingId;
  const share = populationShare(burg, setting);
  return systemPointsForPeople(share === 1 ? people : people / share, setting, regime ?? meta?.regime);
}

/** The installations, in FMG's words and in ours */
export const TRAITS: Record<string, string> = {
  port: "shipyard",
  citadel: "bastion",
  plaza: "civic core",
  shanty: "drift",
  temple: "shrine",
  walls: "shielding"
};

/** The installations a system has, in our words */
export function systemTraits(
  burg: {
    i?: number;
    removed?: boolean;
    population?: number;
    cell?: number;
    culture?: number;
    port?: number;
    citadel?: number;
    plaza?: number;
    shanty?: number;
    temple?: number;
    walls?: number;
  },
  spaceportTier: SpaceportTier | null | undefined = spaceportTierFor(burg)
): string[] {
  const traits: string[] = [];
  if (spaceportTier) traits.push(`${spaceportTier} spaceport`);
  if (burg.port) traits.push(TRAITS.port);
  if (burg.citadel) traits.push(TRAITS.citadel);
  if (burg.plaza) traits.push(TRAITS.plaza);
  if (burg.shanty) traits.push(TRAITS.shanty);
  if (burg.temple) traits.push(TRAITS.temple);
  if (burg.walls) traits.push(TRAITS.walls);
  return traits;
}

export interface StarSystem {
  id: number;
  name: string;
  /** the system's place in the sector */
  x: number;
  y: number;
  /** the star's spectral class */
  class: string;
  /** what the class is called in words */
  className: string;
  /** the system's population, in people */
  population: number;
  /** the installations that make the system what it is */
  traits: string[];
  /** why this system is on the chart */
  hook?: { id: string; name: string; icon: string };
  /** the two world tags that set the system apart */
  tags: string[];
  state: number;
  culture: number;
  capital: boolean;
  /** every inhabited system has a spaceport */
  port: boolean;
  spaceportTier?: SpaceportTier;
  cultureRegime: string;
  cultureSet: string;
}

/** One system, read from one burg */
export function toSystem(burg: (typeof pack.burgs)[number], resolvedHook?: SystemHookRead | null): StarSystem {
  const meta = resolveSystemSocietyMeta(burg.i);
  const population = peopleOf(burg, meta?.settingId, meta?.regime);
  const { class: starType, name: className } = starClassFor(burg);
  const fallbackSetting = typeof options === "undefined" ? undefined : options.generation?.setting;
  const hookRead = resolvedHook === undefined ? systemHookFor(burg.i) : resolvedHook;
  const spaceportTier = spaceportTierFor(burg);
  return {
    id: burg.i,
    name: burg.name ?? "",
    x: burg.x,
    y: burg.y,
    class: starType,
    className,
    population,
    traits: systemTraits(burg, spaceportTier),
    hook: hookRead ? { id: hookRead.id, name: hookRead.hook.name, icon: hookRead.hook.icon } : undefined,
    tags: worldTagsFor(burg.i)?.tags.map(tag => tag.name) ?? [],
    state: burg.state ?? 0,
    culture: burg.culture ?? 0,
    capital: !!burg.capital,
    port: Boolean(spaceportTier),
    ...(spaceportTier ? { spaceportTier } : {}),
    cultureRegime: meta?.requestedRegime ?? "auto",
    cultureSet: meta?.cultureSetLabel ?? getSettingPack(fallbackSetting).cultureSet ?? ""
  };
}

/** Every system on the map, in burg order */
export function systemsOf(): StarSystem[] {
  const hooks = systemHooksMap();
  return pack.burgs.filter(burg => burg?.i && !burg.removed).map(burg => toSystem(burg, hooks.get(burg.i) ?? null));
}

/** The map tooltip line for a system: its class, its reason, its traits, and the invitation */
export function systemTip(system: StarSystem): string {
  const traits = system.traits.join(", ");
  const installations = traits && traits.charAt(0).toUpperCase() + traits.slice(1);
  const parts = [`${system.class}-class ${system.className}`, system.hook?.name, installations].filter(Boolean);
  return `${parts.join(". ")}. Click to edit`;
}

declare global {
  var Astral: { systems: () => StarSystem[] };
}

window.Astral = { systems: systemsOf };
