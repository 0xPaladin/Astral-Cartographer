import { beforeAll, describe, expect, it } from "vitest";
import { isSurfaceBurg } from "@/model/political/burgs-generator";
import { generateMap, living } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

const surfaceBurgsOf = (cultureId: number): number =>
  living(pack.burgs).filter(burg => burg.culture === cultureId && isSurfaceBurg(burg)).length;

/** The sector shell generates no realm burgs; the harness defaults would seat extra realm states */
function configureSector(): void {
  options.map.population.skyBurgs = false;
  options.map.population.underdarkBurgs = false;
  options.map.population.underwaterBurgs = false;
  options.map.population.titanBurgs = false;
  options.map.population.hordeBurgs = false;
}

describe("premise culture rules", () => {
  it("seats one empire per culture and keeps every empire to its own culture", { timeout: 120_000 }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 10;
    options.generation.states.limit = 4; // fewer than the cultures: the rule seats one per culture anyway
    options.generation.premise = { oneCulturePerEmpire: true, oneEmpirePerCulture: true };
    await generateMap({ seed: "premise-empires", points: 1000 });

    const states = living(pack.states);
    const cultures = living(pack.cultures);
    for (const culture of cultures) {
      const seated = states.filter(state => state.culture === culture.i);
      expect(seated).toHaveLength(surfaceBurgsOf(culture.i) > 0 ? 1 : 0);
    }
    expect(states).toHaveLength(cultures.filter(culture => surfaceBurgsOf(culture.i) > 0).length);

    for (const cell of pack.cells.i) {
      if (pack.cells.h[cell] < 20 || !pack.cells.state[cell]) continue;
      expect(pack.cells.culture[cell]).toBe(pack.states[pack.cells.state[cell]].culture);
    }
  });

  it("keeps each empire to one culture even when a culture may seat several empires", {
    timeout: 120_000
  }, async () => {
    configureSector();
    options.generation.cultures.set = "astralTrek";
    options.generation.cultures.limit = 6;
    options.generation.states.limit = 16;
    options.generation.premise = { oneCulturePerEmpire: true };
    await generateMap({ seed: "premise-homogeneous", points: 1000 });

    const states = living(pack.states);
    expect(states.length).toBeGreaterThan(0);
    for (const state of states) {
      const cells = pack.cells.i.filter(cell => pack.cells.state[cell] === state.i && pack.cells.h[cell] >= 20);
      expect(cells.every(cell => pack.cells.culture[cell] === state.culture)).toBe(true);
    }
  });
});
