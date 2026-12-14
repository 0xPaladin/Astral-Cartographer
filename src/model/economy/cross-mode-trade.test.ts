import { beforeEach, describe, expect, it } from "vitest";
import { Accounts } from "@/model/economy/accounts";
import { DEAL_KINDS } from "@/model/economy/deals";
import { Goods } from "@/model/economy/goods-generator";
import { Markets } from "@/model/economy/markets-generator";
import { noFinance, type State } from "@/model/political/states-generator";
import { CrossModeTrade } from "./cross-mode-trade";

const good = { i: 1, name: "Rations", value: 2, tags: [], unit: "ton", icon: "", color: "", carriage: 1 };

function commandState(overrides: Partial<State> = {}): State {
  return {
    i: 1,
    name: "Command Core",
    capital: 1,
    burgs: 5,
    culture: 1,
    form: "Monarchy",
    rural: 10,
    urban: 0,
    economy: {
      ...noFinance(),
      mode: "command",
      command: { supplySecurity: 1 } as never
    },
    ...overrides
  } as State;
}

beforeEach(() => {
  globalThis.options = {
    map: { goods: [good], graph: { width: 100, height: 100 } },
    generation: { setting: "astralImperium" }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [
      [1, 2, 1, DEAL_KINDS.sale, 10, 2, 0, 0, 0],
      [1, 2, 1, DEAL_KINDS.input, 4, 2, 0, 0, 0]
    ],
    burgs: [{ i: 0 }, { i: 1, cell: 1, state: 1, x: 10, y: 10 }, { i: 2, cell: 2, state: 2, x: 20, y: 20 }],
    states: [
      { i: 0, name: "Neutrals", economy: noFinance() },
      commandState(),
      { i: 2, name: "Frontier", burgs: 1, capital: 2, economy: { ...noFinance(), mode: "market" } }
    ],
    markets: [{ i: 2, centerBurgId: 2, goods: {}, color: "#ffffff" }],
    cultures: [{ i: 0 }, { i: 1, name: "Terran" }],
    cells: {
      i: [0, 1, 2],
      h: new Uint8Array([0, 30, 30]),
      c: [[], [], []],
      state: new Uint16Array([0, 1, 2]),
      province: new Uint16Array([0, 0, 0]),
      culture: new Uint16Array([1, 1, 1]),
      religion: new Uint16Array([1, 1, 1]),
      f: new Uint8Array([0, 0, 0]),
      burg: new Uint16Array([0, 1, 2]),
      pop: new Uint16Array([0, 10, 10]),
      development: new Uint8Array([0, 60, 60])
    }
  } as unknown as typeof pack;
  Goods.sync();
  Markets.sync();
});

describe("cross-mode trade", () => {
  it("books exports and imports as a hard-currency flow", () => {
    const state = pack.states[1];
    const trade = Accounts.getTrade(1).partners.get(2)!;
    const flow = CrossModeTrade.settle(state);

    expect(flow.exports).toBeCloseTo(trade.exports, 2);
    expect(flow.imports).toBeCloseTo(trade.imports, 2);
    expect(flow.tariff).toBe(0);
    expect(flow.net).toBeCloseTo(trade.exports - trade.imports, 2);
    expect(flow.partners).toBe(1);
    expect(state.economy.command?.hardCurrencyFlow).toBe(flow.net);
    expect(state.economy.command?.hardCurrencyTariff).toBe(0);
  });

  it("turns a market partner's tariff into a hard-currency cost and supply friction", () => {
    pack.states[2].economy.tariffs = [{ states: [1], goods: "all", rate: 0.25 }];
    const state = pack.states[1];
    const trade = Accounts.getTrade(1).partners.get(2)!;
    const flow = CrossModeTrade.settle(state);

    expect(flow.net).toBeCloseTo(trade.exports - trade.imports * 1.25, 2);
    expect(flow.tariff).toBeCloseTo(trade.imports * 0.25, 2);
    expect(state.economy.command?.supplySecurity).toBeCloseTo(0.9, 5);
  });

  it("does not touch the command treasury or tax ledger", () => {
    const state = pack.states[1];
    state.economy.treasury = 999;
    state.economy.collected = 888;
    CrossModeTrade.settle(state);
    CrossModeTrade.bank(state, 90);
    expect(state.economy.treasury).toBe(999);
    expect(state.economy.collected).toBe(888);
  });

  it("banks a season of hard currency and records a deficit", () => {
    const state = pack.states[1];
    state.economy.command!.hardCurrencyFlow = 12;
    CrossModeTrade.bank(state, 90);
    expect(state.economy.hardCurrency).toBe(1080);
    expect(state.economy.command?.hardCurrencyShortfall).toBe(0);

    state.economy.hardCurrency = 50;
    state.economy.command!.hardCurrencyFlow = -100;
    CrossModeTrade.bank(state, 90);
    expect(state.economy.hardCurrency).toBe(0);
    expect(state.economy.command?.hardCurrencyShortfall).toBe(8950);
  });
});
