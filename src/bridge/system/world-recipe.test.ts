import { describe, expect, it } from "vitest";
import { createDefaultOrogenSpec, type OrogenWorldData } from "../orogen-spec";
import { engineVersions, WorldRecipeSchema, worldFingerprint } from "./world-recipe";

const fakeWorld = (seed: string): OrogenWorldData =>
  ({ kind: "orogen", spec: createDefaultOrogenSpec(seed), antimeridianLon: 0 }) as OrogenWorldData;

const fakePack = (population: number[], state: number[]) =>
  ({
    cells: { pop: population, state, culture: [1, 1], province: [0, 1], religion: [1, 1] },
    burgs: [undefined, { i: 1, name: "Haven", population: 12, state: 1, culture: 1, capital: 1 }],
    states: [undefined, { i: 1, name: "Reach", fullName: "The Reach", color: "#abc", form: "Monarchy" }],
    cultures: [undefined, { i: 1, name: "Hillfolk", base: 1, color: "#def" }],
    markers: []
  }) as never;

const baseRecipe = {
  bodyId: "planet-2",
  surface: { kind: "orogen" as const, spec: createDefaultOrogenSpec("Recipe-3") },
  civSeed: "civ-3",
  civ: {
    cultures: 12,
    states: 20,
    religions: 7,
    cultureSet: "world",
    setting: "fantasy",
    premise: {},
    density: 5,
    freeBurgs: 0,
    provincesRatio: 20,
    sizeVariety: 4,
    burgs: 1000,
    realmSkyBurgs: false,
    realmUnderdarkBurgs: false,
    realmUnderwaterBurgs: false,
    realmTitanBurgs: false,
    realmHordeBurgs: false,
    wanderers: 2,
    livingWorld: false
  },
  engine: engineVersions(),
  hash: worldFingerprint({ world: fakeWorld("Recipe-3"), civSeed: "civ-3" })
};

describe("world recipes", () => {
  it("names an engine version for every generator the rebuild depends on", () => {
    const engine = engineVersions();
    expect(engine.map).toBeGreaterThanOrEqual(1);
    expect(engine.orogen).toBeGreaterThanOrEqual(1);
    expect(engine.skin).toBeGreaterThanOrEqual(1);
  });

  it("fingerprints a world deterministically and notices authored changes", () => {
    const world = fakeWorld("Recipe-1");
    const pack = fakePack([10, 20, 30], [1, 1, 1]);
    const base = worldFingerprint({ world, civSeed: "civ-1", pack });
    expect(base).toMatch(/^[0-9a-f]+$/);
    expect(worldFingerprint({ world, civSeed: "civ-1", pack })).toBe(base);

    // A different civ seed or an edited cell is a different world.
    expect(worldFingerprint({ world, civSeed: "civ-2", pack })).not.toBe(base);
    expect(worldFingerprint({ world, civSeed: "civ-1", pack: fakePack([10, 20, 31], [1, 1, 1]) })).not.toBe(base);
    expect(worldFingerprint({ world, civSeed: "civ-1", pack: fakePack([10, 20, 30], [1, 2, 1]) })).not.toBe(base);
  });

  it("tolerates the bare globals a test harness leaves behind", () => {
    expect(worldFingerprint({ world: fakeWorld("Recipe-2"), civSeed: "civ" })).toMatch(/^[0-9a-f]+$/);
  });

  it("round-trips a recipe through the record schema", () => {
    const recipe = baseRecipe;
    expect(WorldRecipeSchema.parse(recipe)).toEqual(recipe);
    const withJournal = {
      ...recipe,
      journal: [{ model: "Biomes" as const, method: "rename", args: [1, "Jungle"] }],
      unjournaled: false
    };
    expect(WorldRecipeSchema.parse(withJournal)).toEqual(withJournal);
    const withSettings = {
      ...recipe,
      generation: { states: { growthRate: 1 }, cultures: { growthRate: 1 } },
      settings: { units: { population: { scale: 1000 } } }
    };
    expect(WorldRecipeSchema.parse(withSettings)).toEqual(withSettings);
  });

  it("carries the premise rules and defaults them for old recipes", () => {
    const rules = { oneCulturePerEmpire: true, atWar: { share: 0 } };
    const withPremise = { ...baseRecipe, civ: { ...baseRecipe.civ, premise: rules } };
    expect(WorldRecipeSchema.parse(withPremise).civ.premise).toEqual(rules);

    const legacyCiv: Record<string, unknown> = { ...baseRecipe.civ };
    delete legacyCiv.premise;
    expect(WorldRecipeSchema.parse({ ...baseRecipe, civ: legacyCiv }).civ.premise).toEqual({});
  });
});
