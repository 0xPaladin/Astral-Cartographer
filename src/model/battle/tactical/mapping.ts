import type { BattleEra, SpaceDoctrine } from "@/data/battle-options";
import { groundStatsOf } from "@/data/ground-classes";
import type { SpaceRole, UnitCategory, UnitType } from "@/data/roster-content";
import { rangeOf, type SpaceStats, spaceStatsOf } from "@/data/space-classes";
import type { BattleUnit } from "@/model/political/battle/battle-unit";

export { rangeOf, type SpaceStats, spaceStatsOf };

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

const ROLE_KINDS: Record<SpaceRole, string> = {
  fighter: "mounted",
  corvette: "mounted",
  capital: "machinery",
  carrier: "machinery",
  support: "ranged",
  assault: "melee"
};

export const kindOf = (category: UnitCategory): string => KINDS[category] ?? "melee";

export interface UnitMappingOptions {
  space?: boolean;
  doctrine?: SpaceDoctrine;
  era?: BattleEra;
}

export function toBattleUnit(type: UnitType, options: UnitMappingOptions = {}): BattleUnit {
  if (!options.space) {
    if (options.era && options.era !== "medieval") {
      const stats = groundStatsOf(type);
      return {
        name: type.id,
        type: stats.kind,
        crew: 1,
        attack: stats.attack,
        defense: stats.defense,
        speed: stats.mobility,
        range: stats.range,
        morale: 1,
        category: stats.category,
        groundClass: stats.class,
        groundRole: stats.role,
        armor: stats.armor,
        penetration: stats.penetration,
        suppression: stats.suppression,
        indirectRange: stats.indirectRange,
        rateOfFire: stats.rateOfFire,
        antiAir: stats.antiAir,
        recon: stats.recon,
        electronicWarfare: stats.ew,
        stealth: stats.stealth,
        ammo: stats.ammo
      };
    }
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

  const stats = spaceStatsOf(type);
  const assaultScreen = options.doctrine === "missile" && stats.role === "assault";
  return {
    name: type.id,
    type: assaultScreen ? "ranged" : ROLE_KINDS[stats.role],
    crew: 1,
    attack: stats.attack,
    defense: stats.defense,
    speed: stats.speed,
    range: assaultScreen ? Math.max(stats.range, 60) : stats.range,
    morale: 1,
    category: type.category,
    spaceClass: stats.class,
    spaceRole: stats.role,
    shield: stats.shield,
    shieldRegen: stats.shieldRegen,
    pointDefence: assaultScreen ? Math.min(Math.max(stats.pointDefence + 0.1, 0), 0.8) : stats.pointDefence,
    salvo: stats.salvo,
    heat: stats.heat
  };
}

/** The tactical unit table for the types an army actually fields; unknown ids keep the Lanchester error. */
export function toBattleUnits(
  types: Record<string, UnitType>,
  ids: Iterable<string>,
  options: UnitMappingOptions = {}
): BattleUnit[] {
  const seen = new Set<string>();
  const units: BattleUnit[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const type = types[id];
    if (!type) throw new Error(`battle: unknown unit type '${id}' — content validation gap`);
    units.push(toBattleUnit(type, options));
  }
  return units;
}
