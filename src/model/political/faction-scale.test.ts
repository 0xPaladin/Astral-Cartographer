import { describe, expect, it } from "vitest";
import { setAstralView } from "@/renderers/view-mode";
import {
  defaultFactionScale,
  FACTION_SCALES,
  FACTION_SECTOR_SCALE,
  FACTION_WORLD_SCALE,
  normalizeFactionScale
} from "./faction-scale";

describe("faction scale", () => {
  it("offers steps from a single branch to a galaxy", () => {
    expect(FACTION_SCALES).toEqual([1, 10, 100, 1000, 10000]);
    expect(FACTION_WORLD_SCALE).toBe(10);
    expect(FACTION_SECTOR_SCALE).toBe(1000);
  });

  it("normalizes stored values to a supported step", () => {
    expect(normalizeFactionScale("1000")).toBe(1000);
    expect(normalizeFactionScale(10000)).toBe(10000);
    expect(normalizeFactionScale(250)).toBeUndefined();
    expect(normalizeFactionScale(undefined)).toBeUndefined();
  });

  it("defaults to 10x on the world map and 1000x in Astral", () => {
    expect(defaultFactionScale()).toBe(10);
    setAstralView(true);
    try {
      expect(defaultFactionScale()).toBe(1000);
    } finally {
      setAstralView(false);
    }
  });
});
