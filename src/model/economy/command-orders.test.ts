import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noFinance, type State } from "@/model/political/states-generator";
import { commandLedgerOf } from "./command-ledger";
import { CommandOrders } from "./command-orders";
import { DEAL_KINDS } from "./deals";

const good = {
  i: 1,
  name: "Rations",
  value: 2,
  tags: [],
  unit: "ton",
  icon: "",
  color: "",
  carriage: 1,
  demandCoverage: { food: 3, utilities: 2, construction: 2, military: 2, luxury: 2 }
};

function makeState(overrides: Partial<State> = {}): State {
  return {
    i: 1,
    name: "Test Polity",
    capital: 1,
    burgs: 5,
    culture: 1,
    form: "Monarchy",
    rural: 10,
    urban: 0,
    economy: {
      ...noFinance(),
      budget: { court: 10, administration: 20, infrastructure: 20, military: 30, corruption: 10 }
    },
    ...overrides
  } as State;
}

beforeEach(() => {
  globalThis.options = {
    map: {
      goods: [good],
      graph: { width: 100, height: 100 }
    },
    generation: { setting: "astralImperium" }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [],
    burgs: [
      { i: 0 },
      { i: 1, name: "Capital", cell: 1, state: 1, x: 50, y: 50, population: 10, production: [[1, 10]] }
    ],
    states: [{ i: 0 }, makeState()],
    provinces: [{ i: 0 }, { i: 1, state: 1, burg: 1 }],
    cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "IMPCO", development: 70 }],
    markets: [],
    cells: {
      i: [0, 1],
      h: new Uint8Array([0, 30]),
      c: [[], []],
      state: new Uint16Array([0, 1]),
      province: new Uint16Array([0, 1]),
      culture: new Uint16Array([1, 1]),
      religion: new Uint16Array([1, 1]),
      f: new Uint8Array([0, 0]),
      burg: new Uint16Array([0, 1]),
      pop: new Uint16Array([0, 10]),
      development: new Uint8Array([0, 60])
    }
  } as unknown as typeof pack;
});

afterEach(() => vi.restoreAllMocks());

describe("command orders", () => {
  it("allocates command capacity as kept deals and records consumption", () => {
    CommandOrders.allocate();
    const state = pack.states[1];
    const ledger = commandLedgerOf(state);

    const kept = pack.deals.filter(deal => deal[3] === DEAL_KINDS.kept);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every(deal => deal[5] === 0 && deal[6] === 0)).toBe(true);
    expect(ledger.consumed).toBeDefined();
    const consumed = Object.values(ledger.consumed ?? {}).reduce(
      (total, goods) => total + Object.values(goods).reduce((sum, units) => sum + units, 0),
      0
    );
    expect(consumed).toBeGreaterThan(0);
  });

  it("does not allocate for market states", () => {
    pack.states[1].form = "Anarchy"; // effectiveEconomyMode returns market
    CommandOrders.allocate();
    expect(pack.deals.filter(deal => deal[3] === DEAL_KINDS.kept)).toHaveLength(0);
  });

  it("leaves a bucket short when the polity has no stockpile", () => {
    const state = pack.states[1];
    pack.burgs[1].production = [[1, 1]];
    const ledger = commandLedgerOf(state);
    for (const key of Object.keys(ledger.effective) as (keyof typeof ledger.effective)[]) ledger.effective[key] = 10;
    ledger.stockpile = 0;

    CommandOrders.allocate();
    expect(pack.deals.filter(deal => deal[3] === DEAL_KINDS.kept).length).toBeGreaterThan(0);
    expect(ledger.stockpile).toBe(0);
    expect(ledger.shortfall).toBeGreaterThan(0);
  });

  it("draws from the stockpile of stored output when current supply is short", () => {
    const state = pack.states[1];
    pack.burgs[1].production = [[1, 1]];
    const ledger = commandLedgerOf(state);
    for (const key of Object.keys(ledger.effective) as (keyof typeof ledger.effective)[]) ledger.effective[key] = 10;
    ledger.stockpile = 100;

    CommandOrders.allocate();
    expect(pack.deals.filter(deal => deal[3] === DEAL_KINDS.kept).length).toBeGreaterThan(0);
    expect(ledger.stockpile).toBeLessThan(100);
    expect(ledger.shortfall).toBe(0);
  });
});
