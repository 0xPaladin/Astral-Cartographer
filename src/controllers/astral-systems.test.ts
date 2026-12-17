// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({ Layers: { show: vi.fn(), hide: vi.fn(), draw: vi.fn(), isOn: () => false } }));
vi.mock("@/ui/tooltips", () => ({ tip: vi.fn(), clearMainTip: vi.fn() }));
vi.mock("@/ui/dialog/highlighting", () => ({ applyLineHighlighting: vi.fn() }));
vi.mock("@/ui/map/zoom", () => ({ zoomTo: vi.fn() }));
vi.mock("@/renderers/draw-emblems", () => ({ removeEmblem: vi.fn() }));
vi.mock("@/controllers", () => ({
  Controllers: {
    AstralSystemEditor: { open: vi.fn() },
    BurgEconomyOverview: { open: vi.fn() },
    EconomyOverview: { openSystemCapacity: vi.fn() },
    MarketOverview: { open: vi.fn() }
  }
}));
vi.mock("@/shell/shell-state", () => ({
  astralShell: {
    setSectorSystemRegime: vi.fn()
  }
}));
vi.mock("@/model/economy/system-economy", () => ({
  SystemEconomy: { refresh: vi.fn(), get: vi.fn(() => undefined) }
}));
vi.mock("@/model/economy/prosperity", () => ({
  Prosperity: { getBurg: vi.fn(() => undefined) }
}));
vi.mock("@/model/system/system-stats", () => ({
  forSystemBurg: vi.fn(() => undefined)
}));

const csvDownload = vi.fn();
vi.mock("@/services/io/csv", () => ({
  Csv: { download: (...args: unknown[]) => csvDownload(...args) }
}));

import { dialogState } from "@/ui/dialog/state";
import { AstralSystems } from "./astral-systems";

describe("AstralSystems overview", () => {
  beforeEach(() => {
    csvDownload.mockReset();
    dialogState.remove("astralSystems", "filters");
    dialogState.remove("astralSystems", "sorting");
    dialogState.remove("astralSystems", "columns");

    document.body.innerHTML = `<div id="dialogs"></div>`;
    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        seed: "Overview-Seed",
        graph: { width: 1000, height: 1000 },
        eras: [
          { level: 0, name: "Pre-FTL" },
          { level: 50, name: "FTL" }
        ],
        units: { population: { scale: 1000, urbanization: { rate: 1 } }, money: { unit: "Cr" } }
      },
      generation: { setting: "astralTrek" }
    });
    vi.stubGlobal("pack", {
      cells: {
        c: [[1], [0]],
        state: [1, 1],
        province: [0, 0],
        religion: [1, 1],
        development: [80, 50],
        routes: [{}, {}]
      },
      cultures: [
        { i: 0, name: "Wild" },
        { i: 1, name: "Terran", development: 80 }
      ],
      states: [
        { i: 0, name: "Independent" },
        { i: 1, name: "Solis", capital: 1, culture: 1 }
      ],
      religions: [{ i: 0 }, { i: 1 }],
      provinces: [{ i: 0 }],
      markets: [],
      markers: [],
      burgs: [
        0,
        {
          i: 1,
          name: "Sol",
          cell: 0,
          x: 10,
          y: 10,
          population: 20,
          state: 1,
          culture: 1,
          capital: 1,
          port: 1,
          systemHook: "fleet-anchorage"
        },
        {
          i: 2,
          name: "Vega",
          cell: 1,
          x: 50,
          y: 50,
          population: 5,
          state: 1,
          culture: 1,
          systemHook: "black-bazaar"
        }
      ]
    });
  });

  it("renders the Reason column, filters by hook name, and exports Reason to CSV", () => {
    AstralSystems.open();

    const reasonHeader = document.querySelector('#astralSystems [data-col="reason"]');
    expect(reasonHeader).toBeTruthy();

    const rows = [...document.querySelectorAll<HTMLElement>("#astralBody > .states")];
    expect(rows).toHaveLength(2);
    const solRow = rows.find(r => r.dataset.name === "Sol")!;
    const reasonInput = solRow.querySelector<HTMLInputElement>('input[data-col="reason"]')!;
    expect(reasonInput.value).toBe("⚓ Fleet Anchorage");

    // Search filters by hook name
    const search = document.getElementById("astralSearch") as HTMLInputElement;
    search.value = "bazaar";
    search.dispatchEvent(new Event("input"));
    vi.useFakeTimers();
    search.dispatchEvent(new Event("input"));
    vi.advanceTimersByTime(150);
    vi.useRealTimers();

    const filteredRows = [...document.querySelectorAll<HTMLElement>("#astralBody > .states")];
    expect(filteredRows).toHaveLength(1);
    expect(filteredRows[0].dataset.name).toBe("Vega");

    // CSV export includes Reason column
    document.getElementById("astralExport")!.click();
    expect(csvDownload).toHaveBeenCalledTimes(1);
    const [title, columns, dataRows] = csvDownload.mock.calls[0] as [string, string[], unknown[][]];
    expect(title).toBe("Star Systems");
    const reasonIdx = columns.indexOf("Reason");
    expect(reasonIdx).toBeGreaterThan(-1);
    expect(dataRows[0][reasonIdx]).toBe("Fleet Anchorage");
    expect(dataRows[1][reasonIdx]).toBe("Black Bazaar");
    const effectsIdx = columns.indexOf("Development Effects");
    expect(effectsIdx).toBeGreaterThan(-1);
    expect(dataRows[0][effectsIdx]).toBe("");
    expect(dataRows[1][effectsIdx]).toBe("");
  });
});
