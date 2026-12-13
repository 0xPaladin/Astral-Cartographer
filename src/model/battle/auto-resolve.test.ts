import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/data/battle-config";
import type { UnitType } from "@/data/roster-content";
import type { ArmyUnit } from "@/types/battle";
import { effectivePower, estimateOdds } from "./battle";

const types = {
  fighter: {
    id: "fighter",
    category: "cavalry",
    attack: 10,
    defense: 10,
    charge: 0,
    missile: 0,
    men: 100,
    space: { role: "fighter" }
  },
  capital: {
    id: "capital",
    category: "artillery",
    attack: 10,
    defense: 10,
    charge: 0,
    missile: 0,
    men: 100,
    space: { role: "capital" }
  }
} as unknown as Record<string, UnitType>;

const fighter: ArmyUnit[] = [{ type: "fighter", count: 100, exp: 0 }];
const capital: ArmyUnit[] = [{ type: "capital", count: 100, exp: 0 }];
const modifiers = {
  walls: 0,
  defenderEncamped: false,
  defenderAmbushed: false,
  attackerCrossedRiver: false,
  labels: []
};

describe("auto-resolve space matchup and strategic multipliers", () => {
  it("uses space roles instead of land categories in space", () => {
    const fighterVsCapital = effectivePower(fighter, capital, 1, types, "balanced", "balanced", "space");
    const capitalVsFighter = effectivePower(capital, fighter, 1, types, "balanced", "balanced", "space");
    expect(fighterVsCapital).toBeGreaterThan(capitalVsFighter);
  });

  it("applies formation readiness and upkeep multipliers", () => {
    const base = effectivePower(fighter, capital, 1, types, "balanced", "balanced", "space");
    const weak = effectivePower(fighter, capital, 0.5, types, "balanced", "balanced", "space");
    expect(weak).toBeCloseTo(base * 0.5);

    const odds = estimateOdds(
      DEFAULT_CONFIG,
      { factionId: 1, armyId: null, units: fighter },
      { factionId: 2, armyId: null, units: capital },
      { ...modifiers, attackerPowerMult: 0.5 },
      types,
      "space"
    );
    const full = estimateOdds(
      DEFAULT_CONFIG,
      { factionId: 1, armyId: null, units: fighter },
      { factionId: 2, armyId: null, units: capital },
      modifiers,
      types,
      "space"
    );
    expect(odds.attackerPower).toBeLessThan(full.attackerPower);
  });
});
