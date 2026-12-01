// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/model/graph/pack-generator", () => ({ Pack: { markChanged: vi.fn() } }));
vi.mock("@/model/units", () => ({
  getArea: (rawArea: number): number => rawArea * 9, // distance scale 3
  getKmInDistanceUnit: () => 1.609344, // miles
  getDistanceUnitRatio: () => 1 / 1.609344
}));
vi.mock("@/model/economy/accounts", () => ({ Accounts: { ofState: vi.fn(() => null) } }));
vi.mock("@/model/political/stability", () => ({ Stability: { get: vi.fn(() => null) } }));
vi.mock("@/model/society/development-generator", () => ({ Development: { getAverages: vi.fn(() => []) } }));
vi.mock("@/model/economy/corruption", () => ({
  Corruption: { ofState: vi.fn(() => 0), getStateTendency: vi.fn(() => 0) }
}));
vi.mock("@/model/economy/goods-generator", () => ({ Goods: { get: vi.fn(() => undefined) } }));

import { KingdomSheet } from "./kingdom-sheet";

describe("KingdomSheet dialog", () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="dialogs"></div><svg id="viewbox"></svg>`;
    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        units: {
          distance: { unit: "mi", scale: 3 },
          population: { scale: 1000, urbanization: { rate: 0.2 } },
          area: { unit: "square" }
        },
        goods: []
      }
    });
    vi.stubGlobal("pack", {
      cells: {
        i: [1, 2, 3],
        h: [30, 25, 80],
        biome: [4, 4, 11],
        r: [0, 5, 0],
        f: [0, 0, 0],
        province: [1, 1, 2],
        state: [1, 1, 1],
        good: [0, 0, 0],
        burg: [0, 1, 0]
      },
      features: [],
      markers: [],
      provinces: [
        { i: 1, name: "Alsdorf", state: 1 },
        { i: 2, name: "Highlands", state: 1 }
      ],
      burgs: [
        { i: 0, name: "Neutral", state: 0, cell: 0, population: 0 },
        { i: 1, name: "Capital", state: 1, cell: 2, population: 1.2 }
      ],
      states: [
        { i: 0, name: "Neutrals", economy: { collected: 0 } },
        {
          i: 1,
          name: "Valoria",
          fullName: "Kingdom of Valoria",
          form: "Monarchy",
          capital: 1,
          color: "#ff0000",
          area: 500,
          cells: 10,
          rural: 5,
          urban: 2,
          alert: 1,
          neighbors: [],
          diplomacy: {},
          economy: { collected: 10 }
        }
      ]
    });
  });

  it("renders the creation view for a state without a sheet", () => {
    KingdomSheet.open(1);

    expect(document.getElementById("kingdomSheetDialog")).not.toBeNull();
    expect(document.getElementById("kingdomSheetHeader")?.textContent).toContain("No kingdom sheet");
    expect(document.getElementById("kingdomSheetName")).not.toBeNull();
    expect((document.getElementById("kingdomSheetName") as HTMLInputElement).value).toBe("Valoria");
    expect(document.getElementById("kingdomSheetCreate")).not.toBeNull();
  });

  it("founds a kingdom from the suggestions and shows the overview", () => {
    KingdomSheet.open(1);
    document.getElementById("kingdomSheetCreate")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const kingdom = (pack.states[1] as { kingdom?: { name: string; version: number } }).kingdom;
    expect(kingdom).toBeTruthy();
    expect(kingdom!.name).toBe("Valoria");
    expect(kingdom!.version).toBe(1);
    expect(document.getElementById("kingdomSheetBody")?.textContent).toContain("Kingdom skills");
    expect(document.getElementById("kingdomSheetHeader")?.textContent).not.toContain("No kingdom sheet");
  });

  it("shows read-only status, territory and settlements tabs", () => {
    KingdomSheet.open(1);
    document.getElementById("kingdomSheetCreate")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const click = (selector: string): void =>
      document.querySelector(selector)!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    click('#kingdomSheetDialog [data-tab="status"]');
    expect(document.getElementById("kingdomSheetBody")?.textContent).toContain("Resource Dice");
    expect(document.getElementById("kingdomSheetBody")?.textContent).toContain("Corruption");

    click('#kingdomSheetDialog [data-tab="territory"]');
    const territory = document.getElementById("kingdomSheetBody")?.textContent ?? "";
    expect(territory).toContain("Alsdorf");
    expect(territory).toContain("Highlands");

    click('#kingdomSheetDialog [data-tab="settlements"]');
    expect(document.getElementById("kingdomSheetBody")?.textContent).toContain("Capital");
  });

  it("syncs from the map and removes the sheet via the footer", () => {
    KingdomSheet.open(1);
    document.getElementById("kingdomSheetCreate")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    document.getElementById("kingdomSheetSync")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect((pack.states[1] as { kingdom?: { rp: number } }).kingdom).toBeTruthy();

    document.getElementById("kingdomSheetRemove")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const confirmButton = [...document.querySelectorAll<HTMLButtonElement>(".dialog-window button")].find(
      button => button.textContent === "Remove"
    );
    expect(confirmButton).toBeTruthy();
    confirmButton!.click();
    expect((pack.states[1] as { kingdom?: unknown }).kingdom).toBeUndefined();
  });
});
