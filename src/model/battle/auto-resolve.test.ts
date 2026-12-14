import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/data/battle-config";
import type { UnitType } from "@/data/roster-content";
import type { ArmyUnit } from "@/types/battle";
import { effectivePower, estimateOdds, initBattleSession, spaceUnitPower, stepBattleRound } from "./battle";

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

  it("reads ship class stats in space power", () => {
    const base = {
      category: "artillery",
      attack: 1,
      defense: 1,
      charge: 0,
      missile: 0,
      men: 1000,
      quantity: 1000,
      blocks: 1,
      upkeep: 1,
      cost: 1
    };
    const classed = {
      corvette: { ...base, id: "corvette", space: { class: "corvette" } },
      battleship: { ...base, id: "battleship", space: { class: "battleship" } }
    } as unknown as Record<string, UnitType>;
    const corvette = spaceUnitPower({ type: "corvette", count: 1000, exp: 0 }, classed);
    const battleship = spaceUnitPower({ type: "battleship", count: 1000, exp: 0 }, classed);
    expect(battleship).toBeGreaterThan(corvette);
  });

  it("uses space roles for tactical order bonuses", () => {
    const roles = {
      corvette: {
        id: "corvette",
        category: "artillery",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "corvette" }
      },
      capital: {
        id: "capital",
        category: "melee",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "capital" }
      }
    } as unknown as Record<string, UnitType>;
    const corvette = [{ type: "corvette", count: 100, exp: 0 }];
    const capital = [{ type: "capital", count: 100, exp: 0 }];
    const corvetteCharge = effectivePower(corvette, capital, 1, roles, "charge", "balanced", "space");
    const corvetteBalanced = effectivePower(corvette, capital, 1, roles, "balanced", "balanced", "space");
    expect(corvetteCharge).toBeGreaterThan(corvetteBalanced);
    const capitalCharge = effectivePower(capital, corvette, 1, roles, "charge", "balanced", "space");
    const capitalBalanced = effectivePower(capital, corvette, 1, roles, "balanced", "balanced", "space");
    expect(capitalCharge).toBeCloseTo(capitalBalanced);
  });

  it("applies the space doctrine to the quick estimate", () => {
    const roles = {
      assault: {
        id: "assault",
        category: "melee",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "assault" }
      },
      support: {
        id: "support",
        category: "ranged",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "support" }
      }
    } as unknown as Record<string, UnitType>;
    const assault = [{ type: "assault", count: 100, exp: 0 }];
    const support = [{ type: "support", count: 100, exp: 0 }];
    const lineAssault = effectivePower(assault, support, 1, roles, "balanced", "balanced", "space", "line");
    const missileAssault = effectivePower(assault, support, 1, roles, "balanced", "balanced", "space", "missile");
    expect(lineAssault).toBeGreaterThan(missileAssault);
    const lineSupport = effectivePower(support, assault, 1, roles, "balanced", "balanced", "space", "line");
    const missileSupport = effectivePower(support, assault, 1, roles, "balanced", "balanced", "space", "missile");
    expect(missileSupport).toBeGreaterThan(lineSupport);
  });

  it("lets class shields and point defence change space power", () => {
    const base = {
      category: "artillery",
      attack: 1,
      defense: 1,
      charge: 0,
      missile: 0,
      men: 1000,
      quantity: 1000,
      blocks: 1,
      upkeep: 1,
      cost: 1
    };
    const classed = {
      shielded: { ...base, id: "shielded", space: { class: "battleship", shield: 0.9, pointDefence: 0.8 } },
      bare: { ...base, id: "bare", space: { class: "battleship", shield: 0.05, pointDefence: 0 } }
    } as unknown as Record<string, UnitType>;
    expect(spaceUnitPower({ type: "shielded", count: 1000, exp: 0 }, classed)).toBeGreaterThan(
      spaceUnitPower({ type: "bare", count: 1000, exp: 0 }, classed)
    );
  });

  it("uses the doctrine in the quick estimate", () => {
    const roles = {
      assault: {
        id: "assault",
        category: "melee",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "assault" }
      },
      support: {
        id: "support",
        category: "ranged",
        attack: 10,
        defense: 10,
        charge: 0,
        missile: 0,
        men: 100,
        space: { role: "support" }
      }
    } as unknown as Record<string, UnitType>;
    const attacker = [{ type: "assault", count: 100, exp: 0 }];
    const defender = [{ type: "support", count: 100, exp: 0 }];
    const line = estimateOdds(
      DEFAULT_CONFIG,
      { factionId: 1, armyId: null, units: attacker },
      { factionId: 2, armyId: null, units: defender },
      modifiers,
      roles,
      "space",
      "line"
    );
    const missile = estimateOdds(
      DEFAULT_CONFIG,
      { factionId: 1, armyId: null, units: attacker },
      { factionId: 2, armyId: null, units: defender },
      modifiers,
      roles,
      "space",
      "missile"
    );
    expect(line.attackerPower).not.toBe(missile.attackerPower);
  });

  it("does not heal ship counts in space", () => {
    const healer = {
      id: "healer",
      category: "artillery",
      attack: 1,
      defense: 1,
      charge: 0,
      missile: 0,
      men: 1000,
      quantity: 1000,
      blocks: 1,
      upkeep: 1,
      cost: 1,
      space: { role: "support" },
      powers: { heal: 100 }
    };
    const target = {
      ...healer,
      id: "target",
      space: { role: "capital" },
      powers: undefined
    };
    const types = { healer, target } as unknown as Record<string, UnitType>;
    const session = initBattleSession({
      config: DEFAULT_CONFIG,
      unitTypes: types,
      attacker: { factionId: 1, armyId: null, units: [{ type: "healer", count: 1000, exp: 0 }] },
      defender: { factionId: 2, armyId: null, units: [{ type: "target", count: 1000, exp: 0 }] },
      cell: 0,
      regionId: 0,
      assault: false,
      modifiers,
      theatre: "space"
    });
    session.attackerUnits[0]!.count = 900;
    const log = stepBattleRound(session, () => 0.5);
    expect(log.attackerHealedMen).toBe(0);
    expect(session.attackerUnits[0]!.count).toBeLessThanOrEqual(900);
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
