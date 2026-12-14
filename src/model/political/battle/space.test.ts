import { describe, expect, it } from "vitest";
import { DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import { SPACE_MATCHUP } from "@/data/roster-content";
import { Battalions } from "./battalion";
import { type Battle, type BattleRegiment, Battles, ROUND_TICKS } from "./battle";
import { BattleRules, type BattleType, PHASES, POSTURES } from "./battle-rules";
import { SPACE_MIN_FRONT } from "./battle-scale";
import type { BattleUnit } from "./battle-unit";
import { Battlefields } from "./battlefield";
import type { TacticName } from "./formations";
import { Generals } from "./general";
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

const ASSAULT: BattleUnit = {
  name: "assault",
  type: "melee",
  crew: 1,
  attack: 9,
  defense: 12,
  speed: 4,
  range: 0,
  morale: 1,
  category: "melee",
  spaceRole: "assault",
  shield: 0.12,
  shieldRegen: 0.03,
  pointDefence: 0.1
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

const make = (
  type: BattleType,
  attackers: Record<string, number> = { capital: 12, assault: 8 },
  defenders: Record<string, number> = { capital: 10, assault: 6 }
): Battle =>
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
    units: [UNIT, ASSAULT],
    populationScale: 10,
    settings: { ...DEFAULT_BATTLE_SETTINGS, planTicks: 20, maxRounds: 20, fortune: 0 },
    seed: 7,
    attackers: [regiment(1, attackers)],
    defenders: [regiment(2, defenders)]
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

  it("keeps space ship marks visible against the field scale", () => {
    const battle = make("void");
    expect(battle.field.front).toBeGreaterThanOrEqual(SPACE_MIN_FRONT);
    expect(battle.battalions[0]!.width).toBeGreaterThanOrEqual(battle.field.width * 0.008);
  });

  it("handles a one-ship fleet on each side", () => {
    const battle = make("void", { capital: 1 }, { capital: 1 });
    expect(battle.battalions).toHaveLength(2);
    expect(battle.field.front).toBeGreaterThanOrEqual(SPACE_MIN_FRONT);
    Battles.plan(battle);
    for (let tick = 0; tick < 8 * 60 && !battle.result; tick++) Battles.tick(battle);
    expect(battle.result).not.toBeNull();
  });

  it("does not heal hull counts in space", () => {
    const battle = make("void");
    const battalion = battle.battalions[0]!;
    battle.battalions
      .filter(other => other.side === "defenders")
      .forEach(other => {
        other.status = "fled";
      });
    battalion.troops = battalion.initial - 1;
    battle.magic.attackers.heal = 10;
    battle.tick = ROUND_TICKS;
    Battles.tick(battle);
    expect(battalion.troops).toBe(battalion.initial - 1);
  });

  it("redraws a space fleet when a tactic is picked", () => {
    const battle = make("void");
    const before = battle.battalions
      .filter(battalion => battalion.side === "attackers")
      .map(battalion => [battalion.x, battalion.y]);
    Battles.intervene(battle, { tick: 0, kind: "tactic", side: "attackers", tactic: "wedge" });
    const after = battle.battalions
      .filter(battalion => battalion.side === "attackers")
      .map(battalion => [battalion.x, battalion.y]);
    expect(battle.attackers.plan.tactic).toBe("wedge");
    expect(after).not.toEqual(before);
  });

  it("gives every space tactic a lineup of its own", () => {
    const lineup = (tactic: TacticName): number[][] => {
      const battle = make("void");
      Battles.intervene(battle, { tick: 0, kind: "tactic", side: "attackers", tactic });
      return battle.battalions
        .filter(battalion => battalion.side === "attackers")
        .map(battalion => [battalion.x, battalion.y]);
    };
    const lines = lineup("lines");
    for (const tactic of [
      "column",
      "defensiveLine",
      "refusedFlanks",
      "wedge",
      "envelopment",
      "feignedRetreat"
    ] as TacticName[])
      expect(lineup(tactic)).not.toEqual(lines);
  });

  it("runs a line battle to a real result with casualties", () => {
    const battle = make("void");
    Battles.plan(battle);
    const initial = battle.battalions.reduce((sum, battalion) => sum + battalion.troops, 0);
    for (let tick = 0; tick < 8 * 60 && !battle.result; tick++) Battles.tick(battle);
    expect(battle.tick).toBeGreaterThan(0);
    expect(battle.result).not.toBeNull();
    expect(battle.battalions.reduce((sum, battalion) => sum + battalion.troops, 0)).toBeLessThan(initial);
    expect(battle.log.some(entry => entry.event === "clash" || entry.event === "shield")).toBe(true);
    expect(battle.theatre).toBe("space");
    expect(battle.doctrine).toBe("line");
  });

  it("runs a missile duel to a real result with fire", () => {
    const battle = make("missile");
    Battles.plan(battle);
    const initial = battle.battalions.reduce((sum, battalion) => sum + battalion.troops, 0);
    for (let tick = 0; tick < 8 * 60 && !battle.result; tick++) Battles.tick(battle);
    expect(battle.tick).toBeGreaterThan(0);
    expect(battle.result).not.toBeNull();
    expect(battle.battalions.reduce((sum, battalion) => sum + battalion.troops, 0)).toBeLessThan(initial);
    expect(battle.log.some(entry => entry.event === "shield" || entry.event === "salvo")).toBe(true);
    expect(battle.doctrine).toBe("missile");
  });

  it("soaks a hit with shields, depletes them and sets the last-loss clock", () => {
    const battle = make("void");
    const battalion = battle.battalions[0]!;
    battalion.shields = 1;
    battalion.shieldMax = 1;
    const hull = SpaceCombat.soak(battle, battalion, 10, { shot: true, boarding: false });
    expect(hull).toBeLessThan(10);
    expect(battalion.shields).toBeLessThan(1);
    expect(battle.lastLoss).toBe(battle.tick);
  });

  it("lets point defence cut missile damage and boarding bypass shields", () => {
    const battle = make("missile");
    const battalion = battle.battalions[0]!;
    battalion.shields = 1;
    battalion.shieldMax = 1;
    const shielded = SpaceCombat.soak(battle, battalion, 10, { shot: true, boarding: false });
    battalion.shields = 1;
    battalion.pointDefence = 0.8;
    const screened = SpaceCombat.soak(battle, battalion, 10, { shot: true, boarding: false });
    expect(screened).toBeLessThan(shielded);
    battalion.shields = 1;
    SpaceCombat.soak(battle, battalion, 10, { shot: false, boarding: true });
    expect(battalion.shields).toBe(1);
  });

  it("fires in salvoes, builds heat and reloads", () => {
    const battle = make("missile");
    const battalion = battle.battalions[0]!;
    battalion.salvo = 2;
    battalion.heatRate = 0.1;
    expect(SpaceCombat.canFire(battle, battalion)).toBe(true);
    SpaceCombat.didFire(battle, battalion);
    expect(battalion.reload).toBe(2);
    expect(battalion.heat).toBeCloseTo(0.1);
    expect(SpaceCombat.canFire(battle, battalion)).toBe(false);
    SpaceCombat.tick(battle);
    SpaceCombat.tick(battle);
    expect(battalion.reload).toBe(0);
    expect(SpaceCombat.canFire(battle, battalion)).toBe(true);
  });

  it("silences a ship at full heat until it cools", () => {
    const battle = make("missile");
    const battalion = battle.battalions[0]!;
    battalion.salvo = 0;
    battalion.heat = 0.95;
    battalion.heatRate = 0.1;
    SpaceCombat.didFire(battle, battalion);
    expect(battalion.heat).toBe(1);
    expect(SpaceCombat.canFire(battle, battalion)).toBe(false);
    for (let i = 0; i < 6; i++) SpaceCombat.tick(battle);
    expect(SpaceCombat.canFire(battle, battalion)).toBe(true);
  });

  it("lets a carrier screen a nearby friend", () => {
    const battle = make("missile");
    const target = battle.battalions.find(battalion => battalion.side === "defenders")!;
    const carrier = battle.battalions.find(battalion => battalion.side === "defenders" && battalion.id !== target.id)!;
    target.shields = 0;
    target.pointDefence = 0;
    target.x = 0;
    target.y = 0;
    carrier.x = 10;
    carrier.y = 0;
    carrier.spaceRole = "carrier";
    const screened = SpaceCombat.soak(battle, target, 10, { shot: true, boarding: false });
    carrier.spaceRole = "capital";
    const bare = SpaceCombat.soak(battle, target, 10, { shot: true, boarding: false });
    expect(screened).toBeLessThan(bare);
  });

  it("lets a support ship repair a nearby friend's shields", () => {
    const battle = make("void");
    const tender = battle.battalions.find(battalion => battalion.side === "attackers")!;
    const friend = battle.battalions.find(battalion => battalion.side === "attackers" && battalion.id !== tender.id)!;
    tender.x = 0;
    tender.y = 0;
    tender.spaceRole = "support";
    friend.x = 10;
    friend.y = 0;
    friend.shields = 0.1;
    friend.shieldMax = 1;
    friend.shieldHit = 0;
    SpaceCombat.tick(battle);
    expect(friend.shields).toBeGreaterThan(0.1);
  });

  it("gives a carrier's nearby fighter a strike bonus", () => {
    const battle = make("void");
    const fighter = battle.battalions.find(battalion => battalion.side === "attackers")!;
    const carrier = battle.battalions.find(battalion => battalion.side === "attackers" && battalion.id !== fighter.id)!;
    fighter.spaceRole = "fighter";
    carrier.spaceRole = "carrier";
    fighter.x = 0;
    fighter.y = 0;
    carrier.x = 10;
    carrier.y = 0;
    expect(SpaceCombat.getStrikeBonus(battle, fighter)).toBeGreaterThan(1);
    carrier.x = 1000;
    expect(SpaceCombat.getStrikeBonus(battle, fighter)).toBe(1);
  });

  it("keeps a capital hot between salvoes", () => {
    const battle = make("missile");
    const capital = battle.battalions[0]!;
    capital.salvo = 8;
    capital.heatRate = 0.18;
    capital.heat = 0;
    capital.reload = 0;
    SpaceCombat.didFire(battle, capital);
    for (let i = 0; i < 8; i++) SpaceCombat.tick(battle);
    expect(capital.heat).toBeGreaterThan(0.1);
  });

  it("makes a head-on pass hit harder than a stern chase", () => {
    const battle = make("missile");
    const striker = battle.battalions.find(battalion => battalion.side === "attackers")!;
    const target = battle.battalions.find(battalion => battalion.side === "defenders")!;
    striker.x = 0;
    striker.y = 0;
    target.x = 10;
    target.y = 0;
    striker.vx = 2;
    target.vx = -2;
    const headOn = SpaceCombat.getFireControl(battle, striker, target);
    striker.vx = -2;
    target.vx = 2;
    const chase = SpaceCombat.getFireControl(battle, striker, target);
    expect(headOn).toBeGreaterThan(1);
    expect(chase).toBeLessThan(1);
  });

  it("draws up in space tactics, not land-only ones", () => {
    const line = make("void");
    const lineTactics = Generals.getTactics(line, "attackers");
    expect(lineTactics).toContain("lines");
    expect(lineTactics).not.toContain("wagenburg");
    expect(lineTactics).not.toContain("crossing");
    expect(lineTactics).not.toContain("ambuscadeBothSides");

    const missile = make("missile");
    const missileTactics = Generals.getTactics(missile, "attackers");
    expect(missileTactics).toContain("lines");
    expect(missileTactics).not.toContain("wedge");
    expect(missileTactics).not.toContain("envelopment");
  });

  it("has capitals fire at range and assault ships close to board", () => {
    const battle = make("void");
    const capital = battle.battalions.find(battalion => battalion.unit === "capital")!;
    const assault = battle.battalions.find(battalion => battalion.unit === "assault")!;
    expect(capital.kind).toBe("machinery");
    expect(Battalions.closes(battle, capital)).toBe(false);
    expect(assault.kind).toBe("melee");
    expect(Battalions.closes(battle, assault)).toBe(true);
  });

  it("still lets a sea melee battalion board", () => {
    const battle = make("void");
    battle.type = "naval";
    battle.field = Battlefields.createEmpty("sea");
    const assault = battle.battalions.find(battalion => battalion.unit === "assault")!;
    expect(Battalions.closes(battle, assault)).toBe(true);
  });

  it("has a space matchup table that favours assault ships against capitals", () => {
    expect(SPACE_MATCHUP.assault.capital).toBeGreaterThan(1);
    expect(SPACE_MATCHUP.fighter.capital).toBeGreaterThan(1);
    expect(SPACE_MATCHUP.support.capital).toBeLessThan(1);
  });

  it("keeps the ground path transparent", () => {
    const battle = make("void");
    battle.theatre = "ground";
    battle.battalions[0]!.space = false;
    expect(SpaceCombat.soak(battle, battle.battalions[0]!, 5, { shot: true, boarding: false })).toBe(5);
    expect(() => SpaceCombat.tick(battle)).not.toThrow();
  });
});
