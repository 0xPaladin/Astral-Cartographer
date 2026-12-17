// Battle side multipliers with attached-character power tiers. See docs/plans/cosmic-supers-powers.md
import { type CharacterPowerSummary, characterPowerMult, characterPowerSummary } from "@/data/character-powers";
import { regimentCharacterFigures } from "@/model/political/formation-characters";
import { Military, type Regiment } from "@/model/political/military-generator";

function totalPower(regiments: readonly Regiment[]): number {
  return regiments.reduce((total, regiment) => total + (regiment.a || 0), 0);
}

/** Readiness/upkeep-weighted side multiplier times the attached characters' tier factor. */
export function sideBattleMultiplier(regiments: readonly Regiment[]): number {
  if (!regiments.length) return 1;
  const power = totalPower(regiments);
  const military =
    power > 0
      ? regiments.reduce((total, regiment) => total + Military.getBattleMultiplier(regiment) * (regiment.a || 0), 0) /
        power
      : regiments.reduce((total, regiment) => total + Military.getBattleMultiplier(regiment), 0) / regiments.length;
  return military * characterPowerMult(regimentCharacterFigures(regiments), power);
}

/** Per-character tier breakdown for the battle modifiers line. */
export function sideCharacterPower(regiments: readonly Regiment[]): CharacterPowerSummary {
  return characterPowerSummary(regimentCharacterFigures(regiments), totalPower(regiments));
}
