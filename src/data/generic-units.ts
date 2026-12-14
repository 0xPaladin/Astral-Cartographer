// Generic branch units: the replacement for faction roster selection in generation. A branch's
// `MilitaryUnit` name is the unit id; its ground/space class supplies the battle stats.

import type { MilitaryUnit } from "@/types/military";
import { GROUND_CLASSES } from "./ground-classes";
import { type GroundClass, MEN_PER_BLOCK, type UnitCategory, type UnitType } from "./roster-content";

const CLASSIC_CATEGORY: Record<string, UnitCategory> = {
  levies: "melee",
  melee: "melee",
  ranged: "ranged",
  mounted: "cavalry",
  machinery: "artillery",
  spellcaster: "spellcaster",
  monster: "monster",
  armored: "monster",
  armor: "melee",
  aviation: "cavalry",
  logistics: "melee",
  specialOperations: "melee",
  survey: "ranged",
  naval: "melee"
};

const SPACE_BLOCK = 10; // ships in a generic space block

const isRanged = (type: string): boolean => type === "ranged" || type === "artillery" || type === "machinery";

const fallbackStats = (unit: MilitaryUnit) => {
  const power = Math.max(1, unit.power);
  return {
    attack: Math.max(1, Math.round(power)),
    defense: Math.max(1, Math.round(power * 0.8)),
    charge: unit.type === "mounted" || unit.type === "cavalry" ? Math.max(1, Math.round(power * 0.5)) : 0,
    missile: isRanged(unit.type) ? Math.max(1, Math.round(power * 0.6)) : 0
  };
};

/** The branch's class at a map's development: the last variant at or below it, else the base class. */
export function groundClassFor(unit: MilitaryUnit, development = 100): GroundClass | undefined {
  let chosen = unit.groundClass;
  for (const variant of [...(unit.groundVariants ?? [])].sort((a, b) => a.development - b.development))
    if (variant.development <= development) chosen = variant.class;
  return chosen;
}

export function genericUnitType(unit: MilitaryUnit, development = 100): UnitType {
  const groundClass = groundClassFor(unit, development);
  const ground = groundClass ? GROUND_CLASSES[groundClass] : undefined;
  const fallback = fallbackStats(unit);
  const space = Boolean(unit.spaceClass);
  const quantity = space ? SPACE_BLOCK : 100; // a generic ground block is a nominal company slice, not a vehicle count
  const category = ground?.category ?? CLASSIC_CATEGORY[unit.type] ?? "melee";
  const attack = ground?.attack ?? fallback.attack;
  const defense = ground?.defense ?? fallback.defense;
  return {
    id: unit.name,
    name: unit.name,
    category,
    quantity,
    men: quantity,
    blocks: quantity / MEN_PER_BLOCK,
    attack,
    defense,
    charge: ground?.charge ?? fallback.charge,
    missile: ground?.missile ?? fallback.missile,
    cost: Math.max(1, Math.round(unit.power)),
    upkeep: Math.max(0.01, unit.power / 100),
    domain: space ? "space" : "ground",
    ...(groundClass ? { ground: { class: groundClass, role: unit.groundRole ?? ground?.role } } : {}),
    ...(unit.spaceClass ? { space: { class: unit.spaceClass } } : {})
  };
}

/** A configured branch the generator can raise; partial option entries are not branches. */
export function isMilitaryBranch(unit: Partial<MilitaryUnit> | undefined): unit is MilitaryUnit {
  return Boolean(
    unit &&
      typeof unit.name === "string" &&
      typeof unit.type === "string" &&
      typeof unit.rural === "number" &&
      typeof unit.urban === "number" &&
      typeof unit.crew === "number" &&
      typeof unit.power === "number"
  );
}

const cache = new WeakMap<readonly MilitaryUnit[], Map<number, Record<string, UnitType>>>();

export function genericUnitTypes(units: readonly MilitaryUnit[], development = 100): Record<string, UnitType> {
  let byDevelopment = cache.get(units);
  if (!byDevelopment) {
    byDevelopment = new Map();
    cache.set(units, byDevelopment);
  }
  const cached = byDevelopment.get(development);
  if (cached) return cached;
  const types: Record<string, UnitType> = {};
  for (const unit of units) {
    if (isMilitaryBranch(unit)) types[unit.name] = genericUnitType(unit, development);
  }
  byDevelopment.set(development, types);
  return types;
}
