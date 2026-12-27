// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const tipMock = vi.fn();
vi.mock("@/ui/tooltips", () => ({ tip: (...args: unknown[]) => tipMock(...args), clearMainTip: vi.fn() }));
vi.mock("@/renderers/layers", () => ({ Layers: { show: vi.fn(), hide: vi.fn(), draw: vi.fn(), isOn: () => false } }));
vi.mock("@/ui/map/viewbox-events", () => ({ applyDefaultViewboxEvents: vi.fn() }));
vi.mock("@/ui/map/zoom", () => ({ zoomTo: vi.fn() }));
vi.mock("@/renderers/draw-emblems", () => ({ removeEmblem: vi.fn() }));
vi.mock("@/renderers/view-mode", () => ({ isAstralView: () => true, enterAstralSystemView: vi.fn() }));
vi.mock("@/renderers/astral/system-markers", () => ({
  starShape: () => ({ radius: 4, shape: "circle", fill: "#ff0" }),
  writeAttrs: () => ""
}));
vi.mock("@/ui/dialog/dialog-helpers", () => ({
  noteButton: (id: string) => `<button id="${id}"></button>`
}));
vi.mock("@/controllers", () => ({
  Controllers: {
    StyleEditor: { open: vi.fn() },
    NotesEditor: { open: vi.fn() },
    BurgEconomyOverview: { open: vi.fn() },
    NameBaseEditor: { open: vi.fn() },
    EmblemsEditor: { open: vi.fn() },
    View3d: { open: vi.fn() },
    AstralMode: { exit: vi.fn() }
  }
}));
const shellListeners = new Set<(state: { system: unknown; activeSystemBurgId: number | null }) => void>();
let mockShellState: { system: unknown; activeSystemBurgId: number | null } = {
  system: null,
  activeSystemBurgId: null
};
type MockSocietyMeta = {
  settingId: string;
  regime: string;
  requestedRegime: string;
  cultureSet: string;
  cultureRegimeLabel: string;
  cultureSetLabel: string;
};
let mockSocietyMeta: MockSocietyMeta = {
  settingId: "astralTrek",
  regime: "sectorColony",
  requestedRegime: "auto",
  cultureSet: "astralTrek",
  cultureRegimeLabel: "Auto",
  cultureSetLabel: "AstralTrek"
};
const setSocietyOptionsMock = vi.fn(
  (_burgId: number, _patch: { cultureRegime?: string; cultureSet?: string | null }) => {}
);
function emitShellSystem(activeSystemBurgId: number | null, system: unknown): void {
  mockShellState = { activeSystemBurgId, system };
  for (const listener of shellListeners) listener(mockShellState);
}

vi.mock("@/shell/shell-state", () => ({
  astralShell: {
    getState: () => mockShellState,
    subscribe: (listener: (state: { system: unknown; activeSystemBurgId: number | null }) => void) => {
      shellListeners.add(listener);
      return () => shellListeners.delete(listener);
    },
    isSystemPopulationTopDown: () => true,
    getSystemSocietyMeta: () => mockSocietyMeta,
    setSectorSystemSocietyOptions: (burgId: number, patch: { cultureRegime?: string; cultureSet?: string | null }) =>
      setSocietyOptionsMock(burgId, patch),
    ensureSystemModel: vi.fn(),
    enterSystemFromSector: vi.fn()
  }
}));
vi.mock("@/shell/tabs/system-developments-editor", () => ({
  openSystemDevelopmentsEditor: vi.fn()
}));
vi.mock("@/shell/tabs/system-editors", () => ({
  openSystemBeltsEditor: vi.fn(),
  openSystemCharactersEditor: vi.fn(),
  openSystemCulturesEditor: vi.fn(),
  openSystemFactionsEditor: vi.fn(),
  openSystemGoodsEditor: vi.fn(),
  openSystemMoonsEditor: vi.fn(),
  openSystemPlanetsEditor: vi.fn(),
  openSystemPolitiesEditor: vi.fn(),
  openSystemPortalsEditor: vi.fn(),
  openSystemRegionsEditor: vi.fn(),
  openSystemRoutesEditor: vi.fn(),
  openSystemStructuresEditor: vi.fn()
}));
vi.mock("@/model/economy/prosperity", () => ({ Prosperity: { getBurg: () => undefined } }));
vi.mock("@/model/system/system-stats", () => ({ forSystemBurg: () => undefined }));
vi.mock("@/model/physical/astral-system", () => ({
  systemDetailsFor: () => ({ stars: [], planets: [] })
}));

import { SYSTEM_HOOK_GROUPS, SYSTEM_HOOK_IDS, systemHook } from "@/data/system-hooks";
import { AstralSystemEditor } from "./astral-system-editor";

describe("AstralSystemEditor Reason block", () => {
  beforeEach(() => {
    tipMock.mockReset();
    setSocietyOptionsMock.mockReset();
    shellListeners.clear();
    mockShellState = { system: null, activeSystemBurgId: null };
    mockSocietyMeta = {
      settingId: "astralTrek",
      regime: "sectorColony",
      requestedRegime: "auto",
      cultureSet: "astralTrek",
      cultureRegimeLabel: "Auto",
      cultureSetLabel: "AstralTrek"
    };
    document.body.innerHTML = `<div id="dialogs"></div>`;
    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        seed: "Editor-Seed",
        graph: { width: 1000, height: 1000 },
        goods: [{ i: 1, name: "Exotic Jewels", value: 14 }],
        units: { population: { scale: 1000, urbanization: { rate: 1 } }, money: { unit: "Cr" } }
      },
      generation: { setting: "astralTrek" }
    });
    const starStyle = { fill: "#ffd27d", stroke: "#000", radius: 4, options: { glow: false }, attrs: {} };
    vi.stubGlobal("styles", {
      systems: {
        options: { glow: false },
        groups: { O: starStyle, B: starStyle, A: starStyle, F: starStyle, G: starStyle, K: starStyle, M: starStyle }
      }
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
          coa: { shield: "heater" }
        }
      ]
    });
  });

  it("renders Reason above Tags with grouped options, picks, rolls, and reverts refused writes", () => {
    AstralSystemEditor.open(1);

    const hookBlock = document.getElementById("astralSystemHook")!;
    const tagsBlock = document.getElementById("astralSystemTags")!;
    expect(hookBlock.compareDocumentPosition(tagsBlock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const select = document.getElementById("systemHookSelect") as HTMLSelectElement;
    expect(select.querySelectorAll("optgroup")).toHaveLength(SYSTEM_HOOK_GROUPS.length);
    expect(select.options).toHaveLength(SYSTEM_HOOK_IDS.length);

    const initialId = select.value;
    const body = document.getElementById("systemHookBody")!;
    expect(body.textContent).toContain(systemHook(initialId)!.reading);

    // Pick major-exporter and verify dynamic {good} interpolation
    (pack.burgs[1] as { production?: Array<[number, number]> }).production = [[1, 3]];
    select.value = "major-exporter";
    select.dispatchEvent(new Event("change"));
    expect(body.textContent).toContain("exotic jewels is the point.");

    // Pick writes burg.systemHook and updates reading
    select.value = "dark-reserve";
    select.dispatchEvent(new Event("change"));
    expect((pack.burgs[1] as { systemHook?: string }).systemHook).toBe("dark-reserve");
    expect(body.textContent).toContain(systemHook("dark-reserve")!.reading);

    // Roll button picks a different hook and writes it
    document.getElementById("systemHookRoll")!.click();
    const rolledId = (pack.burgs[1] as { systemHook?: string }).systemHook!;
    expect(rolledId).not.toBe("dark-reserve");
    expect(select.value).toBe(rolledId);
    expect(body.textContent).toContain(systemHook(rolledId)!.reading);

    // Refused pick reverts and surfaces tryEdit error tip
    const bogus = new Option("Invalid", "no-such-hook");
    select.add(bogus);
    select.value = "no-such-hook";
    select.dispatchEvent(new Event("change"));
    expect(tipMock).toHaveBeenCalledWith(expect.stringContaining("no-such-hook"), false, "error");
    expect((pack.burgs[1] as { systemHook?: string }).systemHook).toBe(rolledId);
    expect(select.value).toBe(rolledId);
  });

  it("puts class and name on the second line and the society fields on the next line", () => {
    AstralSystemEditor.open(1);

    const classLine = document.getElementById("systemClass")!.parentElement!.parentElement!;
    expect(document.getElementById("systemName")!.parentElement!.parentElement).toBe(classLine);
    const regime = document.getElementById("systemRegime") as HTMLSelectElement;
    const cultureSet = document.getElementById("systemCultureSet") as HTMLSelectElement;
    const culture = document.getElementById("systemPeople") as HTMLSelectElement;
    const population = document.getElementById("systemPopulation") as HTMLInputElement;
    const societyLine = regime.parentElement!.parentElement!;
    expect(societyLine.previousElementSibling).toBe(classLine);
    expect(cultureSet.parentElement!.parentElement).toBe(societyLine);
    expect(culture.parentElement!.parentElement).toBe(societyLine);
    expect(population.parentElement!.parentElement).toBe(societyLine);
    expect(regime.value).toBe("auto");
    expect(cultureSet.disabled).toBe(true);
    expect(culture.disabled).toBe(false);
    expect(document.getElementById("systemPlanetsList")).toBeNull();
    expect(document.getElementById("systemStarsList")).not.toBeNull();
    expect(document.getElementById("astralSystemHook")).not.toBeNull();
    expect(document.getElementById("astralSystemTags")).not.toBeNull();
  });

  it("enables the culture set and disables culture for an explicit regime", () => {
    setSocietyOptionsMock.mockImplementation((_burgId, patch) => {
      if (patch.cultureRegime) {
        mockSocietyMeta = {
          ...mockSocietyMeta,
          requestedRegime: patch.cultureRegime,
          regime: patch.cultureRegime === "auto" ? "sectorColony" : patch.cultureRegime,
          cultureSet:
            patch.cultureRegime === "swordAndPlanet"
              ? "rpgFantasy"
              : patch.cultureRegime === "nearFuture"
                ? "world"
                : mockSocietyMeta.cultureSet
        };
      }
      if (patch.cultureSet) mockSocietyMeta = { ...mockSocietyMeta, cultureSet: patch.cultureSet };
    });
    AstralSystemEditor.open(1);

    const regime = document.getElementById("systemRegime") as HTMLSelectElement;
    const cultureSet = document.getElementById("systemCultureSet") as HTMLSelectElement;
    const culture = document.getElementById("systemPeople") as HTMLSelectElement;
    regime.value = "swordAndPlanet";
    regime.dispatchEvent(new Event("change"));
    expect(setSocietyOptionsMock).toHaveBeenLastCalledWith(1, { cultureRegime: "swordAndPlanet" });
    expect(cultureSet.disabled).toBe(false);
    expect(cultureSet.value).toBe("rpgFantasy");
    expect(culture.disabled).toBe(true);

    cultureSet.value = "highFantasy";
    cultureSet.dispatchEvent(new Event("change"));
    expect(setSocietyOptionsMock).toHaveBeenLastCalledWith(1, { cultureSet: "highFantasy" });
    expect(cultureSet.value).toBe("highFantasy");

    regime.value = "auto";
    regime.dispatchEvent(new Event("change"));
    expect(cultureSet.disabled).toBe(true);
    expect(culture.disabled).toBe(false);
  });

  it("refreshes installation icons when developments change in the hydrated system", () => {
    AstralSystemEditor.open(1);

    const templeEl = document.getElementById("systemTemple")!;
    const citadelEl = document.getElementById("systemCitadel")!;
    expect(templeEl.hidden).toBe(true);
    expect(citadelEl.hidden).toBe(true);

    // Adding active developments surfaces icons, counts and tooltips
    emitShellSystem(1, {
      bodies: [],
      developments: [
        {
          id: "dev-1",
          defId: "shrine",
          name: "Void Shrine",
          anchor: { type: "body", bodyId: "b1", zone: "high" },
          status: "active"
        },
        {
          id: "dev-2",
          defId: "temple",
          name: "High Temple",
          anchor: { type: "body", bodyId: "b1", zone: "low" },
          status: "active"
        },
        {
          id: "dev-3",
          defId: "bastion",
          anchor: { type: "body", bodyId: "b1", zone: "high" },
          status: "active"
        }
      ]
    });

    expect(templeEl.hidden).toBe(false);
    expect(templeEl.dataset.count).toBe("2");
    expect(templeEl.dataset.tip).toContain("Void Shrine, High Temple");
    expect(citadelEl.hidden).toBe(false);

    // Marking developments damaged or removing them hides/updates the icons again
    emitShellSystem(1, {
      bodies: [],
      developments: [
        {
          id: "dev-1",
          defId: "shrine",
          name: "Void Shrine",
          anchor: { type: "body", bodyId: "b1", zone: "high" },
          status: "damaged"
        }
      ]
    });

    expect(templeEl.hidden).toBe(true);
    expect(templeEl.dataset.count).toBeUndefined();
    expect(citadelEl.hidden).toBe(true);
  });
});
