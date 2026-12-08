// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { optionsSchema } from "@/model/options/options-schema";
import { NameBases } from "@/model/society/names/name-bases";
import { migrateLegacyNameBases } from "./auto-update";

describe("legacy name-base migration", () => {
  beforeEach(() => {
    globalThis.pack = {
      cultures: [{ base: 0 }, { base: 1 }, { base: "TRKCO" }, { base: "english" }]
    } as unknown as typeof pack;
    (globalThis.options.map as unknown as { nameBases: unknown[] }).nameBases = [];
  });

  it("moves old rows into the catalogue and cultures to slugs", () => {
    const data: string[] = [];
    data[31] = [
      "GERMA|German|5|12|lt|0|",
      "CUSTM|Custom|5|9|ln|0|Alpha,Beta",
      "ENGLI|English|6|11||0|Nyberg,Altdorf"
    ].join("/");

    migrateLegacyNameBases(data);

    expect((pack.cultures as { base: string }[]).map(({ base }) => base)).toEqual([
      "german",
      "custom",
      "trek-core",
      "english"
    ]);
    expect(NameBases.stored().map(({ id }) => id)).toEqual(["custom", "english"]);
    expect(NameBases.stored().find(({ id }) => id === "custom")?.places.names).toEqual(["Alpha", "Beta"]);
    expect(NameBases.stored().find(({ id }) => id === "english")?.places.names).toEqual(["Nyberg", "Altdorf"]);
  });

  it("maps six-column rows by their old position", () => {
    const data: string[] = [];
    data[31] = ["German|5|12|lt|0|", "English|6|11||0|"].join("/");
    globalThis.pack = { cultures: [{ base: 0 }, { base: 1 }] } as unknown as typeof pack;

    migrateLegacyNameBases(data);

    expect((pack.cultures as { base: string }[]).map(({ base }) => base)).toEqual(["german", "english"]);
  });

  it("keeps an edited base in the map settings", () => {
    NameBases.add(NameBases.compose("custom", "Custom", [4, 8], ["Alpha", "Beta"]));
    const settings = JSON.parse(JSON.stringify(options));
    const parsed = optionsSchema.parse(settings);
    expect(parsed.map.nameBases).toMatchObject([
      { id: "custom", name: "Custom", places: { names: ["Alpha", "Beta"] } }
    ]);
  });
});
