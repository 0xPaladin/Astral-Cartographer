import { beforeEach, describe, expect, it } from "vitest";
import {
  type Formation,
  formationComponentIds,
  formationTokens,
  formationTroops,
  planStateTheaters,
  setFormationHomeport,
  stationFormation,
  surveyState,
  surveyStateSystems,
  topLevelFormations,
  writeStateTheaters
} from "./astral-forces";

/** A 16-cell hyperlane chain: cells 1–14 are the state's systems, 0 and 15 are neighbours. */
function setupPack({ routes = true }: { routes?: boolean } = {}) {
  const cells = 16;
  const chain: Record<number, Record<number, number>> = {};
  if (routes) {
    for (let cell = 0; cell < cells; cell++) {
      chain[cell] = {};
      if (cell > 0) chain[cell][cell - 1] = 1;
      if (cell < cells - 1) chain[cell][cell + 1] = 1;
    }
  }

  const burgs: unknown[] = [0];
  for (let id = 1; id <= 14; id++) {
    burgs.push({
      i: id,
      cell: id,
      x: id * 10,
      y: 10,
      state: 1,
      population: id === 7 ? 80 : id === 14 ? 40 : 10 + id * 2,
      capital: id === 7 ? 1 : 0,
      port: id === 14 ? 1 : 0,
      removed: false
    });
  }

  globalThis.pack = {
    cells: {
      c: Array.from({ length: cells }, (_, cell) => {
        const neighbors: number[] = [];
        if (cell > 0) neighbors.push(cell - 1);
        if (cell < cells - 1) neighbors.push(cell + 1);
        return neighbors;
      }),
      state: new Uint16Array([2, ...Array(14).fill(1), 3]),
      province: new Uint16Array([0, ...Array.from({ length: 14 }, (_, index) => Math.floor(index / 4) + 1), 0]),
      development: new Uint8Array([
        0,
        ...Array.from({ length: 14 }, (_, index) => (index + 1 === 7 ? 95 : Math.min(100, 20 + (index + 1) * 5))),
        0
      ]),
      routes: chain
    },
    burgs,
    states: [
      { i: 0, name: "Neutrals" },
      { i: 1, name: "Test", capital: 7, alert: 10, neighbors: [2, 3], diplomacy: ["x", "x", "x"] },
      { i: 2, name: "Rim", capital: 0, alert: 2 },
      { i: 3, name: "Far", capital: 0, alert: 2 }
    ]
  } as unknown as typeof pack;
}

describe("Astral force survey and theaters", () => {
  beforeEach(() => setupPack());

  it("scores every living system for value, threat and command", () => {
    const systems = surveyStateSystems(1);
    expect(systems.map(system => system.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);

    const capital = systems.find(system => system.id === 7)!;
    const port = systems.find(system => system.id === 14)!;
    const rim = systems.find(system => system.id === 1)!;
    const interior = systems.find(system => system.id === 2)!;

    expect(capital.capital).toBe(true);
    expect(port.port).toBe(true);
    expect(rim.border).toBe(true);
    expect(port.border).toBe(true);
    expect(capital.border).toBe(false);

    expect(rim.threat).toBeGreaterThan(capital.threat);
    expect(capital.value).toBeGreaterThan(interior.value);
    expect(capital.command).toBeGreaterThan(interior.command);
  });

  it("partitions every system exactly once into commanded theaters", () => {
    const theaters = planStateTheaters(1);
    const assigned = theaters.flatMap(theater => theater.systemIds).sort((a, b) => a - b);

    expect(theaters.length).toBe(3);
    expect(assigned).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(new Set(assigned).size).toBe(assigned.length);
    for (const theater of theaters) {
      expect(theater.state).toBe(1);
      expect(theater.systemIds).toContain(theater.hqSystem);
      expect(theater.fleetIds).toEqual([]);
      expect(theater.armyIds).toEqual([]);
      expect(theater.name).toBe(`Test Theater ${theater.i + 1}`);
    }
    expect(theaters.some(theater => theater.systemIds.includes(7))).toBe(true);
  });

  it("is deterministic and writes the commands onto the state", () => {
    const theaters = planStateTheaters(1);
    expect(planStateTheaters(1)).toEqual(theaters);
    expect(writeStateTheaters(1)).toEqual(theaters);
    expect(pack.states[1].theaters).toEqual(theaters);
  });

  it("reuses a survey's distances for the theater plan", () => {
    const survey = surveyState(1)!;
    expect(survey.systems).toEqual(surveyStateSystems(1));
    expect(planStateTheaters(1, survey)).toEqual(planStateTheaters(1));
  });

  it("falls back to distances when the hyperlane graph is disconnected", () => {
    setupPack({ routes: false });
    const theaters = planStateTheaters(1);
    expect(theaters.length).toBe(3);
    expect(theaters.flatMap(theater => theater.systemIds)).toHaveLength(14);
  });

  it("returns nothing for a state without systems", () => {
    expect(surveyStateSystems(2)).toEqual([]);
    expect(planStateTheaters(2)).toEqual([]);
  });

  it("turns top-level fleets and armies into map tokens, not garrisons", () => {
    const formations: Formation[] = [
      {
        i: 0,
        state: 1,
        theater: 0,
        echelon: "fleet",
        role: "frontier",
        name: "1st Test Fleet",
        icon: "glyph-a",
        homeSystem: 7,
        stationSystem: 7,
        regimentIds: [],
        childIds: [1],
        readiness: 1
      },
      {
        i: 1,
        state: 1,
        theater: 0,
        parent: 0,
        echelon: "taskForce",
        role: "strike",
        name: "1st Carrier Task Force",
        icon: "glyph-b",
        homeSystem: 7,
        stationSystem: 7,
        regimentIds: [5],
        childIds: [],
        readiness: 1
      },
      {
        i: 2,
        state: 1,
        theater: 0,
        echelon: "army",
        role: "frontier",
        name: "1st Test Army",
        icon: "glyph-c",
        homeSystem: 7,
        stationSystem: 7,
        regimentIds: [6],
        childIds: [],
        readiness: 1
      },
      {
        i: 3,
        state: 1,
        theater: 0,
        echelon: "garrison",
        role: "garrison",
        name: "Test Garrison Command",
        icon: "glyph-d",
        homeSystem: 7,
        stationSystem: 7,
        regimentIds: [7],
        childIds: [],
        readiness: 1
      }
    ];
    const military = [
      { i: 5, a: 100, x: 70, y: 10 },
      { i: 6, a: 200, x: 70, y: 10 },
      { i: 7, a: 50, x: 70, y: 10 }
    ];

    expect(topLevelFormations({ formations }).map(formation => formation.i)).toEqual([0, 2]);
    expect(formationComponentIds(formations[0], formations)).toEqual([5]);
    expect(formationTroops(formations[0], formations, military)).toBe(100);
    expect(formationTroops(formations[2], formations, military)).toBe(200);

    const tokens = formationTokens({ i: 1, formations, military });
    expect(tokens.map(token => token.i)).toEqual([0, 2]);
    expect(tokens[0].a).toBe(100);
    expect(tokens[1].a).toBe(200);
    expect(tokens[0].n).toBe(1);
    expect(tokens[1].n).toBe(0);
    expect(tokens.every(token => token.formation)).toBe(true);
  });

  it("moves a formation and its descendants to a new station, and its homeport follows when at home", () => {
    const state = pack.states[1] as unknown as {
      formations: Formation[];
      military: { i: number; a: number; n: number; cell: number; x: number; y: number; bx: number; by: number }[];
    };
    state.formations = [
      {
        i: 0,
        state: 1,
        theater: 0,
        echelon: "fleet",
        role: "frontier",
        name: "1st Fleet",
        icon: "x",
        homeSystem: 14,
        stationSystem: 14,
        regimentIds: [],
        childIds: [1],
        readiness: 1,
        posture: "home"
      },
      {
        i: 1,
        state: 1,
        theater: 0,
        parent: 0,
        echelon: "taskForce",
        role: "strike",
        name: "Strike Task Force",
        icon: "x",
        homeSystem: 14,
        stationSystem: 14,
        regimentIds: [1],
        childIds: [],
        readiness: 1
      }
    ];
    state.military = [{ i: 1, a: 100, n: 1, cell: 14, x: 140, y: 10, bx: 140, by: 10 }];

    stationFormation(1, 0, 7);
    expect(state.formations[0]!.stationSystem).toBe(7);
    expect(state.formations[1]!.stationSystem).toBe(7);
    expect(state.military[0]).toMatchObject({ cell: 7, x: 70, y: 10, bx: 70, by: 10 });
    expect(state.formations[0]!.posture).toBe("deployed");
    expect(state.formations[0]!.deploySystem).toBe(7);

    stationFormation(1, 0, 14);
    expect(state.formations[0]!.posture).toBe("home");
    expect(state.formations[0]!.deploySystem).toBeUndefined();

    setFormationHomeport(1, 0, 3);
    expect(state.formations[0]!.homeSystem).toBe(3);
    expect(state.formations[1]!.homeSystem).toBe(3);
    expect(state.formations[0]!.stationSystem).toBe(3);
    expect(state.military[0]!.cell).toBe(3);

    stationFormation(1, 0, 7);
    setFormationHomeport(1, 0, 5);
    expect(state.formations[0]!.homeSystem).toBe(5);
    expect(state.formations[1]!.homeSystem).toBe(5);
    expect(state.formations[0]!.stationSystem).toBe(7);
  });
});
