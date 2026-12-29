import { afterEach, describe, expect, it } from "vitest";
import { Options } from "@/model/options/options-model";
import {
  DEFAULT_POLITICAL_MODEL,
  DEFAULT_SECTOR_CURRENTS,
  getPoliticalModel,
  resolvePoliticalConfig,
  useSectorCurrents
} from "./political-model";

afterEach(() => {
  globalThis.options = Options.getDefaultOptions();
});

describe("political model resolution", () => {
  it("defaults to the standard model with sector currents on", () => {
    globalThis.options = Options.getDefaultOptions();
    expect(resolvePoliticalConfig()).toEqual({
      politicalModel: DEFAULT_POLITICAL_MODEL,
      sectorCurrents: DEFAULT_SECTOR_CURRENTS
    });
    expect(getPoliticalModel()).toBe("standard");
    expect(useSectorCurrents()).toBe(true);
  });

  it("reads the saved map options", () => {
    globalThis.options = Options.getDefaultOptions();
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;

    expect(resolvePoliticalConfig()).toEqual({ politicalModel: "sector", sectorCurrents: false });
    expect(getPoliticalModel()).toBe("sector");
    expect(useSectorCurrents()).toBe(false);
  });

  it("lets explicit pipeline context override the map options", () => {
    globalThis.options = Options.getDefaultOptions();
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = false;

    expect(resolvePoliticalConfig({ politicalModel: "standard", sectorCurrents: true })).toEqual({
      politicalModel: "standard",
      sectorCurrents: true
    });
  });

  it("falls back to defaults when an old map lacks the fields", () => {
    globalThis.options = Options.getDefaultOptions();
    delete (options.map as Partial<typeof options.map>).politicalModel;
    delete (options.map as Partial<typeof options.map>).sectorCurrents;

    expect(resolvePoliticalConfig()).toEqual({
      politicalModel: DEFAULT_POLITICAL_MODEL,
      sectorCurrents: DEFAULT_SECTOR_CURRENTS
    });
  });
});
