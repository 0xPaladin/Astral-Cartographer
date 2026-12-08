import { beforeAll, describe, expect, it } from "vitest";
import { generateMap, living } from "@/model/real-map.testing";
import { Meanings } from "./meanings";
import { NameBases } from "./name-bases";
import { Sites } from "./sites";
import { Toponyms } from "./toponyms-generator";

beforeAll(async () => {
  await NameBases.loadAll();
  options.generation.cultures.set = "world";
  await generateMap({ seed: "semantic-names-sites", points: 2000 });
});

describe("semantic names on a real map", () => {
  it("reads a burg site without a DOM", () => {
    const burg = living(pack.burgs)[0];
    expect(Sites.read(burg, "town")).toBeTypeOf("object");
  });

  it("coins a burg name and renders its meaning", () => {
    const burg = living(pack.burgs)[0];
    const { name, meaning } = Toponyms.burg(burg, { baseId: "english", taken: new Set() });
    expect(name).toMatch(/^\p{Lu}/u);
    expect(Meanings.render(meaning, "english")).toBe(name);
  });

  it("gives every burg, state and river a meaning", () => {
    for (const burg of living(pack.burgs)) {
      expect(burg.name, `burg ${burg.i}`).toBeTruthy();
      expect(burg.meaning, `burg ${burg.i}`).toBeDefined();
    }
    for (const state of living(pack.states)) {
      expect(state.name, `state ${state.i}`).toBeTruthy();
      expect(state.meaning, `state ${state.i}`).toBeDefined();
    }
    for (const river of pack.rivers) {
      expect(river.name, `river ${river.i}`).toBeTruthy();
      expect(river.meaning, `river ${river.i}`).toBeDefined();
    }
  });

  it("repeats no burg name", () => {
    const names = living(pack.burgs).map(burg => burg.name);
    expect(names.length - new Set(names).size).toBe(0);
  });

  it("coins a land and a water name", () => {
    const capital = living(pack.burgs).find(burg => burg.capital) ?? living(pack.burgs)[0];
    const land = Toponyms.state(capital, capital.culture ?? 0, {
      baseId: "english",
      taken: new Set(),
      size: "small"
    });
    expect(land.name).toMatch(/^\p{Lu}/u);

    const river = pack.rivers.find(course => course.i && !course.lock);
    if (river) {
      const water = Toponyms.river(river, { baseId: "english", taken: new Set() });
      expect(water.name).toMatch(/^\p{Lu}/u);
    }
  });
});
