// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { createDefaultOrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import { AstralShellController } from "./shell-state";

function makeFakeWorld(seed = "VesselTest"): OrogenWorldData {
  const spec = createDefaultOrogenSpec(seed, { quality: "preview" });
  return {
    kind: "orogen",
    cacheKey: `cache-${seed}`,
    spec,
    numericSeed: 7,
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

function installSectorPack(seed = "VesselSector"): void {
  globalThis.grid = {
    points: [
      [100, 100],
      [300, 200]
    ],
    cells: { i: [0, 1] }
  } as never;
  globalThis.pack = {
    cells: { province: [1, 2], religion: [1, 1] },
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
      { i: 2, name: "Vega", cell: 1, x: 300, y: 200, population: 120, capital: 0, state: 2, culture: 1, port: 1 },
      { i: 3, name: "Dead Star", cell: 1, x: 400, y: 400, population: 10, removed: true }
    ]
  } as never;
  options.map.seed = seed;
}

describe("AstralShellController mobile vessels", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("supports CRUD, relocation, transit interpolation, and unified megastructure listing", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    await controller.generateSector("VesselSector-1");

    controller.addSectorStructure(1, { kind: "orbital", name: "Altair Ring", lock: true });

    const listener = vi.fn();
    const unsub = controller.subscribe(listener);
    listener.mockClear();

    const v1 = controller.addSectorVessel({
      vesselClass: "worldship",
      name: "Grand Horizon",
      stateId: 1
    });
    const v2 = controller.addSectorVessel({
      vesselClass: "survey_cruiser",
      name: "Long Venture"
    });
    expect(v1.id).toBe("vessel-1");
    expect(v2.id).toBe("vessel-2");
    expect(controller.listSectorVessels()).toHaveLength(2);
    expect(listener).toHaveBeenCalledTimes(2);

    // Dock v1 at Altair
    controller.relocateVesselToSystem(v1.id, 1, { type: "star", orbitAU: 1.5 });
    expect(controller.resolveVesselSectorPosition(controller.listSectorVessels()[0]!)).toEqual({ x: 100, y: 100 });

    // Ignore relocation to a removed burg
    controller.relocateVesselToSystem(v1.id, 3);
    expect(controller.listSectorVessels()[0]!.location).toEqual({
      kind: "system",
      burgId: 1,
      anchor: { type: "star", orbitAU: 1.5 }
    });

    // Plot transit for v2 from Altair (100, 100) to Vega (300, 200) at 50%
    controller.plotVesselTransit(v2.id, 1, 2, 0.5);
    expect(controller.resolveVesselSectorPosition(controller.listSectorVessels()[1]!)).toEqual({ x: 200, y: 150 });

    // Place v2 in deep space
    controller.placeVesselInDeepSpace(v2.id, 450, 320);
    expect(controller.resolveVesselSectorPosition(controller.listSectorVessels()[1]!)).toEqual({ x: 450, y: 320 });

    // Unified query returns both stationary structure and mobile vessels
    const unified = controller.listSectorMegastructures();
    expect(unified).toHaveLength(3);
    expect(unified[0]).toMatchObject({ entryKind: "structure", systemName: "Altair" });
    expect(unified[1]).toMatchObject({
      entryKind: "vessel",
      burgId: 1,
      systemName: "Altair",
      stateName: "Sol Commonwealth",
      provinceName: "Core",
      coords: { x: 100, y: 100 }
    });
    expect(unified[2]).toMatchObject({
      entryKind: "vessel",
      burgId: null,
      systemName: "Deep Space",
      coords: { x: 450, y: 320 }
    });

    // Update & remove
    controller.updateSectorVessel(v1.id, { population: 750_000_000, commandName: "Aegis" });
    expect(controller.listSectorVessels()[0]!.population).toBe(750_000_000);
    expect(controller.listSectorVessels()[0]!.commandName).toBe("Aegis");

    controller.removeSectorVessel(v2.id);
    expect(controller.listSectorVessels()).toHaveLength(1);
    unsub();
  });

  it("round-trips locked vessels across sector export/import, survives system entry, and clears on new sector", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {}),
      serializeMap: () => "1|chart-map"
    });
    await controller.generateSector("PersistSector");

    controller.addSectorVessel({
      vesselClass: "foundry",
      name: "Forge One",
      location: { kind: "transit", fromBurgId: 1, toBurgId: 2, progress: 0.25 },
      lock: true
    });
    controller.addSectorVessel({
      vesselClass: "ark",
      name: "Temporary Ark",
      lock: false
    });

    // Entering and returning from a system must preserve sector vessels
    await controller.enterSystemFromSector(1);
    await controller.returnToSector();
    expect(controller.listSectorVessels()).toHaveLength(2);

    // Export skips unlocked vessels (lock: false)
    const built = await controller.buildSectorFile();
    expect(built?.file.vessels).toHaveLength(1);
    expect(built?.file.vessels?.[0]?.name).toBe("Forge One");

    // Import into a fresh controller restores vessels
    const restoring = new AstralShellController({
      loadSectorChunk: vi.fn(async () => installSectorPack("PersistSector")),
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    await restoring.importSector(new Blob([built!.text]));
    expect(restoring.listSectorVessels()).toHaveLength(1);
    expect(restoring.listSectorVessels()[0]!.location).toEqual({
      kind: "transit",
      fromBurgId: 1,
      toBurgId: 2,
      progress: 0.25
    });

    // Generating a brand-new sector clears old vessels
    await restoring.generateSector("FreshSector");
    expect(restoring.listSectorVessels()).toHaveLength(0);
  });
});
