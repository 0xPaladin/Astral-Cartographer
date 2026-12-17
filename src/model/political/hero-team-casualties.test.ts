import { describe, expect, it } from "vitest";
import { championUnitTypeId } from "@/data/character-powers";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";
import type { ArmyBlock } from "@/types/battle";
import type { Formation } from "./astral-forces";
import { applyHeroTeamCasualties, applyHeroTeamRegimentCasualties, heroTeamOfRegiment } from "./hero-team-casualties";
import { Military } from "./military-generator";

function setup(): Formation {
  globalThis.options = {
    app: { mode: "" },
    generation: { setting: "cosmicSupers" },
    map: {
      seed: "team-casualty-test",
      astral: true,
      military: { units: getAstralMilitaryUnits() },
      units: { population: { scale: 1000, urbanization: { rate: 0.1 } } },
      goods: []
    }
  } as unknown as typeof options;
  globalThis.grid = { cells: { temp: new Int8Array([10, 10, 10, 10]) } } as unknown as typeof grid;
  const formation: Formation = {
    i: 0,
    state: 1,
    theater: 0,
    echelon: "fleet",
    role: "frontier",
    name: "1st Fleet",
    icon: "x",
    homeSystem: 1,
    stationSystem: 1,
    regimentIds: [],
    childIds: [],
    readiness: 1
  };
  globalThis.pack = {
    cells: { province: new Uint16Array([0, 0, 0, 0]) },
    cultures: [
      { i: 0, name: "Wild" },
      { i: 1, name: "Terrans" }
    ],
    burgs: [0, { i: 1, name: "Sol", cell: 1, culture: 1, x: 20, y: 20 }],
    states: [
      { i: 0 },
      { i: 1, name: "Terran Union", culture: 1, capital: 1, removed: false, formations: [formation], military: [] }
    ],
    history: { figures: [] }
  } as unknown as typeof pack;
  return formation;
}

function figure(name: string, powerTier: number) {
  return Characters.add({ name, culture: 1, birth: 950, roles: [], powerTier });
}

function block(type: string, hp = 1): ArmyBlock {
  return { type, hp, exp: 0 };
}

function conditions(ids: number[]) {
  return ids.map(id => Characters.get(id)!.hero?.condition);
}

describe("hero team casualties", () => {
  it("benches one member of the tier whose block was destroyed, leaving the others untouched", () => {
    const fleet = setup();
    const admiral = figure("Admiral Vex", 3);
    const mara = figure("Captain Mara", 1);
    const ilya = figure("Scout Ilya", 1);
    const teamId = Military.addFormationTeam(1, fleet.i, "The Guardians", [admiral.i, mara.i, ilya.i]);

    const before = [block(championUnitTypeId(3)), block(championUnitTypeId(1)), block(championUnitTypeId(1))];
    const after = [block(championUnitTypeId(3)), block(championUnitTypeId(1))];
    const result = applyHeroTeamCasualties({ stateId: 1, teamId, before, after, tick: 10, seed: "bout-1" });

    expect(result.wounded).toHaveLength(1);
    expect(result.lost).toEqual([]);
    const hit = result.wounded[0];
    expect([mara.i, ilya.i]).toContain(hit);
    const [admiralCondition] = conditions([admiral.i]);
    expect(admiralCondition?.injuries ?? []).toEqual([]);
    expect(admiralCondition?.downUntilTick).toBeUndefined();

    const hitCondition = conditions([hit])[0]!;
    expect(hitCondition.injuries).toHaveLength(1);
    expect(["wounded", "shaken"]).toContain(hitCondition.injuries[0].kind);
    expect(hitCondition.injuries[0].untilTick).toBe(12);
    expect(hitCondition.downUntilTick).toBe(12);
  });

  it("picks the same member for the same seed", () => {
    const fleet = setup();
    const a = figure("Alpha", 1);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const teamId = Military.addFormationTeam(1, fleet.i, "Twins", [a.i, b.i, c.i]);
    const before = [block(championUnitTypeId(1)), block(championUnitTypeId(1)), block(championUnitTypeId(1))];
    const after = [block(championUnitTypeId(1)), block(championUnitTypeId(1))];

    const first = applyHeroTeamCasualties({ stateId: 1, teamId, before, after, tick: 4, seed: "same" });
    for (const id of [a.i, b.i, c.i]) {
      const condition = Characters.get(id)!.hero?.condition;
      if (!condition) continue;
      condition.injuries = [];
      delete condition.downUntilTick;
    }
    const second = applyHeroTeamCasualties({ stateId: 1, teamId, before, after, tick: 4, seed: "same" });
    expect(second.wounded).toEqual(first.wounded);
  });

  it("does nothing when all blocks survive", () => {
    const fleet = setup();
    const a = figure("Alpha", 2);
    const b = figure("Beta", 2);
    const c = figure("Gamma", 2);
    const teamId = Military.addFormationTeam(1, fleet.i, "Whole", [a.i, b.i, c.i]);
    const before = [block(championUnitTypeId(2)), block(championUnitTypeId(2)), block(championUnitTypeId(2))];
    const result = applyHeroTeamCasualties({ stateId: 1, teamId, before, after: [...before], tick: 7 });
    expect(result).toEqual({ wounded: [], lost: [] });
    for (const condition of conditions([a.i, b.i, c.i])) {
      expect(condition?.injuries ?? []).toEqual([]);
      expect(condition?.downUntilTick).toBeUndefined();
    }
  });

  it("loses everyone when the team is wiped", () => {
    const fleet = setup();
    const a = figure("Alpha", 2);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 0);
    const teamId = Military.addFormationTeam(1, fleet.i, "Fallen", [a.i, b.i, c.i]);
    const before = [block(championUnitTypeId(2)), block(championUnitTypeId(1)), block(championUnitTypeId(0))];
    const result = applyHeroTeamCasualties({ stateId: 1, teamId, before, after: [], tick: 15, seed: "wipe" });

    expect(result.lost.sort()).toEqual([a.i, b.i, c.i].sort());
    expect(result.wounded).toEqual([]);
    for (const condition of conditions([a.i, b.i, c.i])) {
      expect(condition!.injuries).toEqual([{ kind: "lost" }]);
      expect(condition!.downUntilTick).toBe(17);
    }
  });

  it("finds the team behind a regiment and applies casualties through it", () => {
    const fleet = setup();
    const a = figure("Alpha", 3);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const teamId = Military.addFormationTeam(1, fleet.i, "Wired", [a.i, b.i, c.i]);
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    const regiment = pack.states[1].military!.find(entry => team.regimentIds.includes(entry.i))!;

    expect(heroTeamOfRegiment(regiment)?.i).toBe(teamId);
    expect(heroTeamOfRegiment({ state: 1, formationId: fleet.i, tags: [] })).toBeUndefined();

    const result = applyHeroTeamRegimentCasualties(
      regiment,
      [block(championUnitTypeId(3)), block(championUnitTypeId(1)), block(championUnitTypeId(1))],
      [block(championUnitTypeId(3))],
      "reg-seed",
      11
    );
    expect(result?.wounded).toHaveLength(2);
    expect(result?.lost).toEqual([]);
    expect(applyHeroTeamRegimentCasualties({ state: 1, formationId: fleet.i }, [], [])).toBeUndefined();
  });
});
