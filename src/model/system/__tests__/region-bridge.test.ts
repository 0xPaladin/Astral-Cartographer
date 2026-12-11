import { describe, expect, it } from "vitest";
import { DEAL_KINDS } from "@/model/economy/deals";
import { peopleOf } from "@/model/physical/astral-naming";
import {
  seedRegionCapitals,
  seedRegionCultureCenters,
  seedSurfaceEconomy,
  seedWildlandDeposits,
  summarizeSurfaceIntoRegions
} from "@/model/system/region-bridge";
import { generateRegionMap } from "@/model/system/region-generator";
import type { BodySociety, SystemPolityRecord } from "@/model/system/system-society";
import type { SystemOffworldEconomy } from "@/model/system/wildland-economy";
import type { PackedGraph } from "@/types/packed-graph";
import "@/model/globals";

function setSurfaceGoods(): void {
  globalThis.options.map.goods = [
    { i: 1, name: "Basic Rations & Organics", value: 1, distribution: "biome(4)" },
    { i: 2, name: "Common Metals & Feedstock", value: 2, distribution: "minHeight(45)" },
    { i: 3, name: "Fusion Plants", value: 8, recipes: [{ 2: 1 }] },
    { i: 4, name: "Medical Supplies, Advanced", value: 9, recipes: [{ 1: 1 }] },
    { i: 5, name: "Tools, Industrial", value: 7, recipes: [{ 2: 1 }] },
    { i: 6, name: "Basic Consumer & Tooling", value: 4, recipes: [{ 2: 1 }] },
    { i: 7, name: "Exotic Circuitry & AI Cores", value: 14, recipes: [{ 3: 1 }] },
    { i: 8, name: "Housewares, Advanced", value: 10, recipes: [{ 6: 1 }] },
    { i: 9, name: "Colonial Supplies", value: 5, recipes: [{ 1: 1 }] },
    { i: 10, name: "Small Arms, Energy", value: 12, recipes: [{ 2: 1 }] }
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

describe("seedWildlandDeposits", () => {
  it("places raw deposits matching region produces without overwriting existing cells or manufactured goods", () => {
    setSurfaceGoods();
    const { pack, regionMap } = fixture();
    for (const region of regionMap.regions) region.produces = ["grainEngineered", "electronics"];
    seedWildlandDeposits(pack, regionMap);
    expect(Array.from(pack.cells.good ?? []).some(id => id === 1)).toBe(true);
    expect(Array.from(pack.cells.good ?? []).some(id => id === 7)).toBe(false);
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

  it("injects big-ticket offworld import supply and export price signals at the spaceport market", () => {
    setSurfaceGoods();
    const { pack, regionMap } = fixture();
    const portRegion = regionMap.regions.find(r => r.economyRole === "port") ?? regionMap.regions[0]!;
    const offworld: SystemOffworldEconomy = {
      gateways: {
        "bridge-body": {
          nodeId: "bridge-body",
          kind: "body",
          name: "Bridge",
          orbitAU: 1,
          gravityCost: 1,
          offworldCapable: true,
          gateReason: "settled world",
          gatewayRegionIds: [portRegion.id],
          exports: ["electronics"],
          imports: ["medicineAdvanced"],
          measured: false
        }
      },
      routes: [
        { fromId: "other-body", toId: "bridge-body", goodId: "medicineAdvanced", cost: 1 },
        { fromId: "bridge-body", toId: "other-body", goodId: "electronics", cost: 1 }
      ]
    };

    seedSurfaceEconomy(pack, regionMap, offworld);
    const portMarket = pack.markets![0]!;
    expect(portMarket.goods[4]!.stock).toBeGreaterThanOrEqual(4);
    expect(portMarket.goods[4]!.price).toBeLessThan(9);
    expect(portMarket.goods[7]!.price).toBeGreaterThan(14);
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
  it("preserves region populations when a top-down surface is summarized", () => {
    const { pack, body, regionMap } = fixture();
    const before = regionMap.regions.map(region => region.population);
    summarizeSurfaceIntoRegions(pack, body, "fantasy", { preservePopulation: true });
    expect(regionMap.measured).toBe(true);
    expect(regionMap.regions.map(region => region.population)).toEqual(before);
  });

  it("writes area, people and dominant ownership back to the regions", () => {
    const { pack, body, regionMap } = fixture();
    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.measured).toBe(true);
    expect(regionMap.regions.reduce((sum, region) => sum + region.areaKm2, 0)).toBeCloseTo(400);
    expect(regionMap.regions.reduce((sum, region) => sum + region.population, 0)).toBe(body.population);
    expect(regionMap.regions.some(region => region.cultureId === "culture-0")).toBe(true);
    expect(regionMap.regions.some(region => region.stateId === "state-0")).toBe(true);
  });

  it("writes measured production, stock, product, prosperity, qualitative flows and corruption back", () => {
    setSurfaceGoods();
    const { pack, body, regionMap } = fixture();
    pack.states[1] = { i: 1, capital: 1, center: 0, economy: { budget: { corruption: 18 } } } as never;
    pack.deals = [
      [1, 1, 7, DEAL_KINDS.sale, 3, 14, 0, 0, 0],
      [1, 1, 4, DEAL_KINDS.input, 2, 12, 0, 0, 0]
    ] as never;
    pack.markets![0]!.goods[4] = { stock: 0, price: 14 };

    summarizeSurfaceIntoRegions(pack, body, "fantasy");
    expect(regionMap.economy?.measured).toBe(true);
    expect(regionMap.regions.some(region => Object.keys(region.production ?? {}).length > 0)).toBe(true);
    expect(regionMap.regions.some(region => Object.keys(region.stock ?? {}).length > 0)).toBe(true);
    expect(regionMap.regions.some(region => (region.product ?? 0) > 0)).toBe(true);
    expect(regionMap.regions.some(region => region.prosperity !== undefined)).toBe(true);
    expect(regionMap.regions.some(region => region.exportGoods?.includes("electronics"))).toBe(true);
    expect(regionMap.regions.some(region => region.importGoods?.includes("medicineAdvanced"))).toBe(true);
    expect(regionMap.regions.some(region => Math.abs((region.corruption ?? 0) - 0.18) < 1e-6)).toBe(true);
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
