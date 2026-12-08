import { describe, expect, it } from "vitest";
import { DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { type Battle, type BattleRegiment, Battles } from "./battle";
import { BattleRules, type BattleType, PHASES, POSTURES } from "./battle-rules";
import type { BattleUnit } from "./battle-unit";
import { Battlefields } from "./battlefield";
import { SpaceCombat } from "./space";

const UNIT: BattleUnit = {
  name: "capital",
  type: "machinery",
  crew: 1,
  attack: 10,
  defense: 8,
  speed: 2.5,
  range: 300,
  morale: 1,
  category: "artillery",
  spaceRole: "capital",
  shield: 0.4,
  shieldRegen: 0.02,
  pointDefence: 0.2,
  salvo: 8,
  heat: 0.18
};

const regiment = (state: number, troops: Record<string, number>): BattleRegiment => ({
  state,
  i: 0,
  name: `Fleet ${state}`,
  icon: "",
  troops,
  upkeep: 1,
  stability: 0.5,
  distance: 0
});

const make = (type: BattleType): Battle =>
  Battles.create({
    type,
    theatre: "space",
    doctrine: type === "missile" ? "missile" : "line",
    name: "Test",
    place: null,
    x: 0,
    y: 0,
    cell: 0,
    axis: 0,
    field: Battlefields.createSpace(7),
    units: [UNIT],
    populationScale: 10,
    settings: { ...DEFAULT_BATTLE_SETTINGS, planTicks: 20, maxRounds: 8, fortune: 0 },
    seed: 7,
    attackers: [regiment(1, { capital: 12 })],
    defenders: [regiment(2, { capital: 10 })]
  });

describe("space battle rules", () => {
  it("marks the space types", () => {
    expect(BattleRules.isSpace("void")).toBe(true);
    expect(BattleRules.isSpace("missile")).toBe(true);
    expect(BattleRules.isSpace("field")).toBe(false);
    expect(BattleRules.isOpen("void")).toBe(true);
    expect(BattleRules.isOpen("missile")).toBe(true);
  });

  it("boards in a line battle but not in a missile duel", () => {
    expect(BattleRules.allowsBoarding("void")).toBe(true);
    expect(BattleRules.allowsBoarding("missile")).toBe(false);
    expect(BattleRules.allowsBoarding("naval")).toBe(true);
  });

  it("names a phase for every posture", () => {
    for (const type of ["void", "missile"] as const)
      for (const side of ["attackers", "defenders"] as const)
        for (const phase of Object.values(POSTURES[type][side])) expect(PHASES[type][side]).toContain(phase);
  });

  it("creates a seeded empty space field with a km scale", () => {
    expect(Battlefields.createSpace(7)).toMatchObject({
      open: "space",
      seed: 7,
      scale: { unit: "km", metresPerUnit: 100_000 }
    });
  });

  it("runs a line battle to a result", () => {
    const battle = make("void");
    Battles.plan(battle);
    for (let tick = 0; tick < 8 * 60 && !battle.result; tick++) Battles.tick(battle);
    expect(battle.tick).toBeGreaterThan(0);
    expect(battle.theatre).toBe("space");
    expect(battle.doctrine).toBe("line");
  });

  it("runs a missile duel to a result", () => {
    const battle = make("missile");
    Battles.plan(battle);
    for (let tick = 0; tick < 8 * 60 && !battle.result; tick++) Battles.tick(battle);
    expect(battle.tick).toBeGreaterThan(0);
    expect(battle.doctrine).toBe("missile");
  });

  it("keeps the phase 0 hooks transparent", () => {
    const battle = make("void");
    const battalion = battle.battalions[0]!;
    expect(SpaceCombat.canFire()).toBe(true);
    expect(SpaceCombat.soak(battle, battalion, 5)).toBe(5);
    expect(() => SpaceCombat.tick(battle)).not.toThrow();
  });
});
