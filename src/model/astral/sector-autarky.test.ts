import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { DEAL_KINDS } from "@/model/economy/deals";
import { DEMAND_PRIORITY, getDemandTargets } from "@/model/economy/demand";
import { Trade } from "@/model/economy/trade";
import type { Burg } from "@/model/political/burgs-generator";
import type { Market } from "@/types/economy";
import { applySectorAutarky, type SectorAutarkyDay, sectorAutarkyFactors, stripDomesticRural } from "./sector-autarky";

function makeDay(burg: Burg, market: Market, workers = 10): SectorAutarkyDay {
  return {
    burg,
    market,
    workers,
    inventory: [],
    domesticReserve: [],
    produced: [],
    covered: new Array(DEMAND_PRIORITY.length).fill(0),
    consumed: []
  };
}

describe("sector autarky", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    const goods = structuredClone(ASTRAL_GOODS_DATA);
    globalThis.options = { map: { seed: "autarky-test", goods } } as typeof options;
    globalThis.pack = {
      burgs: [
        null as never,
        { i: 1, name: "Haven", cell: 1, x: 10, y: 10, state: 1, culture: 1, population: 100 },
        {
          i: 2,
          name: "Crisis",
          cell: 2,
          x: 20,
          y: 20,
          state: 1,
          culture: 1,
          population: 100,
          worldTags: ["tomb-world", "battleground"]
        } as never
      ],
      states: [null as never, { i: 1, name: "Federation", economy: { tariffs: [] } } as never],
      cultures: [null as never, { i: 1, name: "Terran", development: 60 } as never],
      markets: [{ i: 1, centerBurgId: 1, name: "Haven Market", goods: {}, margin: 0.05 } as never],
      cells: {
        i: [0, 1, 2],
        h: new Uint8Array([0, 30, 30]),
        development: new Uint8Array([0, 60, 10]),
        c: [[], [], []],
        state: new Uint16Array([0, 1, 1]),
        routes: []
      },
      markers: [],
      deals: [],
      history: { living: { enabled: false, cells: {} } }
    } as unknown as typeof pack;
  });

  it("strips domestic goods from rural output while preserving exotic deposits", () => {
    const rations = ASTRAL_GOODS_DATA.find(g => g.name === "Basic Rations & Organics")!.i;
    const metals = ASTRAL_GOODS_DATA.find(g => g.name === "Common Metals & Feedstock")!.i;
    const jewels = ASTRAL_GOODS_DATA.find(g => g.name === "Exotic Jewels")!.i;
    const rural = [{ [rations]: 12, [metals]: 8, [jewels]: 2 }];

    stripDomesticRural(rural);
    expect(rural[0][rations]).toBeUndefined();
    expect(rural[0][metals]).toBeUndefined();
    expect(rural[0][jewels]).toBe(2);
  });

  it("lowers autarky factors on crisis tags and pillaged cells", () => {
    expect(sectorAutarkyFactors(pack.burgs[1]!)).toEqual({ food: 1, industry: 1 });
    expect(sectorAutarkyFactors(pack.burgs[2]!)).toEqual({ food: 0.35, industry: 0.45 });

    pack.history.living!.cells![1] = { pillaged: true } as never;
    expect(sectorAutarkyFactors(pack.burgs[1]!)).toEqual({ food: 0.35, industry: 0.45 });
  });

  it("covers normal system baseline needs locally at zero carriage while leaving deficits on crisis/low-TL systems", () => {
    const goods = options.map.goods;
    const coverageByGood = goods.reduce<number[][]>((acc, good) => {
      acc[good.i] = DEMAND_PRIORITY.map(cat => good.demandCoverage?.[cat] || 0);
      return acc;
    }, []);
    const candidatesByCat = DEMAND_PRIORITY.map((_, catIdx) =>
      goods
        .filter(g => (coverageByGood[g.i]?.[catIdx] || 0) > 0)
        .map(g => ({ good: g, goodId: g.i, coverageWeight: coverageByGood[g.i][catIdx] }))
        .sort((a, b) => b.coverageWeight - a.coverageWeight || a.good.value - b.good.value)
    );

    const recordDeal = vi.spyOn(Trade, "recordDeal").mockImplementation((b, m, g, k, t) => {
      pack.deals.push([b, m, g, k, t.units, t.price, t.tax, 0, 0]);
    });

    const market = pack.markets[0] as unknown as Market;
    const haven = makeDay(pack.burgs[1]!, market, 20);
    const crisis = makeDay(pack.burgs[2]!, market, 20);
    applySectorAutarky([haven, crisis], candidatesByCat, coverageByGood, () => false);

    const targets = getDemandTargets(100);
    // TL4 Haven meets food, utilities, construction, military locally; luxury remains 0 for offworld trade
    expect(haven.covered[0]).toBeGreaterThanOrEqual(targets[0] - 0.1);
    expect(haven.covered[1]).toBeGreaterThanOrEqual(targets[1] - 0.1);
    expect(haven.covered[2]).toBeGreaterThanOrEqual(targets[2] - 0.1);
    expect(haven.covered[3]).toBeGreaterThanOrEqual(targets[3] - 0.1);
    expect(haven.covered[4]).toBe(0);

    // Tomb-world + battleground + TL1 Crisis system falls short on food (35%), industry (45%), and military (0% at TL1)
    expect(crisis.covered[0]).toBeCloseTo(targets[0] * 0.35, 0);
    expect(crisis.covered[1]).toBeCloseTo(targets[1] * 0.45, 0);
    expect(crisis.covered[3]).toBe(0);

    // Domestic feedstock reserve is seeded for local factories
    const metalsId = goods.find(g => g.name === "Common Metals & Feedstock")!.i;
    expect(haven.domesticReserve[metalsId]).toBe(10);
    expect(haven.inventory[metalsId]).toBe(10);
    expect(recordDeal).toHaveBeenCalled();
    expect(pack.deals.every(d => d[3] === DEAL_KINDS.kept && d[8] === 0)).toBe(true);
  });
});
