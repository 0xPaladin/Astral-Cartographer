import { describe, expect, it } from "vitest";
import { CHAMPION_BLOCK_QUANTITY, championUnitTypeId } from "@/data/character-powers";
import { formationComponentIds, isHeroTeam } from "@/model/political/astral-forces";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";
import type { Formation } from "./astral-forces";
import { Military } from "./military-generator";

function setup(setting = "cosmicSupers"): Formation {
  globalThis.options = {
    app: { mode: "" },
    generation: { setting },
    map: {
      seed: "hero-team-test",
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
    cells: {
      province: new Uint16Array([0, 0, 0, 0])
    },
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

function figure(name: string, powerTier: number, overrides: Record<string, unknown> = {}) {
  return Characters.add({ name, culture: 1, birth: 950, roles: [], powerTier, ...overrides });
}

function teamRegiment(teamId: number) {
  const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
  return pack.states[1].military!.find(regiment => team.regimentIds.includes(regiment.i))!;
}

describe("hero teams", () => {
  it("merges champion unit types only under a powers pack", () => {
    setup("cosmicSupers");
    const types = Military.getUnitTypes();
    for (let tier = 0; tier <= 6; tier++) {
      const type = types[championUnitTypeId(tier)]!;
      expect(type).toBeDefined();
      expect(type.domain).toBe("dual");
      expect(type.quantity).toBe(CHAMPION_BLOCK_QUANTITY);
    }
    expect(types[championUnitTypeId(6)].attack).toBeGreaterThan(types[championUnitTypeId(3)].attack);

    setup("fantasy");
    expect(Military.getUnitTypes()[championUnitTypeId(0)]).toBeUndefined();
  });

  it("creates a team formation with one champion block per member typed by tier", () => {
    const fleet = setup();
    const a = figure("Admiral Vex", 3);
    const b = figure("Captain Mara", 1);
    const c = figure("Scout Ilya", 1);
    const d = figure("Cadet Soren", 0);

    const teamId = Military.addFormationTeam(1, fleet.i, "The Guardians", [a.i, b.i, c.i, d.i]);
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    expect(isHeroTeam(team)).toBe(true);
    expect(team.parent).toBe(fleet.i);
    expect(team.echelon).toBe("heroTeam");
    expect(team.name).toBe("The Guardians");
    expect(team.characterIds).toEqual([a.i, b.i, c.i, d.i]);
    expect(fleet.childIds).toContain(teamId);
    expect(formationComponentIds(fleet, pack.states[1].formations!)).toContain(team.regimentIds[0]);

    const regiment = teamRegiment(teamId);
    expect(regiment.crew).toEqual([a.i, b.i, c.i, d.i]);
    expect(regiment.tags).toContain("hero_team");
    expect(regiment.name).toBe("The Guardians");
    expect(regiment.units).toHaveLength(4);
    expect(regiment.units!.map(block => block.type).sort()).toEqual(
      [championUnitTypeId(0), championUnitTypeId(1), championUnitTypeId(1), championUnitTypeId(3)].sort()
    );
    for (const block of regiment.units!) expect(block.hp).toBe(1);
    expect(regiment.a).toBe(4 * CHAMPION_BLOCK_QUANTITY);
    expect(regiment.u).toEqual({
      [championUnitTypeId(3)]: CHAMPION_BLOCK_QUANTITY,
      [championUnitTypeId(1)]: 2 * CHAMPION_BLOCK_QUANTITY,
      [championUnitTypeId(0)]: CHAMPION_BLOCK_QUANTITY
    });
  });

  it("validates team size, living status, one team per figure, top-level parent and powers packs", () => {
    const fleet = setup();
    const a = figure("Alpha", 2);
    const b = figure("Beta", 2);
    const c = figure("Gamma", 2);
    const d = figure("Delta", 2);
    const dead = figure("Fallen", 2, { death: 990 });
    const e = figure("Epsilon", 2);

    expect(() => Military.addFormationTeam(1, fleet.i, "", [a.i, b.i])).toThrow(/3 to 7/);
    expect(() => Military.addFormationTeam(1, fleet.i, "", [a.i, b.i, c.i, d.i, e.i, dead.i, 99])).toThrow();
    expect(() => Military.addFormationTeam(1, fleet.i, "", [a.i, b.i, dead.i])).toThrow(/not available/);

    const teamId = Military.addFormationTeam(1, fleet.i, "First Team", [a.i, b.i, c.i]);
    expect(() => Military.addFormationTeam(1, fleet.i, "Overlap", [a.i, d.i, e.i])).toThrow(/already serves/);
    expect(() => Military.addFormationTeam(1, teamId, "Nested", [d.i, e.i, figure("Zeta", 1).i])).toThrow(/top-level/);

    const plain = Military.addFormationTeam(1, fleet.i, "", [d.i, e.i, figure("Eta", 0).i]);
    expect(pack.states[1].formations!.find(formation => formation.i === plain)!.name).toBe("2nd Hero Team");

    setup("fantasy");
    const f1 = figure("One", 1);
    const f2 = figure("Two", 1);
    const f3 = figure("Three", 1);
    expect(() => Military.addFormationTeam(1, 0, "", [f1.i, f2.i, f3.i])).toThrow(/require a setting with powers/);
  });

  it("edits a team's members and name, rebuilding champion blocks", () => {
    const fleet = setup();
    const a = figure("Alpha", 3);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const d = figure("Delta", 4);
    const teamId = Military.addFormationTeam(1, fleet.i, "Old Name", [a.i, b.i, c.i]);

    Military.setFormationTeam(1, fleet.i, teamId, [a.i, b.i, d.i], "New Name");
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    const regiment = teamRegiment(teamId);
    expect(team.name).toBe("New Name");
    expect(regiment.name).toBe("New Name");
    expect(team.characterIds).toEqual([a.i, b.i, d.i]);
    expect(regiment.crew).toEqual([a.i, b.i, d.i]);
    expect(regiment.units!.map(block => block.type).sort()).toEqual(
      [championUnitTypeId(3), championUnitTypeId(1), championUnitTypeId(4)].sort()
    );
    expect(() => Military.setFormationTeam(1, fleet.i, teamId, [a.i, b.i])).toThrow(/3 to 7/);
  });

  it("disbands a team without harming its members", () => {
    const fleet = setup();
    const a = figure("Alpha", 2);
    const b = figure("Beta", 2);
    const c = figure("Gamma", 2);
    const teamId = Military.addFormationTeam(1, fleet.i, "Doomed", [a.i, b.i, c.i]);
    const regimentId = teamRegiment(teamId).i;

    Military.removeFormationTeam(1, fleet.i, teamId);
    expect(pack.states[1].formations!.some(formation => formation.i === teamId)).toBe(false);
    expect(pack.states[1].military!.some(regiment => regiment.i === regimentId)).toBe(false);
    expect(fleet.childIds).not.toContain(teamId);
    for (const id of [a.i, b.i, c.i]) {
      const live = Characters.get(id)!;
      expect(live.removed).toBeUndefined();
      expect(live.death).toBeUndefined();
    }
  });

  it("re-syncs champion blocks when members change tier", () => {
    const fleet = setup();
    const a = figure("Alpha", 1);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const teamId = Military.addFormationTeam(1, fleet.i, "Rising", [a.i, b.i, c.i]);
    expect(teamRegiment(teamId).units!.every(block => block.type === championUnitTypeId(1))).toBe(true);

    Characters.update(a.i, { powerTier: 5 });
    Characters.update(b.i, { death: 999 });
    Military.syncHeroTeamBlocks(1, teamId);
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    const regiment = teamRegiment(teamId);
    expect(team.characterIds).toEqual([a.i, c.i]);
    expect(regiment.crew).toEqual([a.i, c.i]);
    expect(regiment.units!.map(block => block.type).sort()).toEqual(
      [championUnitTypeId(1), championUnitTypeId(5)].sort()
    );
  });

  it("carries per-type block health and experience across syncs", () => {
    const fleet = setup();
    const a = figure("Alpha", 1);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 3);
    const teamId = Military.addFormationTeam(1, fleet.i, "Battered", [a.i, b.i, c.i]);
    const regiment = teamRegiment(teamId);
    for (const block of regiment.units!) {
      if (block.type === championUnitTypeId(3)) {
        block.hp = 0.4;
        block.exp = 4;
      }
      if (block.type === championUnitTypeId(1)) block.hp = 0.7;
    }

    Military.syncHeroTeamBlocks(1, teamId);
    const t3 = regiment.units!.find(block => block.type === championUnitTypeId(3))!;
    expect(t3.hp).toBeCloseTo(0.4, 10);
    expect(t3.exp).toBe(4);
    expect(regiment.units!.filter(block => block.type === championUnitTypeId(1)).map(block => block.hp)).toEqual([
      0.7, 0.7
    ]);

    // A promotion gives the changed member a fresh block without touching the others.
    Characters.update(c.i, { powerTier: 4 });
    Military.syncHeroTeamBlocks(1, teamId);
    expect(regiment.units!.find(block => block.type === championUnitTypeId(4))!.hp).toBe(1);
    expect(regiment.units!.filter(block => block.type === championUnitTypeId(1)).map(block => block.hp)).toEqual([
      0.7, 0.7
    ]);
  });

  it("prunes a wiped team formation on the next formation refresh", () => {
    const fleet = setup();
    const a = figure("Alpha", 1);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const teamId = Military.addFormationTeam(1, fleet.i, "Fallen", [a.i, b.i, c.i]);
    const regimentId = teamRegiment(teamId).i;

    Military.remove(1, regimentId);
    Military.refreshFormations();
    expect(pack.states[1].formations!.some(formation => formation.i === teamId)).toBe(false);
    expect(fleet.childIds).not.toContain(teamId);
  });

  it("types champion blocks by relic-granted tiers", () => {
    const fleet = setup();
    const a = figure("Alpha", 1);
    const b = figure("Beta", 1);
    const c = figure("Gamma", 1);
    const history = pack.history as unknown as { relics: Array<Record<string, unknown>> };
    history.relics = [
      { i: 1, name: "The Spark", kind: "orb", at: { cell: 0 }, grantsTier: 4, holder: { kind: "figure", id: b.i } }
    ];
    const teamId = Military.addFormationTeam(1, fleet.i, "Wielders", [a.i, b.i, c.i]);
    expect(
      teamRegiment(teamId)
        .units!.map(block => block.type)
        .sort()
    ).toEqual([championUnitTypeId(1), championUnitTypeId(1), championUnitTypeId(4)].sort());

    // Losing the relic re-types the block at the next sync.
    history.relics[0].holder = undefined;
    Military.syncHeroTeamBlocks(1, teamId);
    expect(teamRegiment(teamId).units!.every(block => block.type === championUnitTypeId(1))).toBe(true);
  });
});
