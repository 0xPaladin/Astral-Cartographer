// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/controllers", () => ({ Controllers: { StatesEditor: { refresh: vi.fn() } } }));
vi.mock("@/model/political/military-generator", () => ({ Military: { getUpkeep: () => 1 } }));
vi.mock("@/model/economy/state-orders", () => ({
  StateOrders: { getProvision: () => 1 },
  PROVISION_NEED: { infrastructure: 0.05, court: 0.08 }
}));

import { noFinance } from "@/model/political/states-generator";
import { StateBudgetEditor } from "./state-budget-editor";

const good = { i: 1, name: "Rations", value: 2, tags: [], unit: "ton", icon: "", color: "", carriage: 1 };

beforeEach(() => {
  document.body.innerHTML = `<div id="dialogs"></div><svg></svg>`;
  globalThis.options = {
    app: { mode: null },
    map: {
      goods: [good],
      graph: { width: 100, height: 100 },
      units: { money: { unit: "uncia" } }
    },
    generation: { setting: "astralImperium" }
  } as unknown as typeof options;
  globalThis.pack = {
    deals: [],
    markets: [],
    burgs: [{ i: 0 }, { i: 1, name: "Capital", cell: 1, state: 1, x: 50, y: 50, production: [[1, 10]] }],
    states: [
      { i: 0, name: "Neutrals", economy: noFinance() },
      {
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
        }
      }
    ],
    provinces: [{ i: 0 }, { i: 1, state: 1, burg: 1 }],
    cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "IMPCO", development: 70 }],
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

describe("StateBudgetEditor", () => {
  it("renders the command extraction and allocation form without credits", () => {
    StateBudgetEditor.open(1);
    const form = document.querySelector("#stateBudgetForm")!;

    expect(form.textContent).toContain("Extraction");
    expect(form.textContent).toContain("Capacity");
    expect(form.textContent).toContain("Allocation");
    expect(form.textContent).toContain("Leakage");
    expect(form.textContent).not.toContain("Sales Tax");
    expect(form.textContent).not.toContain("🟡");

    const select = form.querySelector<HTMLSelectElement>("#stateEconomyMode")!;
    expect(select).not.toBeNull();
    expect(select.value).toBe("default");
  });

  it("switches a polity to command and back from the mode selector", () => {
    const state = pack.states[1];
    StateBudgetEditor.open(1);
    const select = document.querySelector<HTMLSelectElement>("#stateEconomyMode")!;
    select.value = "command";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(state.economy.mode).toBe("command");
    expect(document.querySelector("#stateBudgetForm")?.textContent).toContain("Extraction");
  });

  it("keeps the market form for a market setting", () => {
    options.generation = { setting: "fantasy" } as typeof options.generation;
    StateBudgetEditor.open(1);
    const form = document.querySelector("#stateBudgetForm")!;

    expect(document.querySelector("#stateEconomyMode")).toBeNull();
    expect(form.textContent).toContain("Sales Tax");
    expect(form.textContent).not.toContain("Extraction rate");
  });
});
