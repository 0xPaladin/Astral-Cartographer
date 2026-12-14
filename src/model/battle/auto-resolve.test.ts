import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/data/battle-config";
import { createSupport } from "@/data/battle-options";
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

const modern = {
  rifle: {
    id: "rifle",
    category: "ranged",
    attack: 9,
    defense: 7,
    charge: 0,
    missile: 12,
    men: 100,
    ground: { class: "rifleInfantry" }
  },
  tank: {
    id: "tank",
    category: "artillery",
    attack: 22,
    defense: 18,
    charge: 0,
    missile: 16,
    men: 20,
    ground: { class: "mainBattleTank" }
  },
  bomber: {
    id: "bomber",
    category: "cavalry",
    attack: 20,
    defense: 10,
    charge: 0,
    missile: 18,
    men: 12,
    ground: { class: "fighterBomber" }
  }
} as unknown as Record<string, UnitType>;

const rifles: ArmyUnit[] = [{ type: "rifle", count: 100, exp: 0 }];
const tanks: ArmyUnit[] = [{ type: "tank", count: 20, exp: 0 }];
const bombers: ArmyUnit[] = [{ type: "bomber", count: 12, exp: 0 }];

describe("auto-resolve modern ground matchup", () => {
  it("lets armour break infantry and infantry struggle against armour", () => {
    const tankVsRifle = effectivePower(tanks, rifles, 1, modern, "balanced", "balanced", "ground", null, "modern");
    const rifleVsTank = effectivePower(rifles, tanks, 1, modern, "balanced", "balanced", "ground", null, "modern");
    expect(tankVsRifle).toBeGreaterThan(rifleVsTank);
  });

  it("lets aviation hunt armour and air defence answer it", () => {
    const bomberVsTank = effectivePower(bombers, tanks, 1, modern, "balanced", "balanced", "ground", null, "modern");
    const tankVsBomber = effectivePower(tanks, bombers, 1, modern, "balanced", "balanced", "ground", null, "modern");
    expect(bomberVsTank).toBeGreaterThan(tankVsBomber);
  });

  it("adds combined-arms support to modern power", () => {
    const plain = effectivePower(tanks, rifles, 1, modern, "balanced", "balanced", "ground", null, "modern");
    const supported = effectivePower(
      tanks,
      rifles,
      1,
      modern,
      "balanced",
      "balanced",
      "ground",
      null,
      "modern",
      createSupport({ artillery: 2, air: 1, recon: 1 }),
      createSupport()
    );
    expect(supported).toBeGreaterThan(plain);
  });

  it("keeps the medieval category matchup when no era is set", () => {
    const medieval = effectivePower(tanks, rifles, 1, modern, "balanced", "balanced", "ground", null, "medieval");
    const modernEra = effectivePower(tanks, rifles, 1, modern, "balanced", "balanced", "ground", null, "modern");
    expect(medieval).not.toBe(modernEra);
  });

  it("carries the era into a session and its odds", () => {
    const session = initBattleSession({
      config: DEFAULT_CONFIG,
      unitTypes: modern,
      attacker: { factionId: 1, armyId: "a", units: rifles.map(unit => ({ ...unit })) },
      defender: { factionId: 2, armyId: "b", units: tanks.map(unit => ({ ...unit })) },
      cell: 0,
      regionId: 0,
      assault: false,
      modifiers,
      era: "modern"
    });
    expect(session.era).toBe("modern");
    const odds = estimateOdds(
      DEFAULT_CONFIG,
      { factionId: 1, armyId: "a", units: rifles },
      { factionId: 2, armyId: "b", units: tanks },
      modifiers,
      modern,
      "ground",
      null,
      "modern"
    );
    expect(odds.attackerWinPct).toBeGreaterThanOrEqual(0);
    expect(odds.attackerWinPct).toBeLessThanOrEqual(100);
  });
});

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
