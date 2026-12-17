import { beforeEach, describe, expect, it, vi } from "vitest";
import { Corruption } from "@/model/economy/corruption";
import { DEAL_KINDS } from "@/model/economy/deals";
import { DevelopmentEffects } from "@/model/economy/development-effects";
import { StateOrders } from "@/model/economy/state-orders";
import { Trade } from "@/model/economy/trade";
import type { Burg } from "@/model/political/burgs-generator";
import { noFinance, type State } from "@/model/political/states-generator";
import { EMPTY_DEVELOPMENT_EFFECTS } from "@/model/system/development-effects";
import { SystemEconomy } from "./system-economy";
import { SystemUpkeep } from "./system-upkeep";

const categories = ["food", "utilities", "construction", "military", "luxury"] as const;
const goods = categories.map((category, index) => ({
  i: index + 1,
  name: category,
  value: 1,
  tags: [],
  unit: "unit",
  icon: "",
  color: "#fff",
  carriage: 1,
  demandCoverage: { [category]: 1 }
}));

function state(): State {
  return {
    i: 1,
    name: "Test Polity",
    capital: 1,
    burgs: 1,
    culture: 1,
    form: "Monarchy",
    economy: { ...noFinance(), mode: "command" } as never
  } as unknown as State;
}

beforeEach(() => {
  vi.restoreAllMocks();
  DevelopmentEffects.clear();
  globalThis.options = {
    generation: { setting: "astralTrek" },
    map: { goods, astralEconomy: { profiles: {} } }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [],
    burgs: [null as never, { i: 1, name: "Test System", cell: 1, state: 1, population: 1 } as Burg],
    states: [null as never, state()],
    cultures: [null as never, { i: 1, name: "Terran", base: "TRKCORE" }],
    provinces: [null as never, { i: 1, state: 1 }],
    cells: {
      i: [0, 1],
      h: new Uint8Array([0, 30]),
      c: [[], []],
      state: new Uint16Array([0, 1]),
      province: new Uint16Array([0, 1]),
      development: new Uint8Array([0, 50]),
      market: new Uint16Array([0, 1])
    }
  } as unknown as typeof pack;
  vi.spyOn(Corruption, "ofCell").mockReturnValue({
    id: 1,
    remoteness: 0,
    diversity: 0,
    share: 1,
    people: 1,
    factor: 1
  } as never);
  vi.spyOn(Corruption, "getTendency").mockReturnValue(5);
  vi.spyOn(StateOrders, "getInfrastructure").mockReturnValue(new Map([[1, 0.5]]));
  vi.spyOn(Trade, "recordDeal").mockImplementation((burgId, marketId, goodId, kind, trade) => {
    pack.deals.push([burgId, marketId, goodId, kind, trade.units, trade.price, trade.tax, 0, 0]);
  });
});

describe("system upkeep", () => {
  it("spends each system's local budget on its own kept deals", () => {
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const ledger = SystemEconomy.get(1)!;

    expect(pack.deals.length).toBeGreaterThan(0);
    expect(pack.deals.every(([, , , kind]) => kind === DEAL_KINDS.kept)).toBe(true);
    expect(ledger.consumption).toBeDefined();
    expect(ledger.upkeepPaid).toBeGreaterThan(0);
    expect(ledger.net).toBeCloseTo(ledger.distributable - ledger.upkeepPaid, 5);
  });

  it("leaves a local shortage when the budget cannot cover the need", () => {
    options.map.goods = goods.map(good => ({ ...good, value: 20 }));
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const ledger = SystemEconomy.get(1)!;

    expect(ledger.shortage).toBeGreaterThan(0);
    expect(ledger.net).toBe(0);
  });

  it("does not allocate for a market system", () => {
    pack.states[1] = { ...state(), economy: { ...noFinance(), mode: "market" } } as State;
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    expect(pack.deals).toHaveLength(0);
  });

  it("pays flat development upkeep after goods and infrastructure", () => {
    DevelopmentEffects.set(1, {
      ...EMPTY_DEVELOPMENT_EFFECTS,
      garrisonUpkeepFlat: 0.1,
      stationUpkeepFlat: 0.2,
      upkeepFlat: 0.05,
      lines: []
    });
    SystemEconomy.refresh();
    SystemUpkeep.allocateAll();
    const ledger = SystemEconomy.get(1)!;

    const goodsTarget = ledger.peopleMillions * 0.6;
    expect(ledger.upkeepPaid).toBeCloseTo(goodsTarget + ledger.upkeep.infrastructure + 0.35, 5);
    expect(ledger.net).toBeCloseTo(ledger.distributable - ledger.upkeepPaid, 5);
  });
});
