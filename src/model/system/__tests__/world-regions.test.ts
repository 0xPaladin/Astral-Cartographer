import { describe, expect, it } from "vitest";
import {
  buildRegionFoundation,
  burgCount,
  type OrogenRegionRaster,
  type RegionCountInput,
  regionCount,
  validateRegionMap
} from "@/model/system/world-regions";

const EARTH_LAND = 148_940_000;

const world = (overrides: Partial<RegionCountInput> = {}): RegionCountInput => ({
  hi: 1,
  archetype: "terran",
  landAreaKm2: EARTH_LAND,
  detail: "sector",
  ...overrides
});

describe("regionCount", () => {
  it("scales from HI, archetype, land and detail", () => {
    expect(regionCount(world())).toBe(12);
    expect(regionCount(world({ detail: "standard" }))).toBe(24);
    expect(regionCount(world({ detail: "authored" }))).toBe(43);
    expect(regionCount(world({ hi: 2, detail: "standard" }))).toBe(16);
    expect(regionCount(world({ hi: 3, detail: "standard" }))).toBe(8);
    expect(regionCount(world({ hi: 4, detail: "standard" }))).toBe(4);
  });

  it("gives airless rocks a hub or two and gas giants nothing", () => {
    expect(regionCount(world({ hi: 5 }))).toBe(1);
    expect(regionCount(world({ hi: 5, detail: "standard" }))).toBe(2);
    expect(regionCount(world({ hi: 6, detail: "authored" }))).toBe(0);
    expect(regionCount(world({ archetype: "gas_giant" }))).toBe(0);
  });

  it("clamps to detail bounds and uses archetype and land size", () => {
    expect(regionCount(world({ detail: "sector" }))).toBe(12);
    expect(regionCount(world({ archetype: "lunar", detail: "standard" }))).toBe(14); // round(24 × 0.6)
    expect(regionCount(world({ landAreaKm2: EARTH_LAND * 3, detail: "authored" }))).toBe(120); // clamped
    expect(regionCount(world({ landAreaKm2: 1_000_000, detail: "standard" }))).toBe(6); // small world, low base
  });
});

describe("burgCount", () => {
  it("uses the detail ratio and role, never more than one burg per region", () => {
    expect(burgCount(world({ role: "cradle" }))).toBe(9); // 12 × 0.6 × 1.2
    expect(burgCount(world({ role: "outpost" }))).toBe(1);
    expect(burgCount(world({ role: "ruins" }))).toBe(0);
    expect(burgCount(world({ hi: 5 }))).toBe(1); // one region, one burg at most
    expect(burgCount(world({ archetype: "gas_giant" }))).toBe(0);
  });
});

describe("buildRegionFoundation", () => {
  it("is deterministic, valid and complete for many seeds", () => {
    for (let seed = 0; seed < 100; seed++) {
      const input = {
        bodyId: "planet-1",
        seed: `region-${seed}`,
        hi: 1 + (seed % 4),
        archetype: "terran" as const,
        landAreaKm2: EARTH_LAND,
        detail: "sector" as const,
        hydrographics: 20 + (seed % 60)
      };
      const map = buildRegionFoundation(input);
      expect(map.regions).toHaveLength(regionCount(input));
      expect(validateRegionMap(map)).toEqual([]);
      expect(map.measured).toBe(false);
      expect(map.burgs).toEqual([]);
      expect(map.cultures).toEqual([]);
      expect(map.states).toEqual([]);
      expect(map.routes).toEqual([]);
    }
  });

  it("keeps the same map for the same seed and changes it for another", () => {
    const input = {
      bodyId: "planet-2",
      seed: "deterministic",
      hi: 1,
      archetype: "terran" as const,
      landAreaKm2: EARTH_LAND,
      detail: "authored" as const,
      hydrographics: 55
    };
    const first = buildRegionFoundation(input);
    const second = buildRegionFoundation(input);
    expect(second).toEqual(first);
    expect(buildRegionFoundation({ ...input, seed: "other" })).not.toEqual(first);
  });

  it("varies terrain and keeps suitability in range", () => {
    const map = buildRegionFoundation({
      bodyId: "planet-3",
      seed: "terrain-variety",
      hi: 2,
      archetype: "terran",
      landAreaKm2: EARTH_LAND,
      detail: "authored",
      hydrographics: 65
    });
    expect(new Set(map.regions.map(region => region.terrain)).size).toBeGreaterThan(1);
    for (const region of map.regions) {
      expect(region.suitability).toBeGreaterThanOrEqual(0);
      expect(region.suitability).toBeLessThanOrEqual(100);
    }
  });

  it("returns an empty map for a gas giant or an airless world", () => {
    const gas = buildRegionFoundation({
      bodyId: "planet-4",
      seed: "gas",
      hi: 4,
      archetype: "gas_giant",
      landAreaKm2: 0,
      detail: "standard"
    });
    expect(gas.regions).toEqual([]);
    const airless = buildRegionFoundation({
      bodyId: "planet-5",
      seed: "airless",
      hi: 6,
      archetype: "lunar",
      landAreaKm2: 10_000_000,
      detail: "sector"
    });
    expect(airless.regions).toEqual([]);
  });
});

function syntheticOrogenRaster(w = 64, h = 32): OrogenRegionRaster {
  const heightM = new Int16Array(w * h);
  const ocean = new Uint8Array(w * h);
  const water = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const lat = 90 - ((y + 0.5) / h) * 180;
    for (let x = 0; x < w; x++) {
      const lon = ((x + 0.5) / w) * 360 - 180;
      const idx = y * w + x;
      // One central continent in [-50..50] lon, [-50..50] lat with a highland spine, surrounded by ocean.
      const onContinent = Math.abs(lon) <= 50 && Math.abs(lat) <= 50;
      if (!onContinent) {
        ocean[idx] = 1;
        heightM[idx] = -2500;
      } else {
        ocean[idx] = 0;
        heightM[idx] = Math.abs(lon) < 12 ? 2200 : 350;
      }
    }
  }
  return { w, h, antimeridianLon: -180, heightM, ocean, water };
}

describe("buildRegionFoundation with Orogen", () => {
  it("maps regions to Orogen terrain, allocates land area, and respects landBias", () => {
    const orogen = syntheticOrogenRaster();
    const zeroBias = buildRegionFoundation({
      bodyId: "orogen-planet",
      seed: "orogen-seed",
      hi: 1,
      archetype: "terran",
      landAreaKm2: EARTH_LAND,
      detail: "standard",
      hydrographics: 65,
      orogen,
      landBias: 0
    });
    const fullBias = buildRegionFoundation({
      bodyId: "orogen-planet",
      seed: "orogen-seed",
      hi: 1,
      archetype: "terran",
      landAreaKm2: EARTH_LAND,
      detail: "standard",
      hydrographics: 65,
      orogen,
      landBias: 1
    });

    expect(fullBias.terrainSource).toBe("orogen");
    expect(fullBias.centerLonDeg).toBe(0);
    expect(validateRegionMap(zeroBias)).toEqual([]);
    expect(validateRegionMap(fullBias)).toEqual([]);

    const zeroSeaCount = zeroBias.regions.filter(r => r.terrain === "sea").length;
    const fullSeaCount = fullBias.regions.filter(r => r.terrain === "sea").length;
    expect(zeroSeaCount).toBeGreaterThan(fullSeaCount);
    expect(fullSeaCount).toBe(0);
    expect(fullBias.regions.some(r => r.terrain === "highland")).toBe(true);
    expect(fullBias.regions.some(r => r.terrain === "coast")).toBe(true);
    expect(zeroBias.regions.reduce((sum, r) => sum + r.areaKm2, 0)).toBeCloseTo(EARTH_LAND);
    expect(fullBias.regions.reduce((sum, r) => sum + r.areaKm2, 0)).toBeCloseTo(EARTH_LAND);
  });
});

describe("validateRegionMap", () => {
  it("catches broken adjacency, values and references", () => {
    const map = buildRegionFoundation({
      bodyId: "planet-6",
      seed: "validation",
      hi: 1,
      archetype: "terran",
      landAreaKm2: EARTH_LAND,
      detail: "standard"
    });
    const first = map.regions[0]!;
    const second = map.regions.find(region => first.neighbours.includes(region.id))!;
    first.suitability = 101;
    first.neighbours.push(first.id, "region-missing");
    second.neighbours = second.neighbours.filter(id => id !== first.id);
    map.burgs.push({
      id: "burg-0",
      regionId: "region-missing",
      name: "Lost",
      population: 0,
      kind: "outpost",
      site: "crossroads"
    });

    const errors = validateRegionMap(map);
    expect(errors.some(error => error.includes("suitability"))).toBe(true);
    expect(errors.some(error => error.includes("neighbours itself"))).toBe(true);
    expect(errors.some(error => error.includes("missing neighbour"))).toBe(true);
    expect(errors.some(error => error.includes("asymmetric"))).toBe(true);
    expect(errors.some(error => error.includes("missing region"))).toBe(true);
  });

  it("catches broken economy references and values", () => {
    const map = buildRegionFoundation({
      bodyId: "planet-7",
      seed: "economy-validation",
      hi: 1,
      archetype: "terran",
      landAreaKm2: EARTH_LAND,
      detail: "sector"
    });
    map.regions[0]!.prosperity = 1.2;
    map.regions[0]!.product = -1;
    map.regions[0]!.marketId = "region-missing";
    map.economy = {
      regime: "auto",
      goods: ["grainEngineered"],
      markets: ["region-missing"],
      trade: [{ fromRegionId: "region-missing", toRegionId: map.regions[1]!.id, goodId: "iron", units: -2, cost: -1 }],
      measured: false
    };

    const errors = validateRegionMap(map);
    expect(errors.some(error => error.includes("bad prosperity"))).toBe(true);
    expect(errors.some(error => error.includes("bad product"))).toBe(true);
    expect(errors.some(error => error.includes("missing market"))).toBe(true);
    expect(errors.some(error => error.includes("trade: missing source"))).toBe(true);
    expect(errors.some(error => error.includes("trade: missing good"))).toBe(true);
    expect(errors.some(error => error.includes("trade: bad units"))).toBe(true);
    expect(errors.some(error => error.includes("trade: bad cost"))).toBe(true);
  });
});
