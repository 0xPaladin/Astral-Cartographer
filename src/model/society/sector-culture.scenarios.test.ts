import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Options } from "@/model/options/options-model";
import { generateMap } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";
import { Cultures } from "./cultures-generator";

beforeAll(async () => {
  await NameBases.loadAll();
});

beforeEach(() => {
  globalThis.options = Options.getDefaultOptions();
});

function cultureLinePack({
  heights,
  populations,
  cultures
}: {
  heights: number[];
  populations: number[];
  cultures: { i: number; center: number; expansionism: number }[];
}) {
  const count = heights.length;
  const cells = {
    i: heights.map((_, i) => i),
    h: heights,
    pop: populations,
    s: populations,
    biome: heights.map(() => 2),
    f: heights.map(() => 0),
    area: heights.map(() => 1),
    r: heights.map(() => 0),
    fl: heights.map(() => 0),
    t: heights.map(() => -1),
    c: heights.map((_, i) => [i - 1, i + 1].filter(next => next >= 0 && next < count)),
    culture: new Uint16Array(count)
  };
  globalThis.pack = {
    cells,
    cultures: [
      { i: 0, name: "Wildlands", type: "Generic" },
      ...cultures.map(({ i, center, expansionism }) => ({
        i,
        center,
        type: "Generic",
        expansionism
      }))
    ],
    features: [{ type: "island" }],
    biomes: Array.from({ length: 13 }, (_, index) => ({ cost: index + 1 }))
  } as unknown as typeof pack;
  return cells;
}

describe("sector culture expansion", () => {
  it("lets higher expansionism claim more cells", () => {
    options.generation.cultures.growthRate = 1;
    cultureLinePack({
      heights: Array.from({ length: 11 }, () => 30),
      populations: Array.from({ length: 11 }, () => 1),
      cultures: [
        { i: 1, center: 0, expansionism: 4 },
        { i: 2, center: 10, expansionism: 1 }
      ]
    });

    Cultures.expand({ politicalModel: "sector", sectorCurrents: false });

    const owned = (id: number) => Array.from(pack.cells.culture).filter(culture => culture === id).length;
    expect(owned(1)).toBeGreaterThan(owned(2));
    expect(pack.cells.culture[0]).toBe(1);
    expect(pack.cells.culture[10]).toBe(2);
  });

  it("crosses void at fixed cost and never assigns void or unpopulated cells", () => {
    options.generation.cultures.growthRate = 100;
    cultureLinePack({
      heights: [30, 30, 10, 30, 30],
      populations: [1, 1, 0, 1, 1],
      cultures: [{ i: 1, center: 0, expansionism: 10 }]
    });

    Cultures.expand({ politicalModel: "sector", sectorCurrents: false });

    expect(Array.from(pack.cells.culture)).toEqual([1, 1, 0, 1, 1]);
  });

  it("uses hyperspace currents only when the option is on", () => {
    options.generation.cultures.growthRate = 5;
    const run = (sectorCurrents: boolean) => {
      cultureLinePack({
        heights: [30, 30, 30, 30, 30],
        populations: [1, 1, 1, 1, 1],
        cultures: [{ i: 1, center: 0, expansionism: 1 }]
      });
      pack.cells.r = Uint16Array.from([0, 1, 1, 0, 0]);
      pack.cells.fl = Float32Array.from([0, 100, 100, 0, 0]);
      Cultures.expand({ politicalModel: "sector", sectorCurrents });
      return Array.from(pack.cells.culture);
    };

    expect(run(false)).toEqual([1, 1, 0, 0, 0]);
    expect(run(true)).toEqual([1, 1, 1, 0, 0]);
  });

  it("treats zero expansionism safely", () => {
    options.generation.cultures.growthRate = 1;
    cultureLinePack({
      heights: [30, 30, 30],
      populations: [1, 1, 1],
      cultures: [{ i: 1, center: 0, expansionism: 0 }]
    });

    expect(() => Cultures.expand({ politicalModel: "sector", sectorCurrents: false })).not.toThrow();
    expect(pack.cells.culture[0]).toBe(1);
  });
});

describe("sector culture generation on real maps", () => {
  it("keeps culture cells on populated land and recalculates with the saved model", { timeout: 120_000 }, async () => {
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 5;
    options.generation.states.limit = 8;
    options.map.population.skyBurgs = false;
    options.map.population.underdarkBurgs = false;
    options.map.population.underwaterBurgs = false;
    options.map.population.titanBurgs = false;
    options.map.population.hordeBurgs = false;
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;
    await generateMap({ seed: "sector-culture-map", template: "continents", points: 1000 });

    const centers = pack.cultures.filter(culture => culture.i).map(culture => culture.center);
    expect(new Set(centers).size).toBe(centers.length);
    for (const cell of pack.cells.i) {
      if (!pack.cells.culture[cell]) continue;
      expect(pack.cells.h[cell]).toBeGreaterThanOrEqual(20);
      expect(pack.cells.pop[cell]).toBeGreaterThan(0);
    }

    const sectorCells = Array.from(pack.cells.culture);
    options.map.politicalModel = "standard";
    Cultures.recalculate();
    expect(Array.from(pack.cells.culture)).not.toEqual(sectorCells);

    options.map.politicalModel = "sector";
    Cultures.recalculate();
    expect(Array.from(pack.cells.culture)).toEqual(sectorCells);

    Cultures.regenerate();
    for (const cell of pack.cells.i) {
      if (!pack.cells.culture[cell]) continue;
      expect(pack.cells.h[cell]).toBeGreaterThanOrEqual(20);
      expect(pack.cells.pop[cell]).toBeGreaterThan(0);
    }
  });
});
