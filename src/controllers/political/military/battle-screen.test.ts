// @vitest-environment jsdom
import Alea from "alea";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({
  Layers: { has: () => false, show: vi.fn(), draw: vi.fn(), hide: vi.fn(), isOn: () => false }
}));
vi.mock("@/renderers/draw-military", () => ({ moveRegiment: vi.fn() }));
vi.mock("@/ui/tooltips", () => ({ tip: vi.fn() }));

import { championUnitTypeId } from "@/data/character-powers";
import type { Formation } from "@/model/political/astral-forces";
import { Military } from "@/model/political/military-generator";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";
import type { ArmyBlock } from "@/types/battle";
import { BattleScreen } from "./battle-screen";

function setup(): { fleetId: number; enemyFormationId: number; teamId: number } {
  document.body.innerHTML = `<div id="dialogs"></div><svg id="armies"></svg>`;
  Math.random = Alea("battle-screen-team-test");
  globalThis.options = {
    app: { mode: "" },
    generation: { setting: "cosmicSupers" },
    map: {
      seed: "battle-screen-team-test",
      astral: true,
      lore: { calendar: { year: 1000, eraShort: "AS" } },
      military: { units: getAstralMilitaryUnits() },
      units: { population: { scale: 1000, urbanization: { rate: 0.1 } }, distance: { scale: 3 } },
      battle: { spaceDoctrine: "line" },
      goods: []
    }
  } as unknown as typeof options;
  globalThis.grid = { cells: { temp: new Int8Array([10, 10, 10, 10]) } } as unknown as typeof grid;

  const cells = {
    i: [0, 1, 2, 3],
    p: [
      [10, 10],
      [20, 20],
      [30, 30],
      [40, 40]
    ],
    state: new Uint16Array([0, 1, 2, 2]),
    culture: new Uint16Array([0, 1, 2, 2]),
    province: new Uint16Array([0, 0, 0, 0]),
    burg: new Uint16Array([0, 1, 0, 0]),
    r: new Uint8Array([0, 0, 0, 0])
  };
  const fleet: Formation = {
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
  const enemyFormation: Formation = {
    i: 0,
    state: 2,
    theater: 0,
    echelon: "army",
    role: "frontier",
    name: "Grand Army",
    icon: "x",
    homeSystem: 1,
    stationSystem: 1,
    regimentIds: [1],
    childIds: [],
    readiness: 1
  };
  const enemyBlocks: ArmyBlock[] = Array.from({ length: 300 }, () => ({ type: "marines", hp: 1, exp: 0 }));
  const enemyRegiment = {
    i: 1,
    name: "Grand Army",
    a: 30_000,
    cell: 1,
    x: 20,
    y: 20,
    bx: 20,
    by: 20,
    u: { marines: 30_000 },
    n: 0,
    icon: "x",
    state: 2,
    formationId: 0,
    formationReadiness: 1,
    units: enemyBlocks
  };
  globalThis.pack = {
    cells,
    cultures: [
      { i: 0, name: "Wild" },
      { i: 1, name: "Terrans" },
      { i: 2, name: "Raiders" }
    ],
    burgs: [0, { i: 1, name: "Sol", cell: 1, culture: 1, state: 1, x: 20, y: 20 }],
    states: [
      { i: 0 },
      { i: 1, name: "Terran Union", culture: 1, capital: 1, removed: false, formations: [fleet], military: [] },
      {
        i: 2,
        name: "Raider Horde",
        culture: 2,
        capital: 1,
        removed: false,
        formations: [enemyFormation],
        military: [enemyRegiment]
      }
    ],
    markers: [],
    history: { figures: [] }
  } as unknown as typeof pack;

  const a = Characters.add({ name: "Admiral Vex", culture: 1, birth: 950, roles: [], powerTier: 1 });
  const b = Characters.add({ name: "Captain Mara", culture: 1, birth: 950, roles: [], powerTier: 1 });
  const c = Characters.add({ name: "Scout Ilya", culture: 1, birth: 950, roles: [], powerTier: 1 });
  const teamId = Military.addFormationTeam(1, fleet.i, "The Guardians", [a.i, b.i, c.i]);
  return { fleetId: fleet.i, enemyFormationId: 0, teamId };
}

function teamRegiment(teamId: number) {
  const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
  return pack.states[1].military!.find(regiment => team.regimentIds.includes(regiment.i))!;
}

describe("BattleScreen hero teams", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("re-syncs team blocks from current tiers when the battle opens", () => {
    const { fleetId, enemyFormationId, teamId } = setup();
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    const admiral = Characters.get(team.characterIds![0])!;
    Characters.update(admiral.i, { powerTier: 5 });

    BattleScreen.openFormations(1, fleetId, 2, enemyFormationId);
    expect(document.querySelector("#battleScreen")).not.toBeNull();
    const types = teamRegiment(teamId).units!.map(block => block.type);
    expect(types).toContain(championUnitTypeId(5));
  });

  it("benches a member per destroyed block with a temporary injury, leaving survivors untouched", () => {
    const { fleetId, enemyFormationId, teamId } = setup();
    const team = pack.states[1].formations!.find(formation => formation.i === teamId)!;
    const memberIds = [...team.characterIds!];
    // A battered team (1% of each block) against three hundred companies.
    for (const block of teamRegiment(teamId).units!) block.hp = 0.01;

    BattleScreen.openFormations(1, fleetId, 2, enemyFormationId);
    document.querySelector<HTMLElement>("#battleAutoResolve")!.click();
    document.querySelector<HTMLElement>("#battleApply")!.click();

    const survivors = (teamRegiment(teamId).units ?? []).filter(block => block.hp > 0).length;
    const fallen = memberIds.length - survivors;
    expect(fallen).toBeGreaterThan(0);
    const injured = memberIds.filter(id => (Characters.get(id)?.hero?.condition?.injuries.length ?? 0) > 0);
    expect(injured).toHaveLength(fallen);
    for (const id of injured) {
      const condition = Characters.get(id)!.hero!.condition!;
      expect(["wounded", "shaken"]).toContain(condition.injuries[0].kind);
      expect(condition.injuries[0].untilTick).toBe(2);
      expect(condition.downUntilTick).toBe(2);
    }
  });
});
