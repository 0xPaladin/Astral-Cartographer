import { beforeAll, describe, expect, it } from "vitest";
import { generateMap } from "@/model/real-map.testing";
import { NameBases } from "@/model/society/names/name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

describe("verdant sector shape", () => {
  it("paints every land cell temperate deciduous before cultures grow", { timeout: 120_000 }, async () => {
    options.generation.biome = "Temperate deciduous forest";
    await generateMap({ seed: "verdant-sector", template: "verdant", points: 1000 });

    const temperate = pack.biomes.find(biome => biome.name === "Temperate deciduous forest")!.i;
    const land = pack.cells.i.filter(cell => pack.cells.h[cell] >= 20);
    expect(land.length).toBeGreaterThan(0);
    expect(land.every(cell => pack.cells.biome[cell] === temperate)).toBe(true);
    expect(pack.cells.i.every(cell => pack.cells.h[cell] < 20 || pack.cells.biome[cell] === temperate)).toBe(true);
    expect(pack.cultures.some(culture => culture.i)).toBe(true);
    expect(pack.states.some(state => state.i)).toBe(true);
  });
});
