import type { SpaceDoctrine } from "@/data/battle-options";
import type { SpaceRole, SpaceUnitStats, UnitCategory, UnitType } from "@/data/roster-content";
import type { BattleUnit } from "@/model/political/battle/battle-unit";
import { minmax } from "@/utils/number-utils";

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

const ROLE_BY_CATEGORY: Record<UnitCategory, SpaceRole> = {
  melee: "assault",
  ranged: "support",
  cavalry: "corvette",
  artillery: "capital",
  monster: "carrier",
  spellcaster: "support"
};

const ROLE_KINDS: Record<SpaceRole, string> = {
  fighter: "mounted",
  corvette: "mounted",
  capital: "machinery",
  carrier: "machinery",
  support: "ranged",
  assault: "melee"
};

const SPACE_SPEEDS: Record<SpaceRole, number> = {
  fighter: 8,
  corvette: 5,
  capital: 2.5,
  carrier: 2,
  support: 3.5,
  assault: 4
};

const SPACE_DEFAULTS: Record<SpaceRole, Required<Omit<SpaceUnitStats, "role">>> = {
  fighter: { shield: 0.08, shieldRegen: 0.04, pointDefence: 0.2, salvo: 0, heat: 0.06 },
  corvette: { shield: 0.15, shieldRegen: 0.04, pointDefence: 0.3, salvo: 3, heat: 0.08 },
  capital: { shield: 0.4, shieldRegen: 0.02, pointDefence: 0.15, salvo: 8, heat: 0.18 },
  carrier: { shield: 0.3, shieldRegen: 0.02, pointDefence: 0.25, salvo: 5, heat: 0.12 },
  support: { shield: 0.18, shieldRegen: 0.04, pointDefence: 0.25, salvo: 0, heat: 0.08 },
  assault: { shield: 0.12, shieldRegen: 0.03, pointDefence: 0.1, salvo: 0, heat: 0.08 }
};

export const kindOf = (category: UnitCategory): string => KINDS[category] ?? "melee";

/** Missile strength as metres of range: archers start at 100 m, heavy artillery reach the 300 m cap. */
export const rangeOf = (unit: UnitType): number =>
  unit.missile > 0 ? Math.min(300, Math.max(60, 60 + unit.missile * 40)) : 0;

export type SpaceStats = Required<Omit<SpaceUnitStats, "role">> & { role: SpaceRole };

/** Space stats from the roster, or derived from the land stats so old rosters still fly. */
export function spaceStatsOf(unit: UnitType): SpaceStats {
  const role = unit.space?.role ?? ROLE_BY_CATEGORY[unit.category];
  const fallback = SPACE_DEFAULTS[role];
  return {
    role,
    shield: unit.space?.shield ?? minmax((unit.powers?.ward ?? 0) * 2.5 + unit.defense / 500, 0, 0.6),
    shieldRegen: unit.space?.shieldRegen ?? fallback.shieldRegen,
    pointDefence: unit.space?.pointDefence ?? minmax(unit.missile / 60, 0, 0.6),
    salvo: unit.space?.salvo ?? fallback.salvo,
    heat: unit.space?.heat ?? fallback.heat
  };
}

export interface UnitMappingOptions {
  space?: boolean;
  doctrine?: SpaceDoctrine;
}

export function toBattleUnit(type: UnitType, options: UnitMappingOptions = {}): BattleUnit {
  if (!options.space) {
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
    attack: type.attack,
    defense: type.defense,
    speed: SPACE_SPEEDS[stats.role],
    range: assaultScreen ? Math.max(rangeOf(type), 60) : rangeOf(type),
    morale: 1,
    category: type.category,
    spaceRole: stats.role,
    shield: stats.shield,
    shieldRegen: stats.shieldRegen,
    pointDefence: assaultScreen ? minmax(stats.pointDefence + 0.1, 0, 0.8) : stats.pointDefence,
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
