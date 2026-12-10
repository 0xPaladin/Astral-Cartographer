import { describe, expect, it } from "vitest";
import { generateRegionMap, type RegionGeneratorInput } from "@/model/system/region-generator";
import { validateRegionMap } from "@/model/system/world-regions";

const EARTH_LAND = 148_940_000;

const input = (overrides: Partial<RegionGeneratorInput> = {}): RegionGeneratorInput => ({
  bodyId: "planet-1",
  seed: "region-society",
  hi: 1,
  archetype: "terran",
  landAreaKm2: EARTH_LAND,
  detail: "authored",
  hydrographics: 60,
  population: 1_000_000,
  burgs: 20,
  cultures: [
    { id: "culture-0", expansionism: 1.1 },
    { id: "culture-1", expansionism: 0.8 }
  ],
  states: [
    { id: "state-0", cultureId: "culture-0", share: 0.4 },
    { id: "state-1", cultureId: "culture-1", share: 0.3 }
  ],
  ...overrides
});

describe("generateRegionMap", () => {
  it("places the requested burgs, a capital first, and no more than one per region", () => {
    const map = generateRegionMap(input());
    expect(map.burgs).toHaveLength(20);
    expect(map.burgs[0]!.kind).toBe("capital");
    expect(new Set(map.burgs.map(burg => burg.regionId)).size).toBe(map.burgs.length);
    expect(validateRegionMap(map)).toEqual([]);

    const capital = map.regions.find(region => region.burgId === map.burgs[0]!.id)!;
    expect(capital.suitability).toBe(Math.max(...map.regions.map(region => region.suitability)));
  });

  it("honors a capital region override and caps burgs at the region count", () => {
    const map = generateRegionMap(input({ capitalRegionId: "region-5", burgs: 999 }));
    expect(map.burgs[0]!.regionId).toBe("region-5");
    expect(map.burgs).toHaveLength(map.regions.length);
    expect(new Set(map.burgs.map(burg => burg.regionId)).size).toBe(map.regions.length);
  });

  it("assigns every region a known culture and every state a valid culture", () => {
    const map = generateRegionMap(input());
    expect(map.cultures).toEqual(["culture-0", "culture-1"]);
    expect(map.states).toEqual(["state-0", "state-1"]);
    expect(map.regions.every(region => region.cultureId && map.cultures.includes(region.cultureId))).toBe(true);
    expect(map.regions.every(region => !region.stateId || map.states.includes(region.stateId))).toBe(true);
    expect(map.regions.some(region => !region.stateId)).toBe(true); // shares 0.4 + 0.3 leave frontier
  });

  it("grows states only to their share and leaves the rest frontier", () => {
    const map = generateRegionMap(input({ states: [{ id: "state-0", cultureId: "culture-0", share: 0.4 }] }));
    expect(map.states).toEqual(["state-0"]);
    const claimed = map.regions.filter(region => region.stateId === "state-0").length;
    expect(claimed).toBeGreaterThan(0);
    expect(claimed).toBeLessThanOrEqual(Math.round(map.regions.length * 0.4) + 1);
    expect(map.regions.filter(region => !region.stateId).length).toBeGreaterThan(0);
  });

  it("distributes the population exactly across regions and keeps burgs inside them", () => {
    const map = generateRegionMap(input({ population: 987_654 }));
    const total = map.regions.reduce((sum, region) => sum + region.population, 0);
    expect(total).toBe(987_654);
    for (const region of map.regions) {
      const burgs = map.burgs.filter(burg => burg.regionId === region.id);
      expect(burgs.reduce((sum, burg) => sum + burg.population, 0)).toBeLessThanOrEqual(region.population);
    }
  });

  it("connects every burg with routes and keeps endpoints valid", () => {
    const map = generateRegionMap(input());
    expect(map.routes.length).toBeGreaterThanOrEqual(map.burgs.length - 1);
    const burgIds = new Set(map.burgs.map(burg => burg.id));
    for (const route of map.routes) {
      expect(burgIds.has(route.from)).toBe(true);
      expect(burgIds.has(route.to)).toBe(true);
      expect(route.from).not.toBe(route.to);
    }
    const connected = new Set([map.burgs[0]!.id]);
    for (const route of map.routes) {
      if (connected.has(route.from)) connected.add(route.to);
      else if (connected.has(route.to)) connected.add(route.from);
    }
    expect(connected.size).toBe(map.burgs.length);
  });

  it("is deterministic and varies with the seed", () => {
    expect(generateRegionMap(input())).toEqual(generateRegionMap(input()));
    expect(generateRegionMap(input({ seed: "other" }))).not.toEqual(generateRegionMap(input()));
  });

  it("names regions and burgs from the culture name base, deterministically", () => {
    const cultures = [
      { id: "culture-0", base: "english" },
      { id: "culture-1", base: "english" }
    ];
    const first = generateRegionMap(input({ cultures }));
    const second = generateRegionMap(input({ cultures }));
    expect(first.regions.every(region => Boolean(region.name))).toBe(true);
    expect(first.burgs.every(burg => Boolean(burg.name) && !burg.name.startsWith("Burg "))).toBe(true);
    expect(first.regions.map(region => region.name)).toEqual(second.regions.map(region => region.name));
    expect(first.burgs.map(burg => burg.name)).toEqual(second.burgs.map(burg => burg.name));
  });

  it("builds qualitative region niches, ports, prosperity and corruption for a wildland", () => {
    const map = generateRegionMap(input({ regime: "swordAndPlanet" }));
    const economy = map.economy!;
    expect(economy).toBeTruthy();
    expect(economy.source).toBe("wildland");
    expect(economy.goods.length).toBeGreaterThan(0);
    expect(economy.markets).toEqual(map.regions.filter(region => region.burgId).map(region => region.id));
    expect(map.regions.every(region => Boolean(region.marketId))).toBe(true);
    expect(map.burgs.every(burg => Boolean(burg.marketId))).toBe(true);
    expect(map.regions.some(region => region.economyRole === "port")).toBe(true);
    expect(map.regions.every(region => region.production === undefined && region.demand === undefined)).toBe(true);
    expect(map.regions.every(region => Array.isArray(region.produces) && Array.isArray(region.needs))).toBe(true);
    expect(map.regions.every(region => region.prosperity !== undefined)).toBe(true);
    expect(map.regions.every(region => (region.prosperity ?? -1) >= 0 && (region.prosperity ?? 2) <= 1)).toBe(true);
    expect(map.regions.every(region => region.corruption !== undefined)).toBe(true);
    expect(map.regions.every(region => (region.corruption ?? -1) >= 0 && (region.corruption ?? 2) <= 1)).toBe(true);
    expect(map.regions.every(region => (region.product ?? 0) >= 0)).toBe(true);

    expect(map.regions.some(region => (region.exportGoods?.length ?? 0) > 0)).toBe(true);
    expect(map.regions.some(region => (region.importGoods?.length ?? 0) > 0)).toBe(true);

    for (const flow of economy.trade) {
      expect(flow.units).toBe(0);
      expect(flow.cost).toBeGreaterThan(0);
      expect(map.regions.some(region => region.id === flow.fromRegionId)).toBe(true);
      expect(map.regions.some(region => region.id === flow.toRegionId)).toBe(true);
    }
    expect(validateRegionMap(map)).toEqual([]);
  });

  it("leaves an auto region map to the system snapshot", () => {
    const map = generateRegionMap(input({ regime: "auto" }));
    expect(map.economy).toBeUndefined();
    expect(map.regions.every(region => region.production === undefined)).toBe(true);
    expect(map.regions.every(region => region.marketId === undefined)).toBe(true);
    expect(map.regions.every(region => region.prosperity === undefined)).toBe(true);
    expect(validateRegionMap(map)).toEqual([]);
  });

  it("uses the regime's goods catalog", () => {
    const sword = generateRegionMap(input({ regime: "swordAndPlanet" })).economy!;
    const future = generateRegionMap(input({ regime: "nearFuture" })).economy!;
    expect(sword.goods).toContain("grain");
    expect(sword.goods).not.toContain("electronics");
    expect(future.goods).toContain("electronics");
    expect(future.goods).not.toContain("grain");
  });

  it("still distributes people and cultures when no burgs are requested", () => {
    const map = generateRegionMap(input({ burgs: 0, population: 10_000 }));
    expect(map.burgs).toEqual([]);
    expect(map.routes).toEqual([]);
    expect(map.regions.every(region => region.cultureId)).toBe(true);
    expect(map.regions.reduce((sum, region) => sum + region.population, 0)).toBe(10_000);
  });

  it("keeps a low-HI world small and within its one-region limits", () => {
    const map = generateRegionMap(
      input({
        hi: 5,
        archetype: "lunar",
        landAreaKm2: 10_000_000,
        detail: "sector",
        burgs: 5,
        states: [],
        cultures: [{ id: "culture-0" }]
      })
    );
    expect(map.regions).toHaveLength(1);
    expect(map.burgs).toHaveLength(1);
    expect(map.burgs[0]!.kind).toBe("capital");
    expect(map.states).toEqual([]);
  });

  it("avoids placing burgs, population or states on sea regions when Orogen land exists", () => {
    const w = 64;
    const h = 32;
    const heightM = new Int16Array(w * h);
    const ocean = new Uint8Array(w * h);
    const water = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const lat = 90 - ((y + 0.5) / h) * 180;
      for (let x = 0; x < w; x++) {
        const lon = ((x + 0.5) / w) * 360 - 180;
        const idx = y * w + x;
        const onLand = Math.abs(lon) <= 45 && Math.abs(lat) <= 45;
        ocean[idx] = onLand ? 0 : 1;
        heightM[idx] = onLand ? 300 : -2000;
      }
    }
    const map = generateRegionMap(
      input({
        detail: "standard",
        burgs: 6,
        orogen: { w, h, antimeridianLon: -180, heightM, ocean, water },
        landBias: 0.5
      })
    );
    const seaIds = new Set(map.regions.filter(r => r.terrain === "sea").map(r => r.id));
    expect(seaIds.size).toBeGreaterThan(0);
    expect(map.burgs.every(b => !seaIds.has(b.regionId))).toBe(true);
    expect(map.regions.filter(r => seaIds.has(r.id)).every(r => r.population === 0 && !r.stateId)).toBe(true);
    expect(map.regions.every(r => Boolean(r.cultureId))).toBe(true);
  });
});
