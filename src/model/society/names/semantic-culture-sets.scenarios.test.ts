import { beforeAll, describe, expect, it } from "vitest";
import { CULTURE_SETS } from "@/data/culture-sets";
import { generateMap, living } from "@/model/real-map.testing";
import { NameBases } from "./name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

describe.each(Object.keys(CULTURE_SETS))("semantic names in the %s set", set => {
  it("names every burg, state and river with a meaning", async () => {
    options.generation.cultures.set = set;
    await generateMap({ seed: `semantic-${set}`, points: 1000 });

    const burgs = living(pack.burgs);
    expect(burgs.length).toBeGreaterThan(0);
    expect(burgs.every(burg => burg.name && burg.meaning)).toBe(true);
    expect(living(pack.states).every(state => state.name && state.meaning)).toBe(true);
    expect(pack.rivers.every(river => river.name && river.meaning)).toBe(true);
    expect(new Set(burgs.map(burg => burg.name)).size).toBe(burgs.length);
  });
});
