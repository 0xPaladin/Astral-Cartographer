import { describe, expect, it } from "vitest";
import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { GOODS_DATA } from "@/data/goods";
import {
  isRegionGoodForRegime,
  normalizeRegionRegime,
  REGION_GOODS,
  REGION_GOODS_BY_REGIME,
  regionGood,
  regionGoodIdsForRegime,
  regionGoodsForRegime,
  surfaceGoodNameFor
} from "@/model/system/region-goods";

const SURFACE_NAMES = new Set([...GOODS_DATA, ...ASTRAL_GOODS_DATA].map(good => good.name));

describe("region goods catalog", () => {
  it("has unique ids and a stable order", () => {
    const ids = REGION_GOODS.map(good => good.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(regionGoodIdsForRegime("auto")).toEqual(regionGoodIdsForRegime("sectorColony"));
    expect(regionGoodsForRegime("swordAndPlanet").map(good => good.id)).toEqual(
      regionGoodsForRegime("swordAndPlanet").map(good => good.id)
    );
  });

  it("gives every regime a useful catalog", () => {
    for (const regime of ["sectorColony", "nearFuture", "swordAndPlanet", "shattered"] as const) {
      expect(REGION_GOODS_BY_REGIME[regime].length).toBeGreaterThanOrEqual(6);
    }
  });

  it("varies the catalog by regime", () => {
    const sword = new Set(regionGoodIdsForRegime("swordAndPlanet"));
    const future = new Set(regionGoodIdsForRegime("nearFuture"));
    const remnant = new Set(regionGoodIdsForRegime("shattered"));
    expect(sword.has("electronics")).toBe(false);
    expect(sword.has("scrap")).toBe(false);
    expect(future.has("electronics")).toBe(true);
    expect(future.has("clothing")).toBe(true);
    expect(remnant.has("scrap")).toBe(true);
    expect(remnant.has("electronics")).toBe(false);
  });

  it("maps every catalog entry to a surface good name", () => {
    for (const good of REGION_GOODS) {
      expect(SURFACE_NAMES.has(good.surfaceName)).toBe(true);
      expect(good.value).toBeGreaterThan(0);
      expect(good.icon).not.toBe("");
    }
  });

  it("resolves ids, regimes and custom fallbacks", () => {
    expect(regionGood("grain")?.surfaceName).toBe("Grain");
    expect(surfaceGoodNameFor("grain")).toBe("Grain");
    expect(surfaceGoodNameFor("not-a-good")).toBeUndefined();
    expect(normalizeRegionRegime("auto")).toBe("sectorColony");
    expect(normalizeRegionRegime("swordAndPlanet")).toBe("swordAndPlanet");
    expect(isRegionGoodForRegime("grain", "swordAndPlanet")).toBe(true);
    expect(isRegionGoodForRegime("grain", "nearFuture")).toBe(false);
  });
});
