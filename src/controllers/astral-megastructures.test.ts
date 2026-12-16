// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { createDefaultOrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import type { SectorFile } from "@/bridge/system/sector-file";
import { AstralShellController } from "@/shell/shell-state";
import { createEditorsTab } from "@/shell/tabs/editors-tab";
import { Dialog } from "@/ui/dialog/dialog";
import { AstralMegastructures } from "./astral-megastructures";

function makeFakeWorld(seed = "MegaTest"): OrogenWorldData {
  const spec = createDefaultOrogenSpec(seed, { quality: "preview" });
  return {
    kind: "orogen",
    cacheKey: `cache-${seed}`,
    spec,
    numericSeed: 42,
    antimeridianLon: 0,
    mesh: {
      numCells: 4,
      xyz: new Float32Array(12),
      adjOffset: new Int32Array(5),
      adjList: new Int32Array(0)
    },
    heightKm: new Float32Array(4),
    shade: new Float32Array(4),
    raster: {
      w: 16,
      h: 8,
      heightM: new Int16Array(128),
      ocean: new Uint8Array(128),
      water: new Uint8Array(128),
      geology: null,
      farming: null
    },
    rivers: {
      start: new Int32Array([0]),
      lat: new Float32Array(0),
      lon: new Float32Array(0),
      q: new Float32Array(0),
      season: new Float32Array(0)
    },
    climate: {} as OrogenWorldData["climate"],
    stats: {},
    timingsMs: {}
  };
}

function installSectorPack(seed = "MegaSector"): void {
  globalThis.grid = {
    points: [
      [100, 100],
      [200, 150],
      [300, 200]
    ],
    cells: { i: [0, 1, 2] }
  } as never;
  globalThis.pack = {
    cells: { province: [1, 2, 1], religion: [1, 1, 1] },
    cultures: [
      { i: 0, name: "Wildlands" },
      { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }
    ],
    states: [
      { i: 0, name: "Neutrals" },
      { i: 1, name: "Sol Commonwealth", form: "Republic", color: "#38bdf8" },
      { i: 2, name: "Vega Directorate", form: "League", color: "#eab308" }
    ],
    provinces: [
      { i: 0, name: "" },
      { i: 1, name: "Core", fullName: "Core Sector" },
      { i: 2, name: "Rim", fullName: "Rim Sector" }
    ],
    religions: [
      { i: 0, name: "None" },
      { i: 1, name: "Starlight", form: "Organized" }
    ],
    burgs: [
      { i: 0 },
      { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 },
      { i: 2, name: "Vega", cell: 1, x: 200, y: 150, population: 120, capital: 0, state: 2, culture: 1, port: 1 },
      { i: 3, name: "Rigel", cell: 2, x: 300, y: 200, population: 90, capital: 0, state: 1, culture: 1, port: 0 }
    ]
  } as never;
  options.map.seed = seed;
}

async function createSectorController(seed = "MegaSector"): Promise<AstralShellController> {
  const controller = new AstralShellController({
    generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
    generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
    runFullPipeline: vi.fn(async () => {})
  });
  await controller.generateSector(seed);
  return controller;
}

describe("AstralMegastructures (Sector Megastructures Editor)", () => {
  afterEach(() => {
    Dialog.closeAll();
    document.body.innerHTML = "";
  });

  it("renders Megastructures chip in the Sector Editors tab", () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => makeFakeWorld()),
      runFullPipeline: vi.fn(async () => {})
    });
    const tab = createEditorsTab(controller);
    expect(tab.element.querySelector('[data-sector-editor="sector-megastructures"]')).toBeTruthy();
  });

  it("aggregates structures across parked and hydrated systems and preserves edits across system switches", async () => {
    const controller = await createSectorController("AggSector");

    // Visit system 1, create an orbital & a station, then return to sector (parked)
    await controller.enterSystemFromSector(1);
    controller.addSystemStructure({
      kind: "orbital",
      name: "Altair Plate",
      anchor: { type: "star", orbitAU: 1.1 },
      lock: true
    });
    controller.addSystemStructure({
      kind: "station",
      name: "Altair Highport",
      anchor: { type: "star", orbitAU: 0.9 },
      lock: true
    });
    await controller.returnToSector();

    // Hydrate system 2 in sector view and create a ringworld, then hydrate system 3 (must not lose system 2!)
    controller.ensureSystemModel(2);
    controller.addSystemStructure({
      kind: "ringworld",
      name: "Vega Halo",
      anchor: { type: "star", orbitAU: 1.0 },
      lock: true
    });
    controller.ensureSystemModel(3);
    controller.addSystemStructure({
      kind: "dyson",
      name: "Rigel Shell",
      anchor: { type: "star", orbitAU: 0.4 },
      lock: true
    });

    const listed = controller.listSectorStructures();
    expect(
      listed
        .filter(e => e.structure.lock)
        .map(e => e.structure.name)
        .sort()
    ).toEqual(["Altair Highport", "Altair Plate", "Rigel Shell", "Vega Halo"]);
    expect(listed.some(e => e.structure.id.startsWith("hook-struct-"))).toBe(true);

    AstralMegastructures.open(controller);
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(listed.length);
    expect(document.getElementById("sectorMegastructCount")?.textContent).toBe(String(listed.length));
    expect(document.getElementById("sectorMegastructSystemsCount")?.textContent).toBe("3");

    // Verify all structure info controls exist in rows (station specs, orbital specs+env, ringworld shadowSquares, dyson variant)
    const stationRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="1"][data-id="struct-2"]'
    )!;
    expect(stationRow.querySelector('select[data-col="role"]')).toBeTruthy();
    expect(stationRow.querySelector('select[data-col="tier"]')).toBeTruthy();
    expect(stationRow.querySelector('select[data-col="gravity"]')).toBeTruthy();

    const orbitalRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="1"][data-id="struct-1"]'
    )!;
    expect(orbitalRow.querySelector('input[data-col="diameterKm"]')).toBeTruthy();
    expect(orbitalRow.querySelector('input[data-col="widthKm"]')).toBeTruthy();
    expect(orbitalRow.querySelector('input[data-col="gravityG"]')).toBeTruthy();
    expect(orbitalRow.querySelector('select[data-col="atmosphere"]')).toBeTruthy();
    expect(orbitalRow.querySelector('input[data-col="hydrographics"]')).toBeTruthy();
    expect(orbitalRow.querySelector('input[data-col="hi"]')).toBeTruthy();

    const ringRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="2"][data-id="struct-1"]'
    )!;
    expect(ringRow.querySelector('input[data-col="rimWallKm"]')).toBeTruthy();
    expect(ringRow.querySelector('input[data-col="shadowSquares"].native')).toBeTruthy();

    const dysonRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="3"][data-id="struct-1"]'
    )!;
    expect(dysonRow.querySelector('select[data-col="variant"]')).toBeTruthy();
    expect(dysonRow.querySelector('input[data-col="completionPct"]')).toBeTruthy();
  });

  it("filters, edits, adds, and removes structures in specific systems without cross-system ID collisions", async () => {
    const controller = await createSectorController("EditSector");
    controller.addSectorStructure(1, { kind: "orbital", name: "Chiark", lock: true });
    controller.addSectorStructure(2, { kind: "dyson", name: "Vega Dyson", lock: true });

    const initialCount = controller.listSectorStructures().length;
    expect(initialCount).toBeGreaterThanOrEqual(2);
    AstralMegastructures.open(controller);
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(initialCount);

    // Filter by kind
    const kindFilter = document.getElementById("sectorMegastructKind") as HTMLSelectElement;
    kindFilter.value = "dyson";
    kindFilter.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(1);
    expect(document.querySelector("#sectorMegastructBody .states")?.getAttribute("data-burg")).toBe("2");

    // Reset filter
    kindFilter.value = "all";
    kindFilter.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(initialCount);

    // Edit system 2's struct-1 without affecting system 1's struct-1
    const vegaRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="2"][data-id="struct-1"]'
    )!;
    const nameInput = vegaRow.querySelector<HTMLInputElement>('input[data-col="name"]')!;
    nameInput.value = "Vega Matrioshka";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));

    const variantSelect = vegaRow.querySelector<HTMLSelectElement>('select[data-col="variant"]')!;
    variantSelect.value = "matrioshka";
    variantSelect.dispatchEvent(new Event("change", { bubbles: true }));

    const notesInput = document.querySelector<HTMLInputElement>(
      '#sectorMegastructBody .states[data-burg="2"][data-id="struct-1"] input[data-col="notes"]'
    )!;
    notesInput.value = "Ancient AI core";
    notesInput.dispatchEvent(new Event("input", { bubbles: true }));

    const entries = controller.listSectorStructures();
    const s1 = entries.find(e => e.burgId === 1 && e.structure.id === "struct-1")!.structure;
    const s2 = entries.find(e => e.burgId === 2 && e.structure.id === "struct-1")!.structure;
    expect(s1.name).toBe("Chiark");
    expect(s2.name).toBe("Vega Matrioshka");
    expect(s2.kind === "dyson" && s2.variant).toBe("matrioshka");
    expect(s2.notes).toBe("Ancient AI core");

    // Add a ringworld to system 3 from toolbar
    const beforeAdd = controller.listSectorStructures().length;
    const addSystem = document.getElementById("sectorMegastructAddSystem") as HTMLSelectElement;
    addSystem.value = "3";
    const addKind = document.getElementById("sectorMegastructAddKind") as HTMLSelectElement;
    addKind.value = "ringworld";
    document.getElementById("sectorMegastructAdd")!.click();

    const afterAdd = controller.listSectorStructures().length;
    expect(afterAdd).toBeGreaterThanOrEqual(beforeAdd + 1);
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(afterAdd);

    // Remove system 1's struct-1
    document
      .querySelector<HTMLElement>(
        '#sectorMegastructBody .states[data-burg="1"][data-id="struct-1"] [data-col="remove"]'
      )!
      .click();
    expect(controller.listSectorStructures()).toHaveLength(afterAdd - 1);
    expect(controller.listSectorStructures().some(e => e.burgId === 1 && e.structure.id === "struct-1")).toBe(false);
  });

  it("loads structures from imported .sector.gz systems without visiting them first", async () => {
    const sector: SectorFile = {
      schemaVersion: 2,
      exportedAt: "2026-12-11T00:00:00.000Z",
      chart: { seed: "ImportedSec", map: "1|chart" },
      systems: [
        {
          key: "ImportedSec/astral/system/2",
          burgId: 2,
          name: "Vega",
          options: {
            activeBodyId: "planet-1",
            structures: [
              {
                id: "struct-1",
                name: "Imported Halo",
                kind: "orbital",
                anchor: { type: "star", orbitAU: 1.2 },
                status: "active",
                diameterKm: 3_000_000,
                widthKm: 2_000,
                gravityG: 1,
                atmosphere: "Breathable",
                hydrographics: 65,
                HI: 1,
                lock: true
              }
            ]
          },
          recipes: [],
          pinned: []
        }
      ],
      worlds: []
    };

    const controller = new AstralShellController({
      loadSectorChunk: vi.fn(async () => installSectorPack("ImportedSec")),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });

    await controller.importSector(new Blob([JSON.stringify(sector)]));
    AstralMegastructures.open(controller);

    const importedRow = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-burg="2"][data-id="struct-1"]'
    );
    expect(importedRow).toBeTruthy();
    expect(importedRow!.querySelector<HTMLInputElement>('input[data-col="name"]')?.value).toBe("Imported Halo");
  });

  it("displays, filters, creates, relocates, edits, and removes mobile megaships alongside structures", async () => {
    const controller = await createSectorController("VesselEditorSector");
    controller.addSectorStructure(1, { kind: "orbital", name: "Altair Ring", lock: true });
    controller.addSectorVessel({
      vesselClass: "worldship",
      name: "Grand Horizon",
      location: { kind: "system", burgId: 2, anchor: { type: "star", orbitAU: 1.5 } },
      commandName: "Aegis",
      stateId: 2,
      lock: true
    });

    AstralMegastructures.open(controller);
    const initialRows = document.querySelectorAll("#sectorMegastructBody .states").length;
    expect(initialRows).toBeGreaterThanOrEqual(2);

    // Filter to megaships only
    const kindFilter = document.getElementById("sectorMegastructKind") as HTMLSelectElement;
    kindFilter.value = "vessel";
    kindFilter.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(1);
    const vesselRow = document.querySelector<HTMLElement>('#sectorMegastructBody .states[data-entry-kind="vessel"]')!;
    expect(vesselRow.dataset.id).toBe("vessel-1");

    // Reset filter and add a Deep Space survey cruiser from the toolbar
    kindFilter.value = "all";
    kindFilter.dispatchEvent(new Event("change", { bubbles: true }));

    const addKind = document.getElementById("sectorMegastructAddKind") as HTMLSelectElement;
    const addSys = document.getElementById("sectorMegastructAddSystem") as HTMLSelectElement;
    addKind.value = "vessel:survey_cruiser";
    addKind.dispatchEvent(new Event("change", { bubbles: true }));
    addSys.value = "0";
    document.getElementById("sectorMegastructAdd")!.click();

    expect(controller.listSectorVessels()).toHaveLength(2);
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(initialRows + 1);

    // Switching add kind back to stationary structure disables Deep Space option
    addKind.value = "station";
    addKind.dispatchEvent(new Event("change", { bubbles: true }));
    expect(addSys.querySelector<HTMLOptionElement>('option[value="0"]')?.disabled).toBe(true);
    expect(addSys.value).not.toBe("0");

    // Edit vessel-1 specs, command, capability, and relocate it to Transit
    const v1Row = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-1"]'
    )!;
    const v1Name = v1Row.querySelector<HTMLInputElement>('input[data-col="name"]')!;
    v1Name.value = "Grand Horizon II";
    v1Name.dispatchEvent(new Event("input", { bubbles: true }));

    const cmdInput = v1Row.querySelector<HTMLInputElement>('input[data-col="commandName"]')!;
    cmdInput.value = "Aegis Prime";
    cmdInput.dispatchEvent(new Event("input", { bubbles: true }));

    const capSelect = v1Row.querySelector<HTMLSelectElement>('select[data-col="toggleCapability"]')!;
    capSelect.value = "military";
    capSelect.dispatchEvent(new Event("change", { bubbles: true }));

    const modeSelect = document.querySelector<HTMLSelectElement>(
      '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-1"] select[data-col="locationMode"]'
    )!;
    modeSelect.value = "transit";
    modeSelect.dispatchEvent(new Event("change", { bubbles: true }));

    const v1After = controller.listSectorVessels().find(v => v.id === "vessel-1")!;
    expect(v1After.name).toBe("Grand Horizon II");
    expect(v1After.commandName).toBe("Aegis Prime");
    expect(v1After.capabilities).toContain("military");
    expect(v1After.location.kind).toBe("transit");

    // Remove vessel-2
    document
      .querySelector<HTMLElement>(
        '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-2"] [data-col="remove"]'
      )!
      .click();
    expect(controller.listSectorVessels()).toHaveLength(1);
    expect(document.querySelectorAll("#sectorMegastructBody .states")).toHaveLength(initialRows);
  });

  it("supports interactive map-click relocation and Shift+click transit plotting", async () => {
    document.body.innerHTML = `<svg id="map"><g id="viewbox"><g id="systems"><g id="system1" data-id="1"></g><g id="system2" data-id="2"></g></g><g id="vessels"></g></g></svg>`;
    const controller = await createSectorController("PlotSector");
    controller.addSectorVessel({
      vesselClass: "worldship",
      name: "Navigator",
      location: { kind: "sector", x: 50, y: 50 },
      lock: true
    });

    AstralMegastructures.open(controller);
    const plotBtn = document.querySelector<HTMLElement>(
      '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-1"] [data-col="plot"]'
    )!;
    plotBtn.click();
    expect(
      document
        .querySelector<HTMLElement>(
          '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-1"] [data-col="plot"]'
        )
        ?.classList.contains("pressed")
    ).toBe(true);

    // Click system 1 to dock
    const sys1 = document.getElementById("system1")!;
    sys1.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(controller.listSectorVessels()[0]!.location).toMatchObject({ kind: "system", burgId: 1 });

    // Activate plot again and Shift+click system 2 to plot transit from system 1 -> system 2
    document
      .querySelector<HTMLElement>(
        '#sectorMegastructBody .states[data-entry-kind="vessel"][data-id="vessel-1"] [data-col="plot"]'
      )!
      .click();
    const sys2 = document.getElementById("system2")!;
    sys2.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    expect(controller.listSectorVessels()[0]!.location).toEqual({
      kind: "transit",
      fromBurgId: 1,
      toBurgId: 2,
      progress: 0
    });
  });
});
