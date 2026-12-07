import { getDefaultMilitaryUnits } from "@/model/political/military-units";
import type { BattleUnit } from "./battle-unit";

const TRAITS: Record<string, Pick<BattleUnit, "attack" | "defense" | "speed" | "range" | "morale">> = {
  levies: { attack: 0.5, defense: 0.5, speed: 4.3, range: 0, morale: 0.5 },
  infantry: { attack: 1, defense: 1, speed: 4.3, range: 0, morale: 1 },
  archers: { attack: 1.1, defense: 0.42, speed: 4.3, range: 160, morale: 0.8 },
  cavalry: { attack: 1.5, defense: 1.4, speed: 12.6, range: 0, morale: 1.2 },
  artillery: { attack: 16, defense: 3.1, speed: 1.8, range: 380, morale: 0.8 },
  fleet: { attack: 46, defense: 31.2, speed: 3.1, range: 270, morale: 1 }
};

/** Stock units with the tactical traits the engine reads; tests use this instead of the fantasy `MilitaryUnit`. */
export function getDefaultBattleUnits(): BattleUnit[] {
  return getDefaultMilitaryUnits().map(unit => ({
    name: unit.name,
    type: unit.type,
    crew: unit.crew,
    ...(TRAITS[unit.name] ?? { attack: 1, defense: 1, speed: 4.3, range: 0, morale: 1 }),
    icon: unit.icon,
    rural: unit.rural,
    urban: unit.urban,
    separate: unit.separate,
    power: unit.power
  }));
}
