import { beforeAll, describe, expect, it } from "vitest";
import { BASE_ID_ALIASES, NAME_BASES, slugForLegacyId } from "@/data/name-bases/index";
import { NameBases } from "./name-bases";

beforeAll(async () => {
  await NameBases.loadAll();
});

describe("the name base catalogue", () => {
  it("lists and loads all 146 shipped bases", () => {
    expect(NAME_BASES).toHaveLength(146);
    expect(NameBases.loaded()).toHaveLength(146);
  });

  it("maps every pre-1.160 id to a shipped slug", () => {
    const slugs = new Set(NAME_BASES.map(({ id }) => id));
    expect(Object.keys(BASE_ID_ALIASES)).toHaveLength(103);
    expect(new Set(Object.keys(BASE_ID_ALIASES)).size).toBe(103);
    for (const slug of Object.values(BASE_ID_ALIASES)) expect(slugs.has(slug)).toBe(true);
    expect(BASE_ID_ALIASES.GERMA).toBe("german");
    expect(BASE_ID_ALIASES.TRKCO).toBe("trek-core");
    expect(slugForLegacyId("HALFL")).toBe("halfling");
    expect(slugForLegacyId("german")).toBe("german");
  });

  it("builds a classic base and an id of its own", () => {
    const base = NameBases.compose("custom", "Custom", [4, 8], ["Alpha", "Beta"], "l");
    expect(base.places.names).toEqual(["Alpha", "Beta"]);
    expect(base.rules).toHaveLength(1);
    expect(NameBases.uniqueId("Custom", ["custom"])).toBe("custom-2");
  });

  it("reads the rules and people of a base", () => {
    const base = NameBases.find("trek-core")!;
    expect(NameBases.rulesOf(base).length).toBeGreaterThan(0);
    expect(NameBases.peopleOf(base)).toBeDefined();
    expect(NameBases.watersOf(base)).toBeUndefined();
  });
});
