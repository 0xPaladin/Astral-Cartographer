import { describe, expect, it } from "vitest";
import { peopleOf } from "@/model/physical/astral-naming";
import {
  seedRegionCapitals,
  seedRegionCultureCenters,
  seedSurfaceEconomy,
  summarizeSurfaceIntoRegions
} from "@/model/system/region-bridge";
import { generateRegionMap } from "@/model/system/region-generator";
import type { BodySociety, SystemPolityRecord } from "@/model/system/system-society";
import type { PackedGraph } from "@/types/packed-graph";
import "@/model/globals";

function setSurfaceGoods(): void {
  globalThis.options.map.goods = [
    { i: 1, name: "Grain, Engineered", value: 1 },
    { i: 2, name: "Metal Ingots, Common", value: 2 },
    { i: 3, name: "Fusion Plants", value: 8 },
    { i: 4, name: "Medical Supplies, Advanced", value: 9 },
    { i: 5, name: "Tools, Industrial", value: 7 },
    { i: 6, name: "Housewares, Basic", value: 4 },
    { i: 7, name: "Exotic Circuitry & AI Cores", value: 14 },
    { i: 8, name: "Housewares, Advanced", value: 10 },
    { i: 9, name: "Colonial Supplies", value: 5 },
    { i: 10, name: "Small Arms, Energy", value: 12 }
  ] as never;
}

function fixture() {
  const regionMap = generateRegionMap({
    bodyId: "bridge-body",
    seed: "bridge-seed",
    hi: 1,
    archetype: "terran",
    landAreaKm2: 400,
    detail: "sector",
    population: 150_000,
    burgs: 2,
    regime: "nearFuture",
    cultures: [{ id: "culture-0" }, { id: "culture-1" }],
    states: [{ id: "state-0", cultureId: "culture-0", share: 0.5 }]
  });
  const pack = {
    cells: {
      i: [0, 1, 2, 3],
      p: [
        [0, 0],
        [10, 0],
        [0, 10],
        [10, 10]
      ],
      h: [30, 30, 30, 30],
      area: [1, 1, 1, 1],
      state: [1, 1, 0, 0],
      culture: [1, 1, 1, 1],
      burg: [1, 0, 0, 2],
      market: [1, 0, 0, 1],
      prosperity: new Uint8Array([40, 60, 20, 80]),
      f: [0, 0, 0, 0]
    },
    states: [
      { i: 0, economy: {} },
      { i: 1, capital: 1, center: 0, economy: {} },
      { i: 2, capital: 2, center: 3, economy: {} }
    ],
    burgs: [
      { i: 0 },
      { i: 1, cell: 0, x: 0, y: 0, state: 1, population: 100, production: [[1, 4]] },
      { i: 2, cell: 3, x: 10, y: 10, state: 2, population: 50, production: [[1, 2]] }
    ],
    markets: [{ i: 1, centerBurgId: 1, goods: { 1: { stock: 0, price: 1 } } }],
    cultures: [{ i: 0 }, { i: 1 }, { i: 2 }]
  } as unknown as PackedGraph;
  const polity: SystemPolityRecord = {
    id: "state-0",
    name: "State",
    kind: "nation",
    cultureId: "culture-0",
    originBodyId: "bridge-body",
    share: 0.5,
    color: "#fff"
  };
  const body = {
    bodyId: "bridge-body",
    population: peopleOf(pack.burgs[1]!, "fantasy") + peopleOf(pack.burgs[2]!, "fantasy"),
    landAreaKm2: 400,
    cultures: [{ cultureId: "culture-0", share: 0.5 }],
    polities: [polity],
    regionMap
  } as unknown as BodySociety;
  return { pack, body, regionMap };
}

describe("seedRegionCultureCenters", () => {
  it("puts each seeded culture's centre on a land cell from its region", () => {
    const { pack, body } = fixture();
    seedRegionCultureCenters(pack, body.regionMap!, body.cultures);
    expect(pack.cultures[1]!.center).toBeGreaterThanOrEqual(0);
    expect(pack.cells.h[pack.cultures[1]!.center!]).toBeGreaterThanOrEqual(20);
  });
});

describe("seedRegionCapitals", () => {
  it("moves a capital to a free land cell of its own state", () => {
    const { pack, body } = fixture();
    seedRegionCapitals(pack, body.regionMap!, body.polities);
    const capital = pack.burgs[pack.states[1]!.capital]!;
    expect(pack.cells.state[capital.cell]).toBe(1);
    expect(pack.cells.burg[capital.cell]).toBe(capital.i);
    expect(pack.states[1]!.center).toBe(capital.cell);
  });
});

describe("seedSurfaceEconomy", () => {
  it("seeds region production as opening stock in the matching market", () => {
    setSurfaceGoods();
    const { pack, regionMap } = fixture();
    const market = pack.markets![0]!;
    const before = market.goods[1]!.stock;
    seedSurfaceEconomy(pack, regionMap);
    expect(market.goods[1]!.stock).toBeGreaterThan(before);
  });
});

describe("system snapshots", () => {
  it("neither seeds nor measures a surface from a system economy", () => {
    setSurfaceGoods();
    const { pack, body, regionMap } = fixture();
    regionMap.economy = { ...regionMap.economy!, source: "system" };
    const market = pack.markets![0]!;
    const before = market.goods[1]!.stock;
    seedSurfaceEconomy(pack, regionMap);
    expect(market.goods[1]!.stock).toBe(before);
    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.measured).toBe(false);
  });
});

describe("summarizeSurfaceIntoRegions", () => {
  it("writes area, people and dominant ownership back to the regions", () => {
    const { pack, body, regionMap } = fixture();
    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.measured).toBe(true);
    expect(regionMap.regions.reduce((sum, region) => sum + region.areaKm2, 0)).toBeCloseTo(400);
    expect(regionMap.regions.reduce((sum, region) => sum + region.population, 0)).toBe(body.population);
    expect(regionMap.regions.some(region => region.cultureId === "culture-0")).toBe(true);
    expect(regionMap.regions.some(region => region.stateId === "state-0")).toBe(true);
  });

  it("writes measured production, stock, product and prosperity back into the economy", () => {
    setSurfaceGoods();
    const { pack, body, regionMap } = fixture();
    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.economy?.measured).toBe(true);
    expect(regionMap.regions.some(region => Object.keys(region.production ?? {}).length > 0)).toBe(true);
    expect(regionMap.regions.some(region => Object.keys(region.stock ?? {}).length > 0)).toBe(true);
    expect(regionMap.regions.some(region => (region.product ?? 0) > 0)).toBe(true);
    expect(regionMap.regions.some(region => region.prosperity !== undefined)).toBe(true);
  });

  it("aligns region summary with geographic lon/lat coordinates when present", () => {
    const { pack, body, regionMap } = fixture();
    regionMap.centerLonDeg = 0;
    regionMap.regions[0]!.lon = -90;
    regionMap.regions[0]!.lat = 45;
    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.measured).toBe(true);
    expect(regionMap.regions.reduce((sum, region) => sum + region.areaKm2, 0)).toBeCloseTo(400);
  });
});
