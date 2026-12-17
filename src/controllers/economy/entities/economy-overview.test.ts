// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/controllers", () => ({
  Controllers: { StateBudgetEditor: { open: vi.fn() }, StabilityOverview: { open: vi.fn() } }
}));
vi.mock("@/model/system/system-stats", () => ({ forState: () => undefined }));
vi.mock("@/model/economy/state-orders", () => ({
  StateOrders: { getProvision: () => 1, getInfrastructure: () => new Map() },
  PROVISION_NEED: { infrastructure: 0.05, court: 0.08 }
}));
vi.mock("@/model/political/stability", () => ({
  Stability: {
    getProvince: () => ({ stability: 0.7, parts: {} }),
    getProvinces: () => [],
    get: () => ({ stability: 0.7, parts: {} })
  }
}));

import { Accounts, type ProvinceAccounts, type StateAccounts } from "@/model/economy/accounts";
import { SystemEconomy } from "@/model/economy/system-economy";
import { noFinance } from "@/model/political/states-generator";
import { Csv } from "@/services/io/csv";
import { getProvinceFigures, getStateFigures, PROVINCE_FIGURES, STATE_FIGURES } from "@/ui/economy-view";
import { EconomyOverview } from "./economy-overview";

const good = { i: 1, name: "Rations", value: 2, tags: [], unit: "ton", icon: "", color: "", carriage: 1 };

const accounts = {
  people: 10,
  urbanPeople: 0,
  product: 10,
  wealth: 1,
  prosperity: 0.6,
  taxes: 0,
  burgWealth: [],
  levels: { urban: new Array(10).fill(0), rural: new Array(10).fill(0) },
  living: { urban: null, rural: null }
} as unknown as StateAccounts;

const provinceAccounts = {
  people: 10,
  urbanPeople: 0,
  product: 10,
  wealth: 1,
  prosperity: 0.5,
  taxes: { salesTax: 0, tariffs: 0, pollTax: 0, marketFees: 0 },
  output: [],
  burgWealth: [],
  levels: { urban: new Array(10).fill(0), rural: new Array(10).fill(0) },
  living: { urban: null, rural: null }
} as unknown as ProvinceAccounts;

function makeSystemLedger() {
  return {
    burgId: 1,
    stateId: 1,
    mode: "command" as const,
    profileId: "imperium",
    people: 1_000_000,
    peopleMillions: 1,
    productivity: 2,
    gross: 2,
    frictionRate: 0.1,
    friction: 0.2,
    distributable: 1.8,
    upkeep: { population: 0.2, infrastructure: 0.1, garrison: 0, station: 0, total: 0.3 },
    upkeepPaid: 0.3,
    shortage: 0,
    net: 1.5,
    stockpile: 0,
    stockpileDays: 0,
    access: 0.8,
    unrest: 0.1,
    frictionBreakdown: {
      reach: 0.05,
      corruption: 0.05,
      admin: 0.1,
      reachRate: 0.025,
      corruptionRate: 0.025,
      adminRate: 0.05,
      capped: false
    },
    adjustments: { faction: 0, user: 0, sim: 0 },
    prosperityBreakdown: {
      needsMet: 1,
      comfort: 1.5,
      variety: 1.9,
      infrastructure: 0.5,
      needsFloor: 0.8,
      accessFloor: 0.65,
      shortageRatio: 0,
      shortageUnrest: 0,
      sizeUnrest: 0,
      unrestMultiplier: 1.1,
      factionAccess: 0,
      factionUnrest: 0,
      developmentAccess: 0,
      developmentUnrest: 0
    }
  };
}

beforeEach(() => {
  document.body.innerHTML = `<div id="dialogs"></div><svg></svg>`;
  globalThis.options = {
    app: { mode: null },
    map: {
      goods: [good],
      graph: { width: 100, height: 100 },
      units: {
        money: { unit: "uncia" },
        population: { scale: 1, urbanization: { rate: 1 } }
      }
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

  vi.spyOn(Accounts, "ofState").mockReturnValue(accounts);
  vi.spyOn(Accounts, "ofProvince").mockReturnValue(provinceAccounts);
  vi.spyOn(Accounts, "getWorld").mockReturnValue(accounts);
  vi.spyOn(Accounts, "getBudget").mockReturnValue({
    salesTax: 0,
    tariffs: 0,
    pollTax: 0,
    marketFees: 0
  } as unknown as ReturnType<typeof Accounts.getBudget>);
  vi.spyOn(Accounts, "getTrade").mockReturnValue({
    exports: 0,
    imports: 0,
    partners: new Map(),
    exported: [],
    imported: [],
    exportedUnits: [],
    importedUnits: []
  });
  const systemLedger = makeSystemLedger() as never;
  vi.spyOn(SystemEconomy, "get").mockReturnValue(systemLedger);
  vi.spyOn(SystemEconomy, "all").mockReturnValue([systemLedger]);
});

describe("EconomyOverview command state", () => {
  it("shows the reordered cards, system population total and Access bar in Budget priorities", () => {
    EconomyOverview.open("state", 1);
    const body = document.querySelector("#stateEconomy1Body")!;
    const labels = [...body.querySelectorAll(".cards .label")].map(el => el.textContent?.trim());

    expect(labels).toEqual([
      "Economy",
      "State size",
      "Population",
      "Net pool",
      "Upkeep",
      "Supply security",
      "Prosperity",
      "Unrest",
      "Hard currency"
    ]);
    const popCard = [...body.querySelectorAll(".cards .card")].find(
      el => el.querySelector(".label")?.textContent?.trim() === "Population"
    );
    expect(popCard?.querySelector(".value")?.textContent).toBe("1M");
    expect(body.textContent).toContain("Budget priorities");
    expect(body.textContent).toContain("Pool");
    expect(body.textContent).toContain("80%");
    const accessRow = [...body.querySelectorAll(".row.budget")].find(
      el => el.querySelector(".name")?.textContent?.trim() === "Access"
    );
    expect(accessRow).toBeTruthy();
    expect(accessRow?.textContent).toContain("80%");
    expect(accessRow?.lastElementChild?.textContent?.trim()).toBe("");
    expect(body.textContent).not.toContain("Gross");
    expect(body.textContent).not.toContain("Friction");
    expect(body.textContent).not.toContain("Local upkeep");
    expect(body.textContent).not.toContain("System contributions");
    expect(body.textContent).not.toContain("Total population");
    expect(body.textContent).not.toContain("Stockpile");
    expect(body.textContent).not.toContain("Sales tax");
  });

  it("opens the system capacity dialog with breakdowns, adjustments and prosperity without state panels", () => {
    EconomyOverview.openSystemCapacity(1);
    const body = document.querySelector("#systemCapacity1Body")!;

    expect(body.textContent).toContain("People");
    expect(body.textContent).toContain("Productivity");
    expect(body.textContent).toContain("Gross");
    expect(body.textContent).toContain("Friction & Upkeep");
    expect(body.textContent).toContain("Reach friction");
    expect(body.textContent).toContain("Population upkeep");
    expect(body.textContent).toContain("Adjustments");
    expect(body.textContent).toContain("Distributable");
    expect(body.textContent).toContain("Local upkeep");
    expect(body.textContent).toContain("Net");
    expect(body.textContent).toContain("Shortage");
    expect(body.textContent).toContain("Prosperity");
    const pros = body.querySelector("#systemCapacityProsperity1")!;
    expect(pros.textContent).toContain("Comfort");
    expect(pros.textContent).toContain("Variety");
    expect(pros.textContent).toContain("• Shortage");
    expect(pros.textContent).toContain("• Size");
    expect(pros.textContent).toContain("• Profile");
    expect(pros.textContent).not.toContain("Access");
    expect(pros.textContent).not.toContain("Access floor");
    expect(pros.textContent).not.toContain("Needs met");
    expect(pros.textContent).not.toContain("Infrastructure");
    expect(body.textContent).not.toContain("Budget priorities");
    expect(body.textContent).not.toContain("Starbase capacity");
    expect(body.textContent).not.toContain("Revenue and expenses");
  });

  it("shows development contributions, upkeep lines and CSV rows in the system capacity dialog", () => {
    const base = makeSystemLedger();
    const summary = {
      productivityPct: 0.05,
      capacityFlat: 0,
      corruptionPoints: 0,
      adminFrictionDelta: 0,
      reachPct: 0,
      frictionRateDelta: 0.01,
      populationUpkeepPct: 0,
      infrastructureUpkeepPct: 0,
      garrisonUpkeepFlat: 0,
      stationUpkeepFlat: 0.2,
      upkeepFlat: 0,
      unrestFlat: -0.01,
      unrestPct: 0,
      accessFlat: 0.02,
      infrastructureProvision: 0,
      stockpileDays: 14,
      lines: [
        {
          developmentId: "dev-1",
          defId: "smithy",
          name: "Smithy",
          status: "active" as const,
          tier: "station" as const,
          scale: 1,
          effects: { productivityPct: 0.05, accessFlat: 0.02, unrestFlat: -0.01, stationUpkeepFlat: 0.2 }
        }
      ]
    };
    vi.mocked(SystemEconomy.get).mockReturnValue({
      ...base,
      upkeep: { ...base.upkeep, station: 0.2, general: 0.05, total: base.upkeep.total + 0.25 },
      frictionBreakdown: { ...base.frictionBreakdown!, development: 0.02, developmentRate: 0.01 },
      stockpileDays: 14,
      development: summary,
      prosperityBreakdown: { ...base.prosperityBreakdown!, developmentAccess: 0.02, developmentUnrest: -0.01 }
    });
    const csv = vi.spyOn(Csv, "download").mockImplementation(() => {});

    EconomyOverview.openSystemCapacity(1);
    const body = document.querySelector("#systemCapacity1Body")!;
    expect(body.textContent).toContain("Development friction (1%)");
    expect(body.textContent).toContain("Station upkeep");
    expect(body.textContent).toContain("General upkeep");
    expect(body.textContent).toContain("Developments");
    expect(body.textContent).toContain("Smithy · Production");
    expect(body.textContent).toContain("Development prosperity");
    expect(body.textContent).toContain("Development");
    expect(body.querySelector('[data-tip*="Stockpile cap: 14 days"]')).toBeTruthy();

    document.getElementById("systemCapacity1Export")!.click();
    expect(csv).toHaveBeenCalledTimes(1);
    const [, , rows] = csv.mock.calls[0] as [string, string[], [string, string, string | number][]];
    expect(rows).toContainEqual(["Development", "Production", "+5%"]);
    expect(rows).toContainEqual(["Development contribution", "Smithy · Production", "+5%"]);
    expect(rows).toContainEqual(["Upkeep", "General", 0.05]);
    expect(rows).toContainEqual(["System", "Stockpile Days", 14]);
  });

  it("shows the command capacity share in a province without credits", () => {
    EconomyOverview.open("province", 1);
    const body = document.querySelector("#provinceEconomy1Body")!;

    expect(body.textContent).toContain("Province share");
    expect(body.textContent).toContain("Access and supply");
    expect(body.textContent).not.toContain("Taxes paid");
    expect(body.textContent).not.toContain("🟡");
  });

  it("exports mode-aware state and province figures", () => {
    const stateValues = getStateFigures(1);
    expect(stateValues).toHaveLength(STATE_FIGURES.length);
    expect(stateValues[0]).toBe("command");
    for (const column of [
      "Capacity",
      "Extraction",
      "Leakage %",
      "Supply Security %",
      "Access %",
      "Stockpile",
      "Hard Currency"
    ]) {
      expect(stateValues[STATE_FIGURES.indexOf(column)]).not.toBe("");
    }

    const provinceValues = getProvinceFigures(1);
    expect(provinceValues).toHaveLength(PROVINCE_FIGURES.length);
    expect(provinceValues[0]).toBe("command");
    expect(provinceValues[PROVINCE_FIGURES.indexOf("Capacity")]).not.toBe("");

    pack.states[1].economy.mode = "market";
    const marketValues = getStateFigures(1);
    expect(marketValues[0]).toBe("market");
    expect(marketValues[STATE_FIGURES.indexOf("Capacity")]).toBe("");
  });
});
