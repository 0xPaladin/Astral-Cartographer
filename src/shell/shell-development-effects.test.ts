// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { DevelopmentEffects } from "@/model/economy/development-effects";
import { AstralShellController } from "./shell-state";

function installSectorPack(seed = "DevEffectSector"): void {
  globalThis.grid = {
    points: [
      [100, 100],
      [300, 200]
    ],
    cells: { i: [0, 1] }
  } as never;
  globalThis.pack = {
    cells: {
      i: [0, 1],
      province: [1, 2],
      religion: [1, 1],
      c: [[1], [0]],
      state: [1, 2],
      burg: [1, 2],
      pop: [100, 50],
      development: [70, 60]
    },
    cultures: [
      { i: 0, name: "Wildlands" },
      { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8", development: 70 }
    ],
    states: [
      { i: 0, name: "Neutrals" },
      { i: 1, name: "Sol Commonwealth", form: "Republic", color: "#38bdf8", culture: 1, capital: 1, diplomacy: [] },
      { i: 2, name: "Vega Directorate", form: "League", color: "#eab308", culture: 1, capital: 2, diplomacy: [] }
    ],
    provinces: [
      { i: 0, name: "" },
      { i: 1, name: "Core", fullName: "Core Sector", burg: 1 },
      { i: 2, name: "Rim", fullName: "Rim Sector", burg: 2 }
    ],
    religions: [
      { i: 0, name: "None" },
      { i: 1, name: "Starlight", form: "Organized" }
    ],
    markets: [],
    markers: [],
    burgs: [
      { i: 0 },
      {
        i: 1,
        name: "Altair",
        cell: 0,
        x: 100,
        y: 100,
        population: 250,
        capital: 1,
        state: 1,
        culture: 1,
        habitable: true
      },
      {
        i: 2,
        name: "Vega",
        cell: 1,
        x: 300,
        y: 200,
        population: 4,
        capital: 0,
        state: 2,
        culture: 1,
        habitable: true
      }
    ]
  } as never;
  options.map.seed = seed;
}

describe("AstralShellController development effects provider", () => {
  afterEach(() => {
    DevelopmentEffects.clear();
  });

  it("registers unopened spaceport defaults, follows active/parked edits, and reads saved developments", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
      serializeMap: () => "1|chart-map"
    });
    await controller.generateSector("DevEffectSector");

    // Unopened systems still pay for their seeded spaceport by tier.
    const major = DevelopmentEffects.forBurg(1);
    expect(major.lines.map(line => [line.defId, line.tier])).toEqual([["spaceport", "major"]]);
    expect(major.productivityPct).toBeCloseTo(0.04, 6);
    expect(major.stationUpkeepFlat).toBeCloseTo(0.4, 6);
    const station = DevelopmentEffects.forBurg(2);
    expect(station.lines.map(line => [line.defId, line.tier])).toEqual([["spaceport", "station"]]);
    expect(station.stationUpkeepFlat).toBeCloseTo(0.2, 6);

    // Opening the system replaces the lightweight default with its full model.
    controller.ensureSystemModel(1);
    const model = controller.getState().system!;
    const opened = DevelopmentEffects.forBurg(1);
    expect(opened.lines.some(line => line.defId === "spaceport")).toBe(true);
    const openedIds = opened.lines.map(line => line.defId);

    controller.addSystemDevelopment({
      defId: "academy",
      anchor: { type: "body", bodyId: model.bodies[0]!.id, zone: "high" }
    });
    const academy = controller.getState().system!.developments.find(entry => entry.defId === "academy")!;
    const withAcademy = DevelopmentEffects.forBurg(1);
    expect(withAcademy.lines.map(line => line.defId)).toEqual([...openedIds, "academy"]);
    expect(withAcademy.productivityPct).toBeCloseTo(opened.productivityPct + 0.02, 6);
    expect(withAcademy.adminFrictionDelta).toBeCloseTo(opened.adminFrictionDelta - 0.01, 6);

    controller.updateSystemDevelopment(academy.id, { status: "planned" });
    expect(DevelopmentEffects.forBurg(1).lines.map(line => line.defId)).toEqual(openedIds);
    controller.updateSystemDevelopment(academy.id, { status: "active" });

    // Parking the system keeps its contributions registered.
    await controller.returnToSector();
    expect(DevelopmentEffects.forBurg(1).lines.map(line => line.defId)).toEqual([...openedIds, "academy"]);

    // Saved locked developments are used from the sector file without opening the system.
    const built = await controller.buildSectorFile();
    const saved = built!.file.systems.find(system => system.burgId === 1);
    expect(saved?.options.developments?.map(entry => entry.defId)).toEqual(["academy"]);

    const restoring = new AstralShellController({
      loadSectorChunk: vi.fn(async () => installSectorPack("DevEffectSector")),
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed))
    });
    await restoring.importSector(new Blob([built!.text]));
    const restoredSystem = DevelopmentEffects.forBurg(1);
    expect(restoredSystem.lines.map(line => line.defId)).toEqual(["academy"]);
    expect(restoredSystem.productivityPct).toBeCloseTo(0.02, 6);
    expect(DevelopmentEffects.forBurg(2).lines.map(line => line.defId)).toEqual(["spaceport"]);
  });
});
