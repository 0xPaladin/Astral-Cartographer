// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createDefaultOrogenSpec } from "../orogen-spec";
import { parseSectorFile } from "./sector-file";
import { engineVersions, worldFingerprint } from "./world-recipe";

const spec = createDefaultOrogenSpec("Sector-1");
const recipe = {
  bodyId: "planet-0",
  surface: { kind: "orogen" as const, spec },
  civSeed: "civ-1",
  civ: {
    cultures: 12,
    states: 20,
    religions: 7,
    cultureSet: "world",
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
  hash: worldFingerprint({ world: { kind: "orogen", spec } as never, civSeed: "civ-1" })
};

const valid = {
  schemaVersion: 1 as const,
  exportedAt: "2026-12-03T00:00:00.000Z",
  system: {
    systemSeed: "Sector-1",
    activeBodyId: "planet-0",
    homeworld: { bodyId: "planet-0", surface: recipe.surface },
    worlds: [recipe],
    pinned: ["planet-0"]
  },
  worlds: [
    {
      bodyId: "planet-0",
      name: "Home",
      surface: recipe.surface,
      hash: recipe.hash,
      map: "__ASTRAL_OROGEN_V1__:{}\n1|seed"
    }
  ]
};

describe("sector files", () => {
  it("parses a well-formed sector", () => {
    expect(parseSectorFile(JSON.stringify(valid))).toEqual(valid);
  });

  it("rejects newer schemas and missing chunks data", () => {
    expect(() => parseSectorFile(JSON.stringify({ ...valid, schemaVersion: 2 }))).toThrow();
    expect(() => parseSectorFile(JSON.stringify({ ...valid, worlds: [{ bodyId: "planet-0" }] }))).toThrow();
    expect(() => parseSectorFile(JSON.stringify({ ...valid, system: { systemSeed: "x" } }))).toThrow();
  });

  it("rejects two snapshots of one body", () => {
    expect(() => parseSectorFile(JSON.stringify({ ...valid, worlds: [valid.worlds[0], valid.worlds[0]] }))).toThrow();
  });
});
