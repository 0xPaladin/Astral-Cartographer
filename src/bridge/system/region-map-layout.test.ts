import { describe, expect, it } from "vitest";
import { burgAt, layoutRegionMap, regionAt } from "@/bridge/system/region-map-layout";
import { generateRegionMap } from "@/model/system/region-generator";

const world = () =>
  generateRegionMap({
    bodyId: "layout-world",
    seed: "layout-seed",
    hi: 1,
    archetype: "terran",
    landAreaKm2: 148_940_000,
    detail: "standard",
    hydrographics: 60,
    population: 100_000,
    burgs: 12,
    cultures: [{ id: "culture-0" }, { id: "culture-1" }],
    states: [
      { id: "state-0", cultureId: "culture-0", share: 0.4 },
      { id: "state-1", cultureId: "culture-1", share: 0.3 }
    ]
  });

describe("layoutRegionMap", () => {
  it("lays out every region and burg deterministically", () => {
    const map = world();
    const first = layoutRegionMap(map);
    const second = layoutRegionMap(map);
    expect(second).toEqual(first);
    expect(first.polygons.size).toBe(map.regions.length);
    expect(first.centers.size).toBe(map.regions.length);
    expect(first.burgs.size).toBe(map.burgs.length);
    expect(first.width).toBe(620);
    expect(first.height).toBe(320);
    expect(first.spherePath).toContain("M");
  });

  it("finds each region at its own center and nothing outside the Natural Earth oval", () => {
    const map = world();
    const layout = layoutRegionMap(map);
    for (const region of map.regions) {
      const center = layout.centers.get(region.id)!;
      expect(regionAt(layout, center.x, center.y)).toBe(region.id);
    }
    // Corner (2, 2) is outside the Natural Earth oval.
    expect(regionAt(layout, 2, 2)).toBeUndefined();
    expect(regionAt(layout, -100, -100)).toBeUndefined();
    expect(regionAt(layout, 999, 999)).toBeUndefined();
  });

  it("finds a burg within its hit radius", () => {
    const map = world();
    const layout = layoutRegionMap(map);
    for (const burg of map.burgs) {
      const point = layout.burgs.get(burg.id)!;
      expect(burgAt(layout, point.x, point.y)).toBe(burg.id);
    }
    expect(burgAt(layout, 0, 0, 1)).toBeUndefined();
  });

  it("draws a single-region world as a disk-sized cell", () => {
    const map = generateRegionMap({
      bodyId: "one-region",
      seed: "one-region",
      hi: 5,
      archetype: "lunar",
      landAreaKm2: 5_000_000,
      detail: "sector",
      population: 10,
      burgs: 1,
      cultures: [{ id: "culture-0" }],
      states: []
    });
    const layout = layoutRegionMap(map, 200);
    expect(layout.polygons.size).toBe(1);
    expect(regionAt(layout, layout.width / 2, layout.height / 2)).toBe("region-0");
  });
});
