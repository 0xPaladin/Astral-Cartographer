import type { UnitCategory, UnitType } from "@/data/roster-content";
import type { BattleUnit } from "@/model/political/battle/battle-unit";

const SPEEDS: Record<UnitCategory, number> = {
  melee: 4.3,
  ranged: 4,
  cavalry: 9,
  artillery: 2.5,
  monster: 6,
  spellcaster: 4
};

const KINDS: Record<UnitCategory, string> = {
  melee: "melee",
  ranged: "ranged",
  cavalry: "mounted",
  artillery: "machinery",
  monster: "mounted",
  spellcaster: "ranged"
};

export const kindOf = (category: UnitCategory): string => KINDS[category] ?? "melee";

/** Missile strength as metres of range: archers start at 100 m, heavy artillery reach the 300 m cap. */
export const rangeOf = (unit: UnitType): number =>
  unit.missile > 0 ? Math.min(300, Math.max(60, 60 + unit.missile * 40)) : 0;

export function toBattleUnit(type: UnitType): BattleUnit {
  return {
    name: type.id,
    type: kindOf(type.category),
    crew: 1,
    attack: type.attack,
    defense: type.defense,
    speed: SPEEDS[type.category] ?? 4.3,
    range: rangeOf(type),
    morale: 1,
    category: type.category
  };
}

/** The tactical unit table for the types an army actually fields; unknown ids keep the Lanchester error. */
export function toBattleUnits(types: Record<string, UnitType>, ids: Iterable<string>): BattleUnit[] {
  const seen = new Set<string>();
  const units: BattleUnit[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const type = types[id];
    if (!type) throw new Error(`battle: unknown unit type '${id}' — content validation gap`);
    units.push(toBattleUnit(type));
  }
  return units;
}
