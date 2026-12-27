// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({ Layers: { show: vi.fn(), hide: vi.fn(), isOn: () => false } }));
vi.mock("@/ui/tooltips", () => ({ tip: vi.fn(), clearMainTip: vi.fn(), loadingTip: { start: vi.fn(), end: vi.fn() } }));
vi.mock("@/ui/map/viewbox-events", () => ({ applyDefaultViewboxEvents: vi.fn() }));
vi.mock("@/ui/dialog/highlighting", () => ({ applyLineHighlighting: vi.fn() }));
vi.mock("@/ui/map/annex-mode", () => ({
  createAnnexMode: () => ({ toggle: vi.fn(), exit: vi.fn() })
}));
vi.mock("@/controllers", () => ({
  Controllers: {
    StyleEditor: { open: vi.fn() },
    ColorPicker: { open: vi.fn(), close: vi.fn() },
    EmblemsEditor: { open: vi.fn() },
    BurgsOverview: { open: vi.fn() },
    NotesEditor: { open: vi.fn() },
    KingdomSheet: { open: vi.fn() }
  }
}));
vi.mock("@/renderers/draw-emblems", () => ({ redrawEmblem: vi.fn(), removeEmblem: vi.fn() }));
vi.mock("@/renderers/emblems/renderer", () => ({ EmblemRenderer: { trigger: vi.fn() } }));
vi.mock("@/renderers/overlays/fogging", () => ({ fog: vi.fn(), unfog: vi.fn() }));
vi.mock("@/ui/map/highlight", () => ({ highlightElement: vi.fn(), highlightOutline: vi.fn() }));

import { SystemEconomy } from "@/model/economy/system-economy";
import { noFinance, States } from "@/model/political/states-generator";
import { dialogState } from "@/ui/dialog/state";
import { StatesEditor } from "./states-editor";

describe("StatesEditor", () => {
  beforeEach(() => {
    dialogState.remove("statesEditor", "filters");
    dialogState.remove("statesEditor", "sorting");
    dialogState.remove("statesEditor", "columns");

    document.body.innerHTML = /* html */ `<div id="dialogs"></div><svg id="viewbox"><g id="deftemp"><g id="fog"></g></g></svg>`;
    Object.assign(States, {
      collectStatistics: vi.fn(),
      setLocked: vi.fn()
    });
    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        graph: { width: 1000, height: 1000 },
        units: {
          distance: { scale: 1, unit: "mi" },
          population: { scale: 1000, urbanization: { rate: 0.2 } },
          area: { scale: 1, unit: "mi2" },
          money: { unit: "uncia" }
        }
      }
    });
    vi.stubGlobal("pack", {
      cells: {
        i: [0, 1, 2],
        state: [0, 1, 2],
        h: [20, 25, 30],
        development: [0, 0, 0]
      },
      burgs: [
        { i: 0, name: "Neutral Burg", x: 0, y: 0 },
        { i: 1, name: "Capital One", x: 10, y: 20 },
        { i: 2, name: "Capital Two", x: 30, y: 40 }
      ],
      cultures: [
        { i: 0, name: "Generic" },
        { i: 1, name: "Culture One" },
        { i: 2, name: "Culture Two" }
      ],
      states: [
        { i: 0, name: "Neutrals", cells: 5, area: 50, burgs: 0, economy: noFinance(), tags: [] },
        {
          i: 1,
          name: "Valoria",
          fullName: "Kingdom of Valoria",
          formName: "Kingdom",
          color: "#ff0000",
          capital: 1,
          culture: 1,
          alignment: "lawful",
          cells: 10,
          area: 100,
          burgs: 1,
          rural: 10,
          urban: 5,
          economy: { ...noFinance(), treasury: 100, stash: 5000 },
          type: "Generic",
          expansionism: 1,
          tags: ["coastal", "naval"]
        },
        {
          i: 2,
          name: "Oakhaven",
          fullName: "Duchy of Oakhaven",
          formName: "Duchy",
          color: "#00ff00",
          capital: 2,
          culture: 2,
          cells: 8,
          area: 80,
          burgs: 1,
          rural: 8,
          urban: 2,
          economy: { ...noFinance(), treasury: 50 },
          type: "Generic",
          expansionism: 1.2,
          tags: ["inland", "trade"]
        }
      ]
    });
  });

  it("renders search bar and table with tags column", () => {
    StatesEditor.open();

    const searchInput = document.getElementById("statesSearch") as HTMLInputElement;
    expect(searchInput).not.toBeNull();

    const header = document.getElementById("statesEditorHeader");
    const tagsCol = header?.querySelector('[data-col="tags"]');
    expect(tagsCol).not.toBeNull();
    expect(header?.querySelector('[data-col="stash"]')).not.toBeNull();
    expect(header?.querySelector('[data-col="roster"]')).toBeNull();
    expect(document.querySelector("#statesBodySection .stateRoster")).toBeNull();
    expect(header?.querySelector("#statesEditorColumnsButton")).not.toBeNull();

    const rows = document.querySelectorAll("#statesBodySection .states");
    expect(rows).toHaveLength(3); // Neutrals + 2 states

    const valoriaRow = document.querySelector('#statesBodySection .states[data-id="1"]');
    const tagsInput = valoriaRow?.querySelector(".stateTags") as HTMLInputElement;
    expect(tagsInput).not.toBeNull();
    expect(tagsInput.value).toBe("coastal, naval");

    const stashCell = valoriaRow?.querySelector(".stateStash");
    expect(stashCell).not.toBeNull();
    expect(stashCell?.textContent).toContain("5");
  });

  it("opens in a dialog window and tears it down on close", async () => {
    const { Controllers } = await import("@/controllers");
    StatesEditor.open();

    const window = document.getElementById("statesEditor")?.closest(".dialog-window");
    expect(window?.querySelector(".dialog-title")?.textContent).toBe("States Editor");

    window?.querySelector<HTMLElement>(".dialog-titlebar-close")?.click();
    expect(document.getElementById("statesEditor")).toBeNull();
    expect(document.querySelector(".dialog-window")).toBeNull();
    expect(Controllers.ColorPicker.close).toHaveBeenCalled();
  });

  it("filters states by name via search bar", () => {
    StatesEditor.open();

    const searchInput = document.getElementById("statesSearch") as HTMLInputElement;
    searchInput.value = "valoria";
    searchInput.dispatchEvent(new Event("input"));

    const rows = document.querySelectorAll("#statesBodySection .states");
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute("data-id")).toBe("1");
  });

  it("filters states by tag via search bar", () => {
    StatesEditor.open();

    const searchInput = document.getElementById("statesSearch") as HTMLInputElement;
    searchInput.value = "trade";
    searchInput.dispatchEvent(new Event("input"));

    const rows = document.querySelectorAll("#statesBodySection .states");
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute("data-id")).toBe("2");
  });

  it("filters states specifically by tag when prefixed with #", () => {
    StatesEditor.open();

    const searchInput = document.getElementById("statesSearch") as HTMLInputElement;
    searchInput.value = "#naval";
    searchInput.dispatchEvent(new Event("input"));

    const rows = document.querySelectorAll("#statesBodySection .states");
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute("data-id")).toBe("1");
  });

  it("updates state tags on tag input change", () => {
    StatesEditor.open();

    const valoriaRow = document.querySelector('#statesBodySection .states[data-id="1"]') as HTMLElement;
    const tagsInput = valoriaRow.querySelector(".stateTags") as HTMLInputElement;
    tagsInput.value = "empire, militarist, coastal";
    tagsInput.dispatchEvent(new Event("change", { bubbles: true }));

    expect(pack.states[1].tags).toEqual(["empire", "militarist", "coastal"]);
    expect(tagsInput.value).toBe("empire, militarist, coastal");
    expect(valoriaRow.dataset.tags).toBe("empire, militarist, coastal");
  });

  it("renders an alignment dropdown and updates the state's alignment on change", () => {
    StatesEditor.open();

    const valoriaRow = document.querySelector('#statesBodySection .states[data-id="1"]') as HTMLElement;
    const select = valoriaRow.querySelector<HTMLSelectElement>('select.stateAlignment[data-col="alignment"]');
    expect(select).not.toBeNull();
    expect(select!.value).toBe("lawful");

    select!.value = "chaotic";
    select!.dispatchEvent(new Event("change", { bubbles: true }));

    expect((pack.states[1] as { alignment?: string }).alignment).toBe("chaotic");
    expect(valoriaRow.dataset.alignment).toBe("chaotic");
    expect(select!.style.color).toBeTruthy();
  });

  it("renders the kingdom sheet pencil next to the notes icon and opens the sheet on click", async () => {
    const { Controllers } = await import("@/controllers");
    StatesEditor.open();

    const valoriaRow = document.querySelector('#statesBodySection .states[data-id="1"]') as HTMLElement;
    const pencil = valoriaRow.querySelector<HTMLElement>('span[data-col="kingdom"].icon-pencil');
    expect(pencil).not.toBeNull();
    // the pencil sits immediately to the left of the notes icon
    expect(pencil!.nextElementSibling?.matches('[data-col="note"]')).toBe(true);
    // no sheet yet: rendered inactive
    expect(pencil!.classList.contains("inactive")).toBe(true);

    pencil!.click();
    expect(Controllers.KingdomSheet.open).toHaveBeenCalledWith(1);

    const neutralsRow = document.querySelector('#statesBodySection .states[data-id="0"]') as HTMLElement;
    expect(neutralsRow.querySelector('div[data-col="kingdom"]')).not.toBeNull();
  });

  it("activates the kingdom pencil from state.fateKingdom when ruleSystem is fate", () => {
    (options.map as { ruleSystem?: string }).ruleSystem = "fate";
    (pack.states[1] as { fateKingdom?: { name: string } }).fateKingdom = { name: "FATE Valoria" };
    StatesEditor.open();

    const valoriaRow = document.querySelector('#statesBodySection .states[data-id="1"]') as HTMLElement;
    const pencil = valoriaRow.querySelector<HTMLElement>('span[data-col="kingdom"].icon-pencil')!;
    expect(pencil.classList.contains("inactive")).toBe(false);
    expect(pencil.dataset.tip).toContain("FATE Valoria");
  });

  it("sets a state's economy mode from the editor", () => {
    options.generation = { setting: "astralImperium" } as typeof options.generation;
    pack.states[1].burgs = 5;
    StatesEditor.open();

    const select = document.querySelector<HTMLSelectElement>(
      '#statesBodySection .states[data-id="1"] select.stateEconomyMode'
    )!;
    expect(select).not.toBeNull();
    select.value = "command";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(pack.states[1].economy.mode).toBe("command");
  });

  it("shows net pool, reserve balance, dash tax burden, gross leakage and system prosperity for non-market states", () => {
    options.generation = { setting: "astralImperium" } as typeof options.generation;
    pack.states[1].economy.mode = "command";
    vi.spyOn(SystemEconomy, "refresh").mockImplementation(() => {});
    vi.spyOn(SystemEconomy, "all").mockReturnValue([
      {
        burgId: 1,
        stateId: 1,
        mode: "command",
        profileId: "imperium",
        people: 2_000_000,
        peopleMillions: 2,
        productivity: 2,
        gross: 10,
        frictionRate: 0.2,
        friction: 2,
        distributable: 8,
        upkeep: { population: 5, infrastructure: 1, garrison: 0, station: 0, total: 6 },
        upkeepPaid: 6,
        shortage: 0,
        net: 2,
        stockpile: 99,
        access: 0.72,
        unrest: 0.05
      } as never
    ]);

    StatesEditor.open();
    const row = document.querySelector<HTMLElement>('#statesBodySection .states[data-id="1"]')!;
    expect(row.querySelector('[data-col="burden"]')?.textContent?.trim()).toBe("—");
    // gross=10, friction=2 -> 20% (not 2 / 2 = 100%)
    expect(row.querySelector('[data-col="corruption"]')?.textContent?.trim()).toBe("20%");
    expect(row.querySelector('[data-col="prosperity"]')?.textContent?.trim()).toBe("72%");
    // net pool = 2, balance = reserve leftover after spending (<= 2, not stockpile 99)
    expect(row.dataset.product).toBe("2");
    expect(Number(row.dataset.treasury)).toBeLessThanOrEqual(2);
    expect(Number(row.dataset.treasury)).not.toBe(99);
  });
});
