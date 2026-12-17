// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({
  Layers: { has: () => false, show: vi.fn(), draw: vi.fn(), hide: vi.fn(), isOn: () => false }
}));
vi.mock("@/controllers", () => ({
  Controllers: { AstralForcesOverview: { open: vi.fn() }, BattleScreen: { openFormations: vi.fn() } }
}));
vi.mock("@/ui/tooltips", () => ({ tip: vi.fn() }));

import type { Formation } from "@/model/political/astral-forces";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import { Characters } from "@/model/society/characters";
import { tip } from "@/ui/tooltips";
import { FormationEditor } from "./formation-editor";

function setup(setting = "cosmicSupers"): Formation {
  document.body.innerHTML = `<div id="dialogs"></div><svg id="viewbox"></svg>`;
  globalThis.options = {
    app: { mode: "" },
    generation: { setting },
    map: {
      seed: "team-editor-test",
      astral: true,
      military: { units: getAstralMilitaryUnits() },
      units: { population: { scale: 1000, urbanization: { rate: 0.1 } } },
      goods: []
    }
  } as unknown as typeof options;
  globalThis.grid = { cells: { temp: new Int8Array([10, 10, 10, 10]) } } as unknown as typeof grid;
  const formation: Formation = {
    i: 0,
    state: 1,
    theater: 0,
    echelon: "fleet",
    role: "frontier",
    name: "1st Fleet",
    icon: "x",
    homeSystem: 1,
    stationSystem: 1,
    regimentIds: [],
    childIds: [],
    readiness: 1
  };
  globalThis.pack = {
    cells: { province: new Uint16Array([0, 0, 0, 0]) },
    cultures: [
      { i: 0, name: "Wild" },
      { i: 1, name: "Terrans" }
    ],
    burgs: [0, { i: 1, name: "Sol", cell: 1, culture: 1, x: 20, y: 20, state: 1 }],
    states: [
      { i: 0 },
      { i: 1, name: "Terran Union", culture: 1, capital: 1, removed: false, formations: [formation], military: [] }
    ],
    history: { figures: [] }
  } as unknown as typeof pack;
  return formation;
}

function figure(name: string, powerTier: number) {
  return Characters.add({ name, culture: 1, birth: 950, roles: [], powerTier });
}

describe("FormationEditor hero teams", () => {
  beforeEach(() => {
    vi.mocked(tip).mockClear();
  });

  it("creates and lists a hero team from the inspector", () => {
    const fleet = setup();
    const a = figure("Admiral Vex", 3);
    const b = figure("Captain Mara", 1);
    const c = figure("Scout Ilya", 0);
    figure("Bystander", 0);

    FormationEditor.open(1, fleet.i);
    expect(document.querySelector("#formationAddTeam")).not.toBeNull();

    document.querySelector<HTMLElement>("#formationAddTeam")!.click();
    expect(document.querySelector("#formationTeamDraft")).not.toBeNull();
    for (const id of [a.i, b.i, c.i]) {
      document.querySelector<HTMLInputElement>(`input[data-team-member="${id}"]`)!.checked = true;
    }
    document.querySelector<HTMLInputElement>("#formationTeamDraftName")!.value = "The Guardians";
    document.querySelector<HTMLElement>("#formationTeamDraftSave")!.click();

    const teams = pack.states[1].formations!.filter(formation => formation.echelon === "heroTeam");
    expect(teams).toHaveLength(1);
    expect(teams[0].name).toBe("The Guardians");
    const row = document.querySelector(`[data-team-row="${teams[0].i}"]`);
    expect(row?.textContent).toContain("The Guardians");
    expect(row?.textContent).toContain("Admiral Vex (Planetary)");
  });

  it("warns and keeps the draft when fewer than three members are picked", () => {
    const fleet = setup();
    const a = figure("Admiral Vex", 3);
    const b = figure("Captain Mara", 1);
    figure("Scout Ilya", 0);

    FormationEditor.open(1, fleet.i);
    document.querySelector<HTMLElement>("#formationAddTeam")!.click();
    for (const id of [a.i, b.i]) {
      document.querySelector<HTMLInputElement>(`input[data-team-member="${id}"]`)!.checked = true;
    }
    document.querySelector<HTMLElement>("#formationTeamDraftSave")!.click();

    expect(tip).toHaveBeenCalledWith("A hero team needs 3 to 7 members", false, "warn");
    expect(pack.states[1].formations!.some(formation => formation.echelon === "heroTeam")).toBe(false);
    expect(document.querySelector("#formationTeamDraft")).not.toBeNull();
  });

  it("hides the hero-team section on settings without powers", () => {
    const fleet = setup("fantasy");
    figure("Admiral Vex", 1);
    FormationEditor.open(1, fleet.i);
    expect(document.querySelector("#formationAddTeam")).toBeNull();
  });
});
