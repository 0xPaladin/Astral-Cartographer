import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Accounts } from "@/model/economy/accounts";
import { Corruption } from "@/model/economy/corruption";
import { accessFromParts } from "@/model/economy/prosperity";
import { noFinance, type State } from "@/model/political/states-generator";
import {
  capacityOfBurg,
  capacityOfProvince,
  capacityOfState,
  commandLedgerOf,
  defaultExtractionRate,
  POST_SCARCITY_ACCESS_FLOOR,
  POST_SCARCITY_NEEDS_FLOOR,
  POST_SCARCITY_STOCKPILE_DAYS
} from "./command-ledger";

const good = { i: 1, name: "Rations", value: 2, tags: [], unit: "ton", icon: "", color: "", carriage: 1 };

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
    burgs: [{ i: 0 }, { i: 1, name: "Capital", cell: 1, state: 1, x: 50, y: 50, production: [[1, 10]] }],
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

afterEach(() => vi.unstubAllGlobals());

describe("command ledger", () => {
  it("derives capacity from base-value output and development", () => {
    expect(capacityOfState(1)).toBeCloseTo(22, 5); // 10 units × 2 × (0.5 + 0.6)
    expect(capacityOfProvince(1)).toBeCloseTo(22, 5);
    expect(capacityOfBurg(1)).toBeCloseTo(22, 5);
  });

  it("splits capacity into extraction, allocation, leakage and reserve", () => {
    const state = globalThis.pack.states[1];
    const ledger = commandLedgerOf(state);

    expect(ledger.extractionRate).toBeCloseTo(0.45, 5);
    expect(ledger.extraction).toBeCloseTo(9.9, 5);
    expect(ledger.allocated.court).toBeCloseTo(0.99, 5);
    expect(ledger.allocated.administration).toBeCloseTo(1.98, 5);
    expect(ledger.allocated.infrastructure).toBeCloseTo(1.98, 5);
    expect(ledger.allocated.military).toBeCloseTo(2.97, 5);
    expect(ledger.effective.court).toBeLessThanOrEqual(ledger.allocated.court);
    expect(ledger.leaked).toBeGreaterThanOrEqual(0);
    expect(ledger.stockpile).toBe(0);
    expect(ledger.surplus).toBeCloseTo(
      ledger.extraction -
        (ledger.effective.court +
          ledger.effective.administration +
          ledger.effective.infrastructure +
          ledger.effective.military),
      5
    );
    expect(state.economy.command).toBe(ledger);
  });

  it("uses the mode and form defaults for extraction", () => {
    const state = globalThis.pack.states[1];
    expect(defaultExtractionRate(state, "command")).toBeCloseTo(0.45, 5);
    expect(defaultExtractionRate({ ...state, form: "Despotate" }, "command")).toBeCloseTo(0.55, 5);
    expect(defaultExtractionRate({ ...state, form: "Republic" }, "command")).toBeCloseTo(0.4, 5);
    expect(defaultExtractionRate(state, "post-scarcity")).toBeCloseTo(0.75, 5);
    expect(defaultExtractionRate(state, "market")).toBe(0);
  });

  it("reads a state's explicit extraction rate", () => {
    const state = globalThis.pack.states[1];
    state.economy.extractionRate = 0.6;
    const ledger = commandLedgerOf(state);
    expect(ledger.extractionRate).toBeCloseTo(0.6, 5);
    expect(ledger.extraction).toBeCloseTo(13.2, 5);
  });

  it("keeps supply security at one without imports, risk or blockades", () => {
    const ledger = commandLedgerOf(globalThis.pack.states[1]);
    expect(ledger.supplySecurity).toBeCloseTo(1, 5);
  });

  it("floors post-scarcity access, halves its drag and seeds a capacity buffer", () => {
    const state = globalThis.pack.states[1];
    state.economy.mode = "post-scarcity";
    state.economy.extractionRate = 0.75;
    vi.spyOn(Accounts, "ofState").mockReturnValue({
      prosperity: 0.4,
      living: {
        urban: null,
        rural: { people: 10, needs: 0.5, comfort: 5, variety: 4, infrastructure: 0.5, prosperity: 0.4 }
      }
    } as never);
    vi.spyOn(Corruption, "ofState").mockReturnValue(20);

    const ledger = commandLedgerOf(state);

    expect(ledger.access).toBeCloseTo(
      Math.max(POST_SCARCITY_ACCESS_FLOOR, accessFromParts(0.5, 5, 4, 0.5, POST_SCARCITY_NEEDS_FLOOR)),
      5
    );
    expect(ledger.extraction).toBeCloseTo(16.5, 5);
    const allocated = Object.values(ledger.allocated).reduce((sum, value) => sum + value, 0);
    expect(ledger.leaked).toBeCloseTo(allocated * 0.08, 5); // 20% drag capped at 8%
    const effective = Object.values(ledger.effective).reduce((sum, value) => sum + value, 0);
    expect(ledger.stockpile).toBeCloseTo(effective * POST_SCARCITY_STOCKPILE_DAYS, 5);
  });
});
