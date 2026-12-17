// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { createDefaultOrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import { Burgs } from "@/model/political/burgs-generator";
import { AstralShellController } from "./shell-state";

function makeFakeWorld(seed = "SeedSyncTest"): OrogenWorldData {
  const spec = createDefaultOrogenSpec(seed, { quality: "preview" });
  return {
    kind: "orogen",
    cacheKey: `cache-${seed}`,
    spec,
    numericSeed: 11,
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

function installSectorPack(seed = "SeedSyncSector"): void {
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
        port: 1,
        habitable: true,
        systemHook: "fleet-anchorage",
        worldTags: ["alien-ruins", "trade-hub"]
      },
      {
        i: 2,
        name: "Vega",
        cell: 1,
        x: 300,
        y: 200,
        population: 120,
        capital: 0,
        state: 2,
        culture: 1,
        port: 0,
        habitable: true,
        systemHook: "mining-concern",
        worldTags: ["heavy-mining", "outpost-world"]
      }
    ]
  } as never;
  options.map.seed = seed;
}

describe("AstralShellController live Reason and World Tag regeneration", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("rebuilds unlocked structures, developments, and orgs on active and parked systems while preserving locked and removed edits", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async req => installSectorPack(req.seed)),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    await controller.generateSector("SeedSync-1");

    // Hydrate system 1 (fleet-anchorage + alien-ruins, trade-hub)
    controller.ensureSystemModel(1);
    const initial = controller.getState().system!;
    expect(initial.structures.map(s => s.id)).toContain("hook-struct-1");
    expect(initial.developments.map(d => d.defId)).toContain("ruinSite");
    expect(initial.organizations?.organizations.some(o => o.id === "sys-org-hook-1")).toBe(true);

    // Customize + lock one structure, one development, tombstone another development, and lock one org
    controller.updateSystemStructure("hook-struct-1", { name: "Anchored Citadel", lock: true });
    controller.updateSystemDevelopment("tag-dev-alien-ruins-1", { name: "Locked Xenolith", lock: true });
    controller.removeSystemDevelopment("hook-dev-1");
    const curOrgs = controller.getState().system!.organizations!;
    controller.setSystemOrganizations({
      ...curOrgs,
      organizations: curOrgs.organizations.map(o =>
        o.id === "sys-org-tag-alien-ruins-1" ? { ...o, name: "Locked Xeno Priory", lock: true } : o
      )
    });

    const subscriber = vi.fn();
    const unsub = controller.subscribe(subscriber);
    subscriber.mockClear();

    // Changing Reason triggers immediate regeneration of unlocked entries
    Burgs.setSystemHook(1, "holy-world");
    expect(subscriber).toHaveBeenCalled();

    const afterHook = controller.getState().system!;
    expect(afterHook.systemHook).toBe("holy-world");
    // New hook drives holy-world temple/holy_order (stale defensePlatform tombstone on hook-dev-1 does not block temple)
    expect(afterHook.developments.some(d => d.defId === "temple")).toBe(true);
    expect(afterHook.organizations?.organizations.some(o => o.templateId === "cult")).toBe(true);
    // Locked structure, locked development, locked org, and legacy flag all survive
    expect(afterHook.structures.find(s => s.id === "hook-struct-1")?.name).toBe("Anchored Citadel");
    expect(afterHook.developments.find(d => d.id === "tag-dev-alien-ruins-1")?.name).toBe("Locked Xenolith");
    expect(afterHook.organizations?.organizations.find(o => o.id === "sys-org-tag-alien-ruins-1")?.name).toBe(
      "Locked Xeno Priory"
    );

    // Tombstoning holy-world's temple (hook-dev-1) survives a World Tags roll
    controller.removeSystemDevelopment("hook-dev-1");
    Burgs.rollWorldTags(1);
    const afterTags = controller.getState().system!;
    expect(afterTags.worldTags).not.toEqual(["alien-ruins", "trade-hub"]);
    expect(afterTags.developments.some(d => d.id === "hook-dev-1" && !d.removed)).toBe(false);
    expect(afterTags.developments.find(d => d.id === "tag-dev-alien-ruins-1")?.name).toBe("Locked Xenolith");

    // Enter system 1, return to sector (parks system 1), edit system 1's Reason in sector view -> parked session updates
    unsub();
    await controller.enterSystemFromSector(1);
    await controller.returnToSector();
    Burgs.setSystemHook(1, "pirate-port");
    await controller.enterSystemFromSector(1);
    const reentered = controller.getState().system!;
    expect(reentered.systemHook).toBe("pirate-port");
    expect(reentered.organizations?.organizations.some(o => o.templateId === "ship_crew")).toBe(true);
    expect(reentered.structures.find(s => s.id === "hook-struct-1")?.name).toBe("Anchored Citadel");
  });
});
