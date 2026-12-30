import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Options } from "@/model/options/options-model";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { States } from "@/model/political/states-generator";
import { generateMap, living } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

beforeEach(() => {
  globalThis.options = Options.getDefaultOptions();
});

function configureSector(): void {
  options.map.population.skyBurgs = false;
  options.map.population.underdarkBurgs = false;
  options.map.population.underwaterBurgs = false;
  options.map.population.titanBurgs = false;
  options.map.population.hordeBurgs = false;
}

function linePack({
  heights,
  states
}: {
  heights: number[];
  states: { i: number; capitalCell: number; expansionism: number }[];
}) {
  const count = heights.length;
  const cells = {
    i: heights.map((_, i) => i),
    h: heights,
    state: new Uint16Array(count),
    culture: heights.map(() => 1),
    s: heights.map(() => 10),
    pop: heights.map(() => 10),
    biome: heights.map(() => 2),
    f: heights.map(() => 0),
    c: heights.map((_, i) => [i - 1, i + 1].filter(next => next >= 0 && next < count)),
    b: heights.map((_, i) => (i === 0 || i === count - 1 ? 1 : 0)),
    r: heights.map(() => 0),
    fl: heights.map(() => 0),
    t: heights.map(() => -1),
    burg: heights.map(() => 0)
  };
  const packStates = [
    { i: 0 },
    ...states.map(({ i, capitalCell, expansionism }) => ({
      i,
      capital: i,
      center: capitalCell,
      culture: 1,
      type: "Generic",
      expansionism
    }))
  ];
  const burgs = [
    { i: 0 },
    ...states.map(({ i, capitalCell }) => ({
      i,
      cell: capitalCell,
      x: capitalCell,
      y: 0,
      capital: 1,
      state: i
    }))
  ];
  for (const { i, capitalCell } of states) cells.burg[capitalCell] = i;
  globalThis.pack = {
    cells,
    states: packStates,
    burgs,
    cultures: [{ i: 0 }, { i: 1, center: 0, type: "Generic" }],
    features: [{ type: "island" }],
    biomes: Array.from({ length: 13 }, (_, index) => ({ cost: index + 1 })),
    zones: []
  } as unknown as typeof pack;
}

describe("sector state expansion", () => {
  it("lets higher expansionism claim more cells and win the frontier sooner", () => {
    options.generation.states.growthRate = 2;
    options.generation.states.freeBurgs = 0;
    options.generation.premise = {};
    linePack({
      heights: Array.from({ length: 11 }, () => 30),
      states: [
        { i: 1, capitalCell: 0, expansionism: 4 },
        { i: 2, capitalCell: 10, expansionism: 1 }
      ]
    });

    States.expandStates({ politicalModel: "sector", sectorCurrents: false });

    const owned = (id: number) => Array.from(pack.cells.state).filter(state => state === id).length;
    expect(owned(1)).toBeGreaterThan(owned(2));
    expect(pack.cells.state[0]).toBe(1);
    expect(pack.cells.state[10]).toBe(2);
  });

  it("crosses void at a fixed cost without claiming it", () => {
    options.generation.states.growthRate = 100;
    options.generation.states.freeBurgs = 0;
    options.generation.premise = {};
    linePack({
      heights: [30, 30, 10, 30, 30],
      states: [{ i: 1, capitalCell: 0, expansionism: 10 }]
    });

    States.expandStates({ politicalModel: "sector", sectorCurrents: false });

    expect(pack.cells.state[2]).toBe(0);
    expect(Array.from(pack.cells.state)).toEqual([1, 1, 0, 1, 1]);
  });

  it("uses hyperspace currents for expansion only when the option is on", () => {
    options.generation.states.growthRate = 5;
    options.generation.states.freeBurgs = 0;
    options.generation.premise = {};
    const run = (sectorCurrents: boolean) => {
      linePack({
        heights: [30, 30, 30, 30, 30],
        states: [{ i: 1, capitalCell: 0, expansionism: 1 }]
      });
      pack.cells.r = Uint16Array.from([0, 1, 1, 0, 0]);
      pack.cells.fl = Float32Array.from([0, 100, 100, 0, 0]);
      States.expandStates({ politicalModel: "sector", sectorCurrents });
      return Array.from(pack.cells.state);
    };

    expect(run(false)).toEqual([1, 1, 0, 0, 0]);
    expect(run(true)).toEqual([1, 1, 1, 0, 0]);
  });

  it("treats zero expansionism safely", () => {
    options.generation.states.growthRate = 1;
    options.generation.states.freeBurgs = 0;
    options.generation.premise = {};
    linePack({
      heights: [30, 30, 30],
      states: [{ i: 1, capitalCell: 0, expansionism: 0 }]
    });

    expect(() => States.expandStates({ politicalModel: "sector", sectorCurrents: false })).not.toThrow();
    expect(pack.cells.state[0]).toBe(1);
  });
});

describe("sector state generation on real maps", () => {
  it("uses the saved sector model on recalculation and leaves void unclaimed", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 6;
    options.generation.states.limit = 8;
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;
    await generateMap({ seed: "sector-state-map", template: "continents", points: 1000 });

    expect(living(pack.states).length).toBeGreaterThan(1);
    for (const cell of pack.cells.i) if (pack.cells.h[cell] < 20) expect(pack.cells.state[cell]).toBe(0);

    const sectorCells = Array.from(pack.cells.state);
    options.map.politicalModel = "standard";
    States.recalculate();
    const standardCells = Array.from(pack.cells.state);
    expect(standardCells).not.toEqual(sectorCells);

    options.map.politicalModel = "sector";
    States.recalculate();
    expect(Array.from(pack.cells.state)).toEqual(sectorCells);

    const regenerated = States.regenerate();
    expect(regenerated.error).toBeUndefined();
    expect(living(pack.states).length).toBeGreaterThan(1);
    for (const cell of pack.cells.i) if (pack.cells.h[cell] < 20) expect(pack.cells.state[cell]).toBe(0);
  });

  it("composes with culture and dominant-power premises in sector mode", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 6;
    options.generation.states.limit = 4;
    options.generation.premise = { oneCulturePerEmpire: true, oneEmpirePerCulture: true };
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;
    await generateMap({ seed: "sector-premise-culture", template: "continents", points: 1000 });

    const surfaceBurgsOf = (cultureId: number) =>
      living(pack.burgs).filter(burg => burg.culture === cultureId && isSurfaceBurg(burg)).length;
    const cultures = living(pack.cultures);
    for (const culture of cultures) {
      expect(living(pack.states).filter(state => state.culture === culture.i)).toHaveLength(
        surfaceBurgsOf(culture.i) > 0 ? 1 : 0
      );
    }
    for (const cell of pack.cells.i) {
      if (pack.cells.h[cell] < 20 || !pack.cells.state[cell]) continue;
      expect(pack.cells.culture[cell]).toBe(pack.states[pack.cells.state[cell]].culture);
    }

    globalThis.options = Options.getDefaultOptions();
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.states.limit = 10;
    options.generation.premise = { dominantPower: { share: 0.35 } };
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;
    await generateMap({ seed: "sector-premise-dominant", template: "continents", points: 1000 });

    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20).length;
    const largest = Math.max(
      ...living(pack.states).map(
        state =>
          pack.cells.i.filter(cell => pack.cells.h[cell] >= 20 && pack.cells.state[cell] === state.i).length / land
      )
    );
    expect(largest).toBeGreaterThanOrEqual(0.3);
    expect(largest).toBeLessThanOrEqual(0.4);
  });
});
