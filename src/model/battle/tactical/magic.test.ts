import { describe, expect, it } from "vitest";
import { DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { finalizeBattle, type SideMagic } from "@/model/battle/battle";
import { type Battle, type BattleMagic, Battles, getWallCover } from "@/model/political/battle/battle";
import { Battlefields } from "@/model/political/battle/battlefield";
import { applyTacticalResult, runTacticalHeadless, tacticalResult, toTacticalSetup } from "./adapter";
import { CONFIG, makeSession, UNIT_TYPES, unitType } from "./test-fixtures";

const FAST = { ...DEFAULT_BATTLE_SETTINGS, planTicks: 60, maxRounds: 30, fortune: 0 };
const ZERO: SideMagic = { ward: 0, hex: 0, heal: 0, terror: 0, arcaneSiege: 0, resist: 0 };

const magic = (attackers: Partial<SideMagic> = {}, defenders: Partial<SideMagic> = {}): BattleMagic => ({
  attackers: { ...ZERO, ...attackers },
  defenders: { ...ZERO, ...defenders }
});

const armies = () => ({
  attackers: [{ type: "infantry", count: 1200, exp: 0 }],
  defenders: [{ type: "infantry", count: 1000, exp: 0 }]
});

const runTicks = (value: BattleMagic, ticks = 160, units = armies(), unitTypes = UNIT_TYPES): Battle => {
  const session = makeSession(units.attackers, units.defenders, { unitTypes });
  const setup = toTacticalSetup(session, {
    field: Battlefields.createEmpty(),
    seed: 11,
    settings: FAST,
    magic: value
  });
  const battle = Battles.create(setup);
  Battles.plan(battle);
  for (let i = 0; i < ticks && !battle.result; i++) Battles.tick(battle);
  return battle;
};

const losses = (battle: Battle, side: "attackers" | "defenders"): number => {
  const { initial, left, captured } = Battles.getTroops(battle, side);
  return initial - left - captured;
};

describe("tactical magic", () => {
  it("ward reduces the owner's losses", () => {
    const control = runTicks(magic());
    const warded = runTicks(magic({}, { ward: 0.5 }));
    expect(losses(warded, "defenders")).toBeLessThan(losses(control, "defenders"));
  });

  it("hex increases the enemy's losses", () => {
    const control = runTicks(magic());
    const hexed = runTicks(magic({ hex: 0.5 }));
    expect(losses(hexed, "defenders")).toBeGreaterThan(losses(control, "defenders"));
  });

  it("resist damps enemy hex", () => {
    const full = runTicks(magic({ hex: 0.5 }));
    const resisted = runTicks(magic({ hex: 0.5 }, { resist: 0.5 }));
    expect(losses(resisted, "defenders")).toBeLessThan(losses(full, "defenders"));
  });

  it("heal restores the side's wounded", () => {
    const control = runTicks(magic());
    const healed = runTicks(magic({}, { heal: 80 }));
    expect(Battles.getTroops(healed, "defenders").left).toBeGreaterThan(Battles.getTroops(control, "defenders").left);
  });

  it("terror lowers enemy morale", () => {
    const control = runTicks(magic());
    const terrified = runTicks(magic({ terror: 0.4 }));
    expect(terrified.defenders.morale).toBeLessThan(control.defenders.morale);
  });

  it("applies the category matchup to blows", () => {
    const rangedType = unitType("rangedTarget", "ranged", { attack: 1, defense: 1, missile: 0 });
    const meleeType = unitType("meleeTarget", "melee", { attack: 1, defense: 1 });
    const units = {
      ...UNIT_TYPES,
      rangedTarget: rangedType,
      meleeTarget: meleeType
    };
    const versusRanged = runTicks(
      magic(),
      120,
      {
        attackers: [{ type: "cavalry", count: 1000, exp: 0 }],
        defenders: [{ type: "rangedTarget", count: 1000, exp: 0 }]
      },
      units
    );
    const versusMelee = runTicks(
      magic(),
      120,
      {
        attackers: [{ type: "cavalry", count: 1000, exp: 0 }],
        defenders: [{ type: "meleeTarget", count: 1000, exp: 0 }]
      },
      units
    );
    expect(losses(versusRanged, "defenders")).toBeGreaterThan(losses(versusMelee, "defenders"));
  });

  it("arcane siege weakens wall cover", () => {
    expect(getWallCover(0)).toBeCloseTo(0.25);
    expect(getWallCover(1)).toBeCloseTo(1 / 3);
    expect(getWallCover(3)).toBe(1);
    expect(getWallCover(99)).toBe(1);
  });

  it("keeps magic labels in the battle report", () => {
    const types = {
      ...UNIT_TYPES,
      warlock: unitType("warlock", "spellcaster", {
        powers: { ward: 0.2, hex: 0.2, heal: 10, terror: 0.2 },
        resistArcane: 0.2
      })
    };
    const session = makeSession(
      [{ type: "warlock", count: 1000, exp: 0 }],
      [{ type: "infantry", count: 1000, exp: 0 }],
      { unitTypes: types }
    );
    const battle = runTacticalHeadless(
      toTacticalSetup(session, { field: Battlefields.createEmpty(), seed: 3, settings: FAST })
    );
    applyTacticalResult(battle, session);
    const outcome = finalizeBattle(session, () => 0.5, tacticalResult(battle));
    expect(outcome.summary.modifiers).toEqual(
      expect.arrayContaining(["warded", "hexed", "regeneration", "terror", "spell resistance"])
    );
  });

  it("clamps roster powers to the ruleset caps", () => {
    const types = {
      ...UNIT_TYPES,
      warlock: unitType("warlock", "spellcaster", {
        powers: { ward: 5, hex: 5, heal: 500, terror: 5, arcaneSiege: 5 },
        resistArcane: 5
      })
    };
    const session = makeSession(
      [{ type: "warlock", count: 1000, exp: 0 }],
      [{ type: "infantry", count: 1000, exp: 0 }],
      { unitTypes: types }
    );
    const setup = toTacticalSetup(session, { field: Battlefields.createEmpty(), settings: FAST });
    expect(setup.magic?.attackers).toEqual({
      ward: CONFIG.battle.magic.wardCap,
      hex: CONFIG.battle.magic.hexCap,
      heal: CONFIG.battle.magic.healCap,
      terror: CONFIG.battle.magic.terrorCap,
      arcaneSiege: CONFIG.battle.magic.arcaneSiegeCap,
      resist: CONFIG.battle.magic.resistCap
    });
  });
});
