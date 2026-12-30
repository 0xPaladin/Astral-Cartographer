// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { editJournal } from "@/bridge/edit-journal";
import type { GlobePickResult } from "@/bridge/globe-stage";
import { createDefaultOrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import { adoptSystem, isLandable, surfaceForBody } from "@/bridge/system/system-model";
import { engineVersions } from "@/bridge/system/world-recipe";
import type { SkinWorldData } from "@/bridge/world-data";
import { buildEnvelopeFromSpec } from "@/bridge/world-persistence";
import { AstralSystemEditor } from "@/controllers/astral-system-editor";
import { PREMISE_PRESETS } from "@/data/premises";
import { SystemEconomy } from "@/model/economy/system-economy";
import { Options } from "@/model/options/options-model";
import { peopleOf } from "@/model/physical/astral-naming";
import { Biomes } from "@/model/physical/biomes-generator";
import { Coordinates } from "@/model/physical/coordinates";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import { mountAstralShell } from "./shell-mount";
import { AstralShellController } from "./shell-state";

// the standalone editor needs the live SVG layer skeleton, absent in jsdom
vi.mock("@/controllers/astral-system-editor", () => ({ AstralSystemEditor: { open: vi.fn() } }));

const CIV_OPTIONS = {
  cultures: 9,
  states: 14,
  religions: 5,
  cultureSet: "world",
  density: 4,
  freeBurgs: 0,
  provincesRatio: 18,
  sizeVariety: 3,
  burgs: 800,
  realmSkyBurgs: false,
  realmUnderdarkBurgs: false,
  realmUnderwaterBurgs: false,
  realmTitanBurgs: false,
  realmHordeBurgs: false,
  wanderers: 1,
  livingWorld: false
};

/** A seed whose system has a landable, non-terran sibling (a skin). */
function findSeedWithSkinSibling(): string | null {
  for (let i = 0; i < 40; i++) {
    const seed = `SkinSys-${i}`;
    const model = adoptSystem({ kind: "orogen", spec: createDefaultOrogenSpec(seed) });
    const skin = model.bodies.some(
      body =>
        body.id !== model.homeworldId && isLandable(body) && surfaceForBody(model, body, "preview")?.kind === "skin"
    );
    if (skin) return seed;
  }
  return null;
}

function makeFakeWorld(seed = "TestSeed"): OrogenWorldData {
  return {
    kind: "orogen",
    cacheKey: "abc123",
    spec: createDefaultOrogenSpec(seed, { quality: "fast" }),
    numericSeed: 12345,
    antimeridianLon: -180,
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
      start: new Int32Array(0),
      lat: new Float32Array(0),
      lon: new Float32Array(0),
      q: new Float32Array(0),
      season: new Float32Array(0)
    },
    climate: {
      grid: { w: 360, h: 180 },
      T: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      Tsea: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      P: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      slp: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      u: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      v: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      currentU: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      currentV: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      sea: new Uint8Array(0),
      sstAnom: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      ice: new Uint8Array(0),
      seaIce: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      upwelling: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      orographic: new Float32Array(0),
      orographicSeasons: { jan: new Float32Array(0), jul: new Float32Array(0) },
      iceSheet: new Float32Array(0),
      snow: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      itcz: { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) },
      raster: null
    },
    stats: {},
    timingsMs: { total: 10 }
  };
}

describe("AstralShell 3-tab UI & controller", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.body.className = "";
  });

  it("defaults to sector-first map2d mode and opens/collapses like FMG's menu", () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    expect(controller.getState().viewLevel).toBe("sector");
    expect(controller.getState().mode).toBe("map2d");
    expect(controller.getState().civCultureSet).toBe("astralTrek");
    const drawer = mounted.root.querySelector<HTMLElement>("#astral-drawer")!;
    const trigger = mounted.root.querySelector<HTMLButtonElement>("#astral-drawer-trigger")!;
    const hideBtn = mounted.root.querySelector<HTMLButtonElement>("#astral-drawer-hide")!;

    // Open by default; trigger hidden
    expect(drawer.hidden).toBe(false);
    expect(trigger.hidden).toBe(true);

    // Click collapse button (▲)
    hideBtn.click();
    expect(drawer.hidden).toBe(true);
    expect(trigger.hidden).toBe(false);

    // Click trigger button (▸)
    trigger.click();
    expect(drawer.hidden).toBe(false);
    expect(trigger.hidden).toBe(true);

    // Tab hotkey toggles collapse, Escape collapses
    document.dispatchEvent(new KeyboardEvent("keyup", { code: "Tab" }));
    expect(drawer.hidden).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keyup", { code: "Tab" }));
    expect(drawer.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent("keyup", { code: "Escape" }));
    expect(drawer.hidden).toBe(true);

    mounted.dispose();
  });

  it("switches across Create, Layers, and Editors tabs and updates contextual layer controls", () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    const createPanel = mounted.root.querySelector<HTMLElement>('[data-panel="create"]')!;
    const layersPanel = mounted.root.querySelector<HTMLElement>('[data-panel="layers"]')!;
    const editorsPanel = mounted.root.querySelector<HTMLElement>('[data-panel="editors"]')!;

    expect(createPanel.hidden).toBe(false);
    expect(layersPanel.hidden).toBe(true);
    expect(editorsPanel.hidden).toBe(true);

    mounted.root.querySelector<HTMLButtonElement>('[data-tab="layers"]')!.click();
    expect(createPanel.hidden).toBe(true);
    expect(layersPanel.hidden).toBe(false);

    // Contextual sub-controls appear for Deposits & Satellite
    const depositBox = layersPanel.querySelector<HTMLElement>('[data-role="deposit-box"]')!;
    const seasonBox = layersPanel.querySelector<HTMLElement>('[data-role="season-box"]')!;
    expect(depositBox.hidden).toBe(true);
    expect(seasonBox.hidden).toBe(true);

    layersPanel.querySelector<HTMLButtonElement>('[data-phys="geoDeposits"]')!.click();
    expect(controller.getState().painter.layer).toBe("geoDeposits");
    expect(depositBox.hidden).toBe(false);

    layersPanel.querySelector<HTMLButtonElement>('[data-phys="satellite"]')!.click();
    expect(controller.getState().painter.layer).toBe("satellite");
    expect(seasonBox.hidden).toBe(false);

    mounted.root.querySelector<HTMLButtonElement>('[data-tab="editors"]')!.click();
    expect(editorsPanel.hidden).toBe(false);

    mounted.dispose();
  });

  it("runs planet + FMG pipelines and civilization-only regeneration", async () => {
    const fakeWorld = makeFakeWorld("Astra-77");
    const generatePlanet = vi.fn(async (_spec, opts) => {
      opts.onProgress?.({ stage: "climate", pct: 60, label: "Climate..." });
      return fakeWorld;
    });
    const runFullPipeline = vi.fn(async () => {});
    const runCivPipeline = vi.fn(async () => {});

    const controller = new AstralShellController({ generatePlanet, runFullPipeline, runCivPipeline });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    controller.setPreset("pangaea");
    expect(controller.getState().spec.plates.continents).toBe(1);

    await controller.generateWorld("Astra-77");
    expect(generatePlanet).toHaveBeenCalledTimes(1);
    expect(runFullPipeline).toHaveBeenCalledWith(fakeWorld);
    expect(controller.getState().world).toBe(fakeWorld);

    await controller.regenerateCivilization("civ-2");
    expect(generatePlanet).toHaveBeenCalledTimes(1);
    expect(runCivPipeline).toHaveBeenCalledWith(fakeWorld, "civ-2");

    // Inspector renders Orogen + FMG pick data
    const pick: GlobePickResult = {
      kind: "cell",
      lonDeg: 14.2,
      latDeg: 38.5,
      fmgX: 700,
      fmgY: 200,
      cellId: 42,
      burgId: 0,
      stateId: 0,
      cultureId: 0,
      clientX: 100,
      clientY: 100,
      orogen: {
        lonDeg: 14.2,
        latDeg: 38.5,
        elevationM: 1240,
        koppenCode: "Cfb",
        koppenName: "Oceanic",
        rockName: "Limestone",
        soilDescription: "loess",
        farmingSuitability: 0.72,
        deposits: [
          {
            id: "orogenicGold",
            name: "Orogenic gold",
            group: "metal",
            richness: 0.8,
            fmgGood: "Gold"
          }
        ]
      }
    };
    controller.setInspectedPick(pick);

    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain("Cfb — Oceanic");
    expect(inspector.textContent).toContain("Limestone");
    expect(inspector.textContent).toContain("Orogenic gold");

    mounted.dispose();
  });

  it("zooms out to the system, lists its planets, selects one, and returns to the planet", async () => {
    const fakeWorld = makeFakeWorld("Sys-UI");
    const generatePlanet = vi.fn(async (_spec, opts) => {
      opts.onProgress?.({ stage: "climate", pct: 60, label: "Climate..." });
      return fakeWorld;
    });
    const controller = new AstralShellController({
      generatePlanet,
      runFullPipeline: vi.fn(async () => {}),
      runCivPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Sys-UI");

    mounted.root.querySelector<HTMLButtonElement>('[data-tab="layers"]')!.click();
    const layers = mounted.root.querySelector<HTMLElement>('[data-panel="layers"]')!;
    const breadcrumb = mounted.root.querySelector<HTMLElement>("#astral-breadcrumb")!;
    const annotations = layers.querySelector<HTMLElement>('[data-role="system-annotations"]')!;
    const chartControls = layers.querySelector<HTMLElement>('[data-role="chart-controls"]')!;
    expect(layers.querySelector('[data-role="system-section"]')).toBeNull();
    expect(layers.querySelector('[data-role="survey"]')).toBeNull();
    expect(breadcrumb.hidden).toBe(true);
    expect(annotations.hidden).toBe(true);
    expect(chartControls.hidden).toBe(true);

    await controller.zoomToSystem();
    expect(controller.getState().viewLevel).toBe("system");
    expect(breadcrumb.hidden).toBe(false);
    expect(breadcrumb.querySelector('[data-action="system-return"]')).toBeNull();
    expect(breadcrumb.querySelector('[data-action="sector-return"]')).toBeNull();
    expect(annotations.hidden).toBe(false);
    expect(annotations.textContent).toContain("snow line");
    expect(annotations.textContent).toContain("AU");
    await controller.setMode("chart2d");
    expect(chartControls.hidden).toBe(false);
    expect(chartControls.querySelector(".astral-fold__toggle .astral-caption")?.textContent).toBe("System Display");
    expect(chartControls.querySelector(".astral-chip-grid")?.classList.contains("astral-chip-grid--3")).toBe(true);

    const firstBody = controller.getState().system!.bodies[0]!;
    controller.focusBody(firstBody.id);
    expect(controller.getState().selectedBodyId).toBe(firstBody.id);
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    // the 2D chart opens editors; its bottom-right info bar is gone
    expect(inspector.hidden).toBe(true);

    const claimsChip = layers.querySelector<HTMLButtonElement>('[data-chart-toggle="claims"]')!;
    expect(claimsChip.classList.contains("astral-chip--active")).toBe(true);
    claimsChip.click();
    expect(controller.getState().chartToggles.claims).toBe(false);

    controller.returnToPlanet();
    expect(controller.getState().viewLevel).toBe("planet");
    expect(breadcrumb.hidden).toBe(true);

    mounted.dispose();
  });

  it("travels to a sibling and restores the parked homeworld without regenerating it", async () => {
    // Each requested seed gets its own world, so parks key on the surface the app asked for.
    const worlds = new Map<string, OrogenWorldData>();
    const worldFor = (seed: string): OrogenWorldData => {
      let world = worlds.get(seed);
      if (!world) {
        world = makeFakeWorld(seed);
        worlds.set(seed, world);
      }
      return world;
    };
    const generatePlanet = vi.fn(async (spec, opts) => {
      opts.onProgress?.({ stage: "climate", pct: 40, label: "Climate..." });
      return worldFor(spec.seed);
    });
    const generateSkin = vi.fn(async (spec: { seed: string }) => worldFor(spec.seed) as unknown as SkinWorldData);
    const controller = new AstralShellController({
      generatePlanet,
      generateSkin,
      runFullPipeline: vi.fn(async () => {}),
      runCivPipeline: vi.fn(async () => {}),
      serializeMap: () => "fake-map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Home-1");
    await controller.zoomToSystem();
    const homeWorld = worldFor("Home-1");

    const model = controller.getState().system!;
    const sibling = model.bodies.find(body => body.id !== model.homeworldId && isLandable(body));
    expect(sibling).toBeTruthy();

    await controller.openBody(sibling!.id);
    expect(controller.getState().activeBodyId).toBe(sibling!.id);
    expect(controller.getState().world?.spec.seed.startsWith(model.systemSeed)).toBe(true);
    expect(controller.getState().viewLevel).toBe("planet");
    const generatedBefore = generatePlanet.mock.calls.length + generateSkin.mock.calls.length;

    // The breadcrumb shows the sibling world without return buttons.
    const breadcrumb = mounted.root.querySelector<HTMLElement>("#astral-breadcrumb")!;
    expect(breadcrumb.hidden).toBe(false);
    expect(breadcrumb.textContent).toContain(sibling!.name);
    expect(breadcrumb.querySelector('[data-action="system-return"]')).toBeNull();

    await controller.openBody(model.homeworldId);
    expect(controller.getState().activeBodyId).toBe(model.homeworldId);
    expect(controller.getState().world).toBe(homeWorld);
    // Restored from the park: no second generation.
    expect(generatePlanet.mock.calls.length + generateSkin.mock.calls.length).toBe(generatedBefore);

    // Terraforming is a different surface, so it generates rather than restoring the native park.
    await controller.openBody(sibling!.id, { terraform: true });
    expect(controller.getState().spec.seed).toContain("/terraformed");
    expect(controller.getState().activeBodyId).toBe(sibling!.id);

    // The body card's pin button pins the world that is open now.
    const inspectorSibling = model.bodies.find(body => body.id === sibling!.id)!;
    controller.setInspectedPick({ kind: "body", body: inspectorSibling, clientX: 0, clientY: 0 });
    const pinButton = mounted.root.querySelector<HTMLButtonElement>(`[data-pin-body="${sibling!.id}"]`)!;
    expect(pinButton).not.toBeNull();
    pinButton.click();
    expect(controller.isPinned(sibling!.id)).toBe(true);
    controller.setInspectedPick(null);

    controller.togglePin(model.homeworldId);
    expect(controller.getState().pinned).toEqual([sibling!.id, model.homeworldId]);
    expect(controller.canPinBody(model.homeworldId)).toBe(true);

    // Only pinned worlds get a full snapshot; every opened world keeps a recipe.
    const built = await controller.buildSectorFile();
    expect(built).not.toBeNull();
    expect(built!.filename).toContain("sector-");
    expect(built!.filename.endsWith(".sector.gz")).toBe(true);
    expect(built!.file.worlds.length).toBe(2);
    expect(built!.file.worlds.every(entry => entry.map === "fake-map")).toBe(true);
    const system = built!.file.systems[0]!;
    expect(system.options.activeBodyId).toBe(sibling!.id);
    expect(system.homeworld?.bodyId).toBe(model.homeworldId);
    expect(system.pinned).toEqual([sibling!.id, model.homeworldId]);
    expect(system.recipes.length).toBeGreaterThanOrEqual(3);
    const recipe = system.recipes.find(entry => entry.surface.spec.seed.includes("/terraformed"))!;
    expect(recipe.bodyId).toBe(sibling!.id);
    expect(recipe.civSeed).toBe(recipe.surface.spec.seed);
    expect(recipe.hash).toMatch(/^[0-9a-f]+$/);
    expect(recipe.engine.map).toBeGreaterThanOrEqual(1);
    expect(recipe.civ.cultures).toBeGreaterThan(0);

    // Unpinning drops the snapshot, not the recipe.
    controller.togglePin(model.homeworldId);
    expect(controller.isPinned(model.homeworldId)).toBe(false);
    const again = await controller.buildSectorFile();
    expect(again!.file.worlds.map(entry => entry.bodyId)).toEqual([sibling!.id]);
    expect(again!.file.systems[0]!.recipes.length).toBeGreaterThanOrEqual(3);

    mounted.dispose();
  });

  it("imports a sector, unpacks the active pinned chunk, and keeps unopened chunks intact", async () => {
    let model = adoptSystem({ kind: "orogen", spec: createDefaultOrogenSpec("Import-0") }, { systemSeed: "Import-0" });
    const planetHomeworld = () => model.bodies.find(body => body.id === model.homeworldId)?.kind === "planet";
    let sibling = planetHomeworld()
      ? model.bodies.find(body => body.kind === "planet" && body.id !== model.homeworldId && isLandable(body))
      : undefined;
    for (let i = 1; !sibling && i < 40; i++) {
      model = adoptSystem(
        { kind: "orogen", spec: createDefaultOrogenSpec(`Import-${i}`) },
        { systemSeed: `Import-${i}` }
      );
      sibling = planetHomeworld()
        ? model.bodies.find(body => body.kind === "planet" && body.id !== model.homeworldId && isLandable(body))
        : undefined;
    }
    expect(sibling).toBeTruthy();
    const homeworldId = model.homeworldId;
    const siblingSurface = surfaceForBody(model, sibling!, "preview")!;
    const sector = {
      schemaVersion: 1 as const,
      exportedAt: new Date().toISOString(),
      system: {
        systemSeed: model.systemSeed,
        activeBodyId: homeworldId,
        worlds: [
          {
            bodyId: homeworldId,
            surface: model.homeworldSurface,
            civSeed: "civ-home",
            civ: CIV_OPTIONS,
            engine: engineVersions(),
            hash: "home-hash"
          }
        ],
        pinned: [homeworldId, sibling!.id]
      },
      worlds: [
        { bodyId: homeworldId, name: "Home", surface: model.homeworldSurface, hash: "home-hash", map: "chunk-home" },
        {
          bodyId: sibling!.id,
          name: sibling!.name,
          surface: siblingSurface,
          hash: "sibling-hash",
          map: "chunk-sibling"
        }
      ]
    };

    let controller!: AstralShellController;
    const loadSectorChunk = vi.fn(async (mapText: string) => {
      expect(mapText).toBe("chunk-home");
      await controller.restoreFromPersistence(
        buildEnvelopeFromSpec(
          model.homeworldSurface.kind === "orogen" ? model.homeworldSurface.spec : createDefaultOrogenSpec("x"),
          {
            system: { systemSeed: model.systemSeed, activeBodyId: homeworldId }
          }
        )
      );
    });
    controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {}),
      loadSectorChunk,
      serializeMap: () => "fresh-home"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.importSector(new Blob([JSON.stringify(sector)]));

    expect(loadSectorChunk).toHaveBeenCalledWith("chunk-home");
    expect(controller.getState().system?.systemSeed).toBe(model.systemSeed);
    expect(controller.getState().activeBodyId).toBe(homeworldId);
    expect(controller.getState().pinned).toEqual([homeworldId, sibling!.id]);
    expect(controller.getState().world).not.toBeNull();

    // Saving again keeps the unopened sibling's chunk byte-for-byte.
    const saved = await controller.buildSectorFile();
    expect(saved!.file.worlds.map(entry => entry.map)).toEqual(["fresh-home", "chunk-sibling"]);
    expect(saved!.file.systems[0]!.pinned).toEqual([homeworldId, sibling!.id]);

    mounted.dispose();
  });

  it("rebuilds an unpinned active world from its recipe on import", async () => {
    const spec = createDefaultOrogenSpec("Import-Recipe", { quality: "fast" });
    const surface = { kind: "orogen" as const, spec };
    const model = adoptSystem(surface, { systemSeed: "Import-Recipe" });
    const sector = {
      schemaVersion: 1 as const,
      exportedAt: new Date().toISOString(),
      system: {
        systemSeed: "Import-Recipe",
        activeBodyId: model.homeworldId,
        worlds: [
          {
            bodyId: model.homeworldId,
            surface,
            civSeed: "civ-recipe",
            civ: CIV_OPTIONS,
            engine: engineVersions(),
            hash: "recipe-hash"
          }
        ],
        pinned: []
      },
      worlds: []
    };

    const generatePlanet = vi.fn(async (requested: { seed: string }) => makeFakeWorld(requested.seed));
    const runFullPipeline = vi.fn(async () => {});
    const controller = new AstralShellController({
      generatePlanet,
      runFullPipeline,
      serializeMap: () => "rebuilt-map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.importSector(new Blob([JSON.stringify(sector)]));

    expect(generatePlanet).toHaveBeenCalledTimes(1);
    expect(generatePlanet.mock.calls[0]![0].seed).toBe("Import-Recipe");
    expect(runFullPipeline).toHaveBeenCalledWith(expect.anything(), "civ-recipe");
    expect(controller.getState().activeBodyId).toBe(model.homeworldId);
    expect(controller.getState().civCultures).toBe(CIV_OPTIONS.cultures);
    expect(controller.getState().world).not.toBeNull();

    // A world rebuilt from a recipe can still be pinned and saved.
    controller.togglePin(model.homeworldId);
    const saved = await controller.buildSectorFile();
    expect(saved!.file.worlds[0]!.map).toBe("rebuilt-map");
    expect(saved!.file.systems[0]!.recipes[0]!.civSeed).toBe("civ-recipe");

    mounted.dispose();
  });

  it("saves journal-backed edits as a recipe without a snapshot", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Journal-Save");
    await controller.zoomToSystem();
    const model = controller.getState().system!;
    const sibling = model.bodies.find(body => body.id !== model.homeworldId && isLandable(body));
    expect(sibling).toBeTruthy();

    globalThis.pack = {
      biomes: [
        { i: 0, name: "Marine" },
        { i: 1, name: "Forest", color: "#00ff00", habitability: 50, development: 0 }
      ]
    } as never;
    Biomes.rename(1, "Jungle");
    controller.refreshDirtyState();
    expect(controller.getState().dirty).toContain(model.homeworldId);

    const built = await controller.buildSectorFile();
    expect(built!.file.worlds).toEqual([]); // a recipe, no full snapshot
    const recipe = built!.file.systems[0]!.recipes.find(entry => entry.bodyId === model.homeworldId)!;
    expect(recipe.journal).toEqual([{ model: "Biomes", method: "rename", args: [1, "Jungle"] }]);
    expect(recipe.unjournaled).toBeUndefined();

    // A journal-backed world can be left without the snapshot guard.
    await controller.openBody(sibling!.id);
    expect(controller.getState().leaveGuard).toBeNull();
    expect(controller.getState().activeBodyId).toBe(sibling!.id);

    mounted.dispose();
  });

  it("threads the setting through options, culture set and recipes", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    controller.updateCivilizationOptions({ setting: "grimdark", premise: { atWar: { share: 0.5 } } });
    expect(controller.getState().civSetting).toBe("grimdark");
    expect(controller.getState().civCultureSet).toBe("grimdark");
    expect(controller.getState().civPremise).toEqual({ atWar: { share: 0.5 } });

    const settingSelect = mounted.root.querySelector<HTMLSelectElement>('[data-bind="setting"]')!;
    expect(settingSelect).not.toBeNull();
    expect([...settingSelect.options].some(option => option.value === "grimdark")).toBe(true);

    await controller.generateWorld("Setting-Recipe");
    expect(options.generation.setting).toBe("grimdark");
    expect(options.generation.premise).toEqual({ atWar: { share: 0.5 } });
    await controller.zoomToSystem();
    const built = await controller.buildSectorFile();
    const recipe = built!.file.systems[0]!.recipes[0]!;
    expect(recipe.generation?.setting).toBe("grimdark");
    expect(recipe.civ.setting).toBe("grimdark");
    expect(recipe.civ.premise).toEqual({ atWar: { share: 0.5 } });

    mounted.dispose();
  });

  it("builds a premise from its presets and rules in Create", async () => {
    const controller = new AstralShellController();
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    const neutral = PREMISE_PRESETS.find(preset => preset.id === "neutral-zone")!;
    mounted.root.querySelector<HTMLButtonElement>('[data-premise-preset="neutral-zone"]')!.click();
    expect(controller.getState().civPremise).toEqual(neutral.rules);
    expect(mounted.root.querySelector('[data-role="premise-blurb"]')?.textContent).toBe(neutral.blurb);

    const oneEmpire = mounted.root.querySelector<HTMLInputElement>('[data-premise-rule="oneEmpirePerCulture"]')!;
    expect(oneEmpire.checked).toBe(true);
    oneEmpire.click();
    expect(controller.getState().civPremise.oneEmpirePerCulture).toBeUndefined();
    expect(mounted.root.querySelector('[data-role="premise-blurb"]')?.textContent).toBe("Custom rules.");

    const zoneToggle = mounted.root.querySelector<HTMLInputElement>('[data-premise-on="neutralZone"]')!;
    const zoneRange = mounted.root.querySelector<HTMLInputElement>('[data-premise-range="neutralZone"]')!;
    expect(zoneToggle.checked).toBe(true);
    zoneToggle.click();
    expect(controller.getState().civPremise.neutralZone).toBeUndefined();
    expect(zoneRange.disabled).toBe(true);

    mounted.root.querySelector<HTMLButtonElement>('[data-premise-preset=""]')!.click();
    expect(controller.getState().civPremise).toEqual({});

    controller.updateCivilizationOptions({ premise: { dominantPower: { share: 0.4 } } });
    await controller.generateSector();
    expect(options.generation.premise).toEqual({ dominantPower: { share: 0.4 } });

    mounted.dispose();
  });

  it("toggles Hyperspace Currents from Create and writes it into sector generation", async () => {
    const generateSectorMap = vi.fn(async req => {
      (
        controller as unknown as {
          applySectorOptionsToFmg: (r: typeof req) => void;
        }
      ).applySectorOptionsToFmg(req);
    });
    const controller = new AstralShellController({ generateSectorMap });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    const field = mounted.root.querySelector<HTMLElement>('[data-role="sector-currents"]')!;
    const toggle = mounted.root.querySelector<HTMLInputElement>('[data-bind="sectorCurrents"]')!;
    expect(field.hidden).toBe(false);
    expect(toggle.checked).toBe(true);
    toggle.click();
    expect(toggle.checked).toBe(false);
    expect(controller.getState().sectorCurrents).toBe(false);

    await controller.generateSector("Sector-Currents");
    expect(generateSectorMap).toHaveBeenCalledWith(expect.objectContaining({ currents: false }));
    expect(options.map.politicalModel).toBe("sector");
    expect(options.map.sectorCurrents).toBe(false);

    mounted.dispose();
  });

  it("saves a sheet or note edit as authored recipe data without a snapshot", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Authored-Save");
    await controller.zoomToSystem();
    const model = controller.getState().system!;

    globalThis.pack.states = [{ i: 0 }, { i: 1, name: "Aeloria" }] as never;
    (globalThis.pack.states![1] as { kingdom?: unknown }).kingdom = { name: "Aeloria", turn: 3 };
    controller.refreshDirtyState();
    expect(controller.getState().dirty).toContain(model.homeworldId);

    const built = await controller.buildSectorFile();
    const recipe = built!.file.systems[0]!.recipes[0]!;
    expect(recipe.authored?.states).toEqual([{ id: 1, kingdom: { name: "Aeloria", turn: 3 } }]);
    expect(recipe.unjournaled).toBeUndefined();

    mounted.dispose();
  });

  it("saves and restores the chart with the sector file", async () => {
    const generateSectorMap = vi.fn(async () => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = { cells: { province: [0], religion: [0] }, burgs: [{ i: 0 }], states: [{ i: 0 }] } as never;
    });
    const controller = new AstralShellController({ generateSectorMap, serializeMap: () => "1|chart-map" });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateSector("Sector-Chart");

    const built = await controller.buildSectorFile();
    expect(built!.file.chart).toEqual({ seed: "Sector-Chart", map: "1|chart-map" });
    expect(built!.file.systems).toEqual([]);
    mounted.dispose();

    const loadSectorChunk = vi.fn(async () => {
      options.map.politicalModel = "sector";
      options.map.sectorCurrents = false;
    });
    const restoring = new AstralShellController({ loadSectorChunk, serializeMap: () => "1|chart-map" });
    const restored = mountAstralShell(restoring, { attachWebGL: false });
    await restoring.importSector(new Blob([JSON.stringify(built!.file)]));

    expect(loadSectorChunk).toHaveBeenCalledWith("1|chart-map");
    expect(restoring.getState().viewLevel).toBe("sector");
    expect(restoring.getState().hasSector).toBe(true);
    expect(restoring.getState().sectorSeed).toBe("Sector-Chart");
    expect(restoring.getState().sectorCurrents).toBe(false);
    expect(options.map.politicalModel).toBe("sector");
    expect(options.map.sectorCurrents).toBe(false);

    restored.dispose();
    options.map.politicalModel = "standard";
    options.map.sectorCurrents = true;
  });

  it("delivers sector:generated to a pinned script", async () => {
    const generateSectorMap = vi.fn(async () => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = {
        cells: { province: [0], religion: [0] },
        burgs: [{ i: 0 }],
        states: [{ i: 0 }],
        zones: []
      } as never;
    });
    const controller = new AstralShellController({ generateSectorMap, serializeMap: () => "1|chart-map" });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    controller.setScriptWorkspace({
      schemaVersion: 1,
      packages: [
        sealScriptPackage({
          meta: {
            id: "user/on-generated",
            title: "On Generated",
            version: "1.0.0",
            kind: "simulation",
            scopes: ["sector"],
            portable: true,
            tags: ["event"]
          },
          modules: [
            {
              id: "main",
              source: `@script id:"user/on-generated" kind:simulation scopes:[sector] portable:true

@on sector:generated when payload.empires >= 0
  ! sector.setPremise "neutral-zone"
`
            }
          ]
        })
      ]
    });

    await controller.generateSector("Sector-Event");

    expect(controller.getState().civPremise).toEqual(
      PREMISE_PRESETS.find(preset => preset.id === "neutral-zone")!.rules
    );
    mounted.dispose();
  });

  it("replays a journal when rebuilding a recipe on import", async () => {
    const spec = createDefaultOrogenSpec("Journal-Replay", { quality: "fast" });
    const surface = { kind: "orogen" as const, spec };
    const model = adoptSystem(surface, { systemSeed: "Journal-Replay" });
    const sector = {
      schemaVersion: 1 as const,
      exportedAt: new Date().toISOString(),
      system: {
        systemSeed: "Journal-Replay",
        activeBodyId: model.homeworldId,
        worlds: [
          {
            bodyId: model.homeworldId,
            surface,
            civSeed: "civ-journal",
            civ: CIV_OPTIONS,
            engine: engineVersions(),
            hash: "journal-hash",
            journal: [{ model: "Biomes" as const, method: "rename", args: [1, "Jungle"] }]
          }
        ],
        pinned: []
      },
      worlds: []
    };
    const runFullPipeline = vi.fn(async () => {
      globalThis.pack = {
        biomes: [
          { i: 0, name: "Marine" },
          { i: 1, name: "Forest", color: "#00ff00", habitability: 50, development: 0 }
        ]
      } as never;
    });
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async requested => makeFakeWorld(requested.seed)),
      runFullPipeline,
      serializeMap: () => "map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.importSector(new Blob([JSON.stringify(sector)]));

    expect(pack.biomes[1]!.name).toBe("Jungle");
    expect(controller.getState().world).not.toBeNull();
    expect(controller.getState().dirty).toEqual([]);
    expect(editJournal.canRebuild(spec.seed)).toBe(true);

    mounted.dispose();
  });

  it("guards a modified unpinned world before leaving it", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Dirty-1");
    expect(controller.getState().dirty).toEqual([]);
    await controller.zoomToSystem();

    const model = controller.getState().system!;
    const sibling = model.bodies.find(body => body.id !== model.homeworldId && isLandable(body));
    expect(sibling).toBeTruthy();

    // A real edit to the world data, then an attempt to travel away.
    globalThis.pack = {
      ...globalThis.pack,
      cells: { pop: [10, 20, 30], state: [1, 1, 1], culture: [1, 1, 1], province: [0, 1, 1], religion: [1, 1, 1] }
    } as never;
    // the direct pack write is not a journaled edit: the dirty check must escalate it
    controller.refreshDirtyState();
    expect(controller.getState().dirty).toContain(model.homeworldId);

    await controller.openBody(sibling!.id);

    expect(controller.getState().activeBodyId).toBe(model.homeworldId);
    expect(controller.getState().leaveGuard).not.toBeNull();
    const guardEl = mounted.root.querySelector<HTMLElement>('[data-role="leave-guard"]')!;
    expect(guardEl.hidden).toBe(false);

    // Cancel keeps the world; keep pins it, then the travel resumes.
    controller.cancelLeave();
    expect(controller.getState().leaveGuard).toBeNull();
    await controller.openBody(sibling!.id);
    controller.resolveLeave(true);
    await vi.waitFor(() => expect(controller.getState().activeBodyId).toBe(sibling!.id));
    expect(controller.getState().pinned).toContain(model.homeworldId);
    expect(controller.getState().dirty).toContain(model.homeworldId);

    mounted.dispose();
  });

  it("rerolls the star and siblings without touching the pinned planet", async () => {
    const homeWorld = makeFakeWorld("Reroll-Home");
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => homeWorld),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Reroll-Home");
    await controller.zoomToSystem();

    const before = controller.getState().system!;
    await controller.rerollSystem({ systemSeed: "Rerolled-1", starClass: "M" });
    const after = controller.getState().system!;

    expect(after.systemSeed).toBe("Rerolled-1");
    expect(after.starClass).toBe("M");
    expect(after.homeworldSurface).toEqual(before.homeworldSurface);
    expect(controller.getState().world).toBe(homeWorld);
    expect(controller.getState().activeBodyId).toBe(after.homeworldId);

    mounted.dispose();
  });

  it("opens a hostile skin as an outpost, not a full civilization", async () => {
    const seed = findSeedWithSkinSibling();
    expect(seed).toBeTruthy();
    const homeWorld = makeFakeWorld(seed!);
    const skinWorld = makeFakeWorld(`${seed}-skin`);
    const generateSkin = vi.fn(async () => skinWorld as unknown as SkinWorldData);
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => homeWorld),
      generateSkin,
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld(seed!);
    await controller.zoomToSystem();

    const model = controller.getState().system!;
    const skin = model.bodies.find(
      body =>
        body.id !== model.homeworldId && isLandable(body) && surfaceForBody(model, body, "preview")?.kind === "skin"
    )!;
    await controller.openBody(skin.id);

    expect(generateSkin).toHaveBeenCalledTimes(1);
    expect(options.generation.states.limit).toBeLessThanOrEqual(1);
    expect(options.generation.burgs.limit).toBeLessThanOrEqual(12);
    expect(options.generation.religions.limit).toBe(0);
    expect(options.generation.provinces.ratio).toBe(100);

    mounted.dispose();
  });

  it("generates a sector, drills into a system with SystemOriginContext, returns to sector, and supports Focus on 1 World", async () => {
    const runFullPipeline = vi.fn(async () => {});
    const generateSectorMap = vi.fn(async req => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = {
        cells: { province: [1], religion: [1] },
        cultures: [
          { i: 0, name: "Wildlands" },
          { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }
        ],
        states: [
          { i: 0, name: "Neutrals" },
          { i: 1, name: "Sol", form: "Republic", color: "#38bdf8" }
        ],
        provinces: [
          { i: 0, name: "" },
          { i: 1, name: "Core", fullName: "Core Sector" }
        ],
        religions: [
          { i: 0, name: "None" },
          { i: 1, name: "Starlight", form: "Organized" }
        ],
        burgs: [
          { i: 0 },
          { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 }
        ]
      } as never;
      options.map.seed = req.seed;
    });
    const generatePlanet = vi.fn(async spec => makeFakeWorld(spec.seed));
    const generateSkin = vi.fn(async (spec: { seed: string }) => makeFakeWorld(spec.seed) as unknown as SkinWorldData);

    const controller = new AstralShellController({
      generateSectorMap,
      generatePlanet,
      generateSkin,
      runFullPipeline
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    const ok = await controller.generateSector("Sector-42");
    expect(ok).toBe(true);
    expect(generateSectorMap).toHaveBeenCalledWith(
      expect.objectContaining({ seed: "Sector-42", shape: "oldWorld", stylePreset: "astral", currents: true })
    );
    expect(controller.getState().viewLevel).toBe("sector");
    expect(controller.getState().hasSector).toBe(true);

    // Entering a sector star system mounts the 3D System Orrery lazily without blocking on world/civ baking.
    await controller.enterSystemFromSector(1);
    expect(controller.getState().viewLevel).toBe("system");
    expect(controller.getState().mode).toBe("chart2d"); // the chart is the default landing view
    expect(controller.getState().activeSystemBurgId).toBe(1);
    expect(controller.getState().world).toBeNull();
    expect(controller.getState().spec.quality).toBe("preview");
    expect(controller.getState().spec.terrainDetail).toBe("preview");
    expect(generatePlanet).not.toHaveBeenCalled();
    expect(runFullPipeline).not.toHaveBeenCalled();
    // the empire, sector, system line moves into the top-center one-line breadcrumb
    expect(controller.getState().systemBanner).toBe("Sol, Core Sector");
    const breadcrumbEl = mounted.root.querySelector<HTMLElement>("#astral-breadcrumb")!;
    expect(breadcrumbEl.hidden).toBe(false);
    expect(breadcrumbEl.textContent).toContain("Sol, Core Sector, Altair");

    // Opening the anchor planet bakes it at preview detail with SystemOriginContext bound.
    const homeworldId = controller.getState().system!.homeworldId;
    await controller.openBody(homeworldId);
    expect(controller.getState().viewLevel).toBe("planet");
    expect(generatePlanet).toHaveBeenCalledWith(
      expect.objectContaining({ quality: "preview", terrainDetail: "preview" }),
      expect.anything()
    );
    expect(runFullPipeline).toHaveBeenCalledWith(
      expect.anything(),
      undefined,
      expect.objectContaining({
        originContext: expect.objectContaining({ burgId: 1, burgName: "Altair" })
      })
    );

    // Upscaling steps preview -> fast -> balanced -> high while keeping the system and origin context.
    const callsBeforeUpscale = generatePlanet.mock.calls.length;
    const upscaleBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="upscale-world"]')!;
    expect(upscaleBtn.hidden).toBe(false);
    expect(upscaleBtn.textContent).toContain("Fast");
    upscaleBtn.click();
    await vi.waitFor(() => expect(generatePlanet.mock.calls.length).toBe(callsBeforeUpscale + 1));
    await vi.waitFor(() => expect(controller.getState().generating).toBe(false));
    expect(controller.getState().spec.quality).toBe("fast");
    expect(controller.getState().spec.terrainDetail).toBe("fast");
    expect(generatePlanet).toHaveBeenLastCalledWith(
      expect.objectContaining({ quality: "fast", terrainDetail: "fast" }),
      expect.anything()
    );
    expect(runFullPipeline).toHaveBeenLastCalledWith(
      expect.anything(),
      undefined,
      expect.objectContaining({
        originContext: expect.objectContaining({ burgId: 1, burgName: "Altair" })
      })
    );

    // Returning to sector and re-entering restores the parked system without regenerating.
    await controller.returnToSector();
    expect(controller.getState().viewLevel).toBe("sector");
    expect(controller.getState().mode).toBe("map2d");
    expect(pack.burgs[1]!.name).toBe("Altair");

    const callsBeforeReentry = generatePlanet.mock.calls.length + generateSkin.mock.calls.length;
    await controller.enterSystemFromSector(1);
    expect(generatePlanet.mock.calls.length + generateSkin.mock.calls.length).toBe(callsBeforeReentry);

    // Adjusting an orbit updates the system model live.
    const targetPlanet = controller.getState().system!.bodies.find(body => body.kind === "planet")!;
    controller.setBodyOrbitAU(targetPlanet.id, 3.25);
    expect(controller.getState().system!.bodies.find(b => b.id === targetPlanet.id)!.orbit.semiMajorAxisAU).toBe(3.25);

    // Switching planet type on a single world runs the matching generator.
    await controller.focusOnSingleWorld();
    expect(controller.getState().viewLevel).toBe("planet");
    expect(controller.getState().mode).toBe("globe3d");
    controller.setPlanetType("martian");
    await controller.generateWorld();
    expect(generateSkin).toHaveBeenCalled();

    mounted.dispose();
  });

  it("regenerates a sector system's model, population and economy when its regime or culture set changes", async () => {
    const runFullPipeline = vi.fn(async () => {});
    const generateSectorMap = vi.fn(async req => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = {
        cells: { province: [1], religion: [1] },
        cultures: [
          { i: 0, name: "Wildlands" },
          { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }
        ],
        states: [
          { i: 0, name: "Neutrals" },
          { i: 1, name: "Sol", form: "Republic", color: "#38bdf8" }
        ],
        provinces: [
          { i: 0, name: "" },
          { i: 1, name: "Core", fullName: "Core Sector" }
        ],
        religions: [
          { i: 0, name: "None" },
          { i: 1, name: "Starlight", form: "Organized" }
        ],
        burgs: [
          { i: 0 },
          { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 }
        ]
      } as never;
      options.map.seed = req.seed;
    });
    const controller = new AstralShellController({
      generateSectorMap,
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateSector("Sector-Regime");
    const burg = pack.burgs[1]!;

    const autoMeta = controller.getSystemSocietyMeta(1)!;
    const autoPeople = peopleOf(burg);
    const economyRevision = SystemEconomy.revision;

    controller.setSectorSystemSocietyOptions(1, { cultureRegime: "swordAndPlanet" });
    const swordMeta = controller.getSystemSocietyMeta(1)!;
    expect(swordMeta.requestedRegime).toBe("swordAndPlanet");
    expect(swordMeta.regime).toBe("swordAndPlanet");
    expect(swordMeta.cultureSet).toBe("rpgFantasy");
    expect(peopleOf(burg)).toBeLessThan(autoPeople);
    expect(SystemEconomy.revision).toBeGreaterThan(economyRevision);

    controller.ensureSystemModel(1);
    const generated = controller.getState().system!;
    expect(generated.society?.regime).toBe("swordAndPlanet");
    expect(generated.society?.cultureSet).toBe("rpgFantasy");
    expect(generated.society?.systemPopulation).toBe(peopleOf(burg, swordMeta.settingId, swordMeta.regime));
    expect(generated.society?.cultures.length).toBeGreaterThan(0);

    const beforeCultureSet = generated.society!.cultures.map(culture => culture.name);
    controller.setSectorSystemSocietyOptions(1, { cultureSet: "highFantasy" });
    expect(controller.getSystemSocietyMeta(1)?.cultureSet).toBe("highFantasy");
    expect(controller.getState().system?.society?.cultureSet).toBe("highFantasy");
    expect(controller.getState().system?.society?.cultures.map(culture => culture.name)).not.toEqual(beforeCultureSet);

    const swordPeople = peopleOf(burg);
    controller.setSectorSystemSocietyOptions(1, { cultureRegime: "shattered" });
    expect(controller.getSystemSocietyMeta(1)?.requestedRegime).toBe("shattered");
    expect(controller.getState().system?.society?.regime).toBe("shattered");
    expect(peopleOf(burg)).toBeLessThan(swordPeople);
    expect(controller.getState().system?.society?.systemPopulation).toBe(
      peopleOf(burg, controller.getSystemSocietyMeta(1)?.settingId, "shattered")
    );

    controller.setSectorSystemSocietyOptions(1, { cultureRegime: "auto" });
    expect(controller.getSystemSocietyMeta(1)).toMatchObject({
      requestedRegime: "auto",
      regime: autoMeta.regime
    });
    expect(controller.getState().system?.society?.regime).toBe(autoMeta.regime);
    mounted.dispose();
  });

  it("forces the 2D chart on sector generation even when the bridge was in 3D", async () => {
    const setMode = vi.fn(async () => {});
    const controller = new AstralShellController({ generateSectorMap: vi.fn(async () => {}) });
    const globeStage = {
      setClouds: vi.fn(),
      setAutoRotate: vi.fn(),
      setOverlayOptions: vi.fn(),
      clearSystem: vi.fn(),
      setSystemMotion: vi.fn()
    };
    controller.attachViewportBridge({
      clearWorld: vi.fn(),
      setMode,
      getGlobeStage: () => globeStage
    } as never);

    await controller.generateSector("Sector-Boot-2D");

    expect(controller.getState().mode).toBe("map2d");
    expect(setMode).toHaveBeenCalledWith("map2d");
  });

  it("pins Its Full of Stars and Galaxy Silhouette to their templates and forced biome, with shape-sized defaults", async () => {
    const controller = new AstralShellController({ generateSectorMap: vi.fn(async () => {}) });
    const screen = {
      width: Math.max(240, Math.round(window.innerWidth || 1280)),
      height: Math.max(135, Math.round(window.innerHeight || 800))
    };
    expect(controller.getState()).toMatchObject({
      sectorShape: "oldWorld",
      sectorMapWidth: screen.width,
      sectorMapHeight: screen.height,
      sectorPixelDistance: 2,
      sectorCurrents: true
    });

    controller.updateSectorOptions({ shape: "verdant" });
    expect(controller.getState()).toMatchObject({
      sectorShape: "verdant",
      sectorMapWidth: screen.width,
      sectorMapHeight: screen.height,
      sectorPixelDistance: 2
    });
    expect(options.map.units.distance.scale).toBe(2);

    await controller.generateSector("Sector-Verdant");

    expect(options.generation.template).toBe("verdant");
    expect(options.generation.biome).toBe("Temperate deciduous forest");

    controller.updateSectorOptions({ shape: "galaxy" });
    expect(controller.getState()).toMatchObject({
      sectorShape: "galaxy",
      sectorMapWidth: 1200,
      sectorMapHeight: 1200,
      sectorPixelDistance: 83
    });
    expect(options.map.units.distance.scale).toBe(83);

    await controller.generateSector("Sector-Galaxy");

    expect(options.generation.template).toBe("galaxy");
    expect(options.generation.biome).toBe("Temperate deciduous forest");

    controller.updateSectorOptions({ shape: "pangea" });
    expect(controller.getState()).toMatchObject({
      sectorShape: "pangea",
      sectorMapWidth: screen.width,
      sectorMapHeight: screen.height,
      sectorPixelDistance: 2
    });
    await controller.generateSector("Sector-Verdant-2");
    expect(options.generation.template).toBe("pangea");
    expect(options.generation.biome).toBeUndefined();
  });

  it("keeps galaxy defaults editable and applies screen defaults to the other shapes", () => {
    const controller = new AstralShellController({ generateSectorMap: vi.fn(async () => {}) });
    const screen = {
      width: Math.max(240, Math.round(window.innerWidth || 1280)),
      height: Math.max(135, Math.round(window.innerHeight || 800))
    };
    expect(controller.getState()).toMatchObject({
      sectorMapWidth: screen.width,
      sectorMapHeight: screen.height,
      sectorPixelDistance: 2
    });

    controller.updateSectorOptions({ shape: "galaxy" });
    expect(controller.getState()).toMatchObject({
      sectorMapWidth: 1200,
      sectorMapHeight: 1200,
      sectorPixelDistance: 83
    });

    controller.updateSectorOptions({ mapWidth: 960, mapHeight: 720, pixelDistance: 120 });
    expect(controller.getState()).toMatchObject({
      sectorMapWidth: 960,
      sectorMapHeight: 720,
      sectorPixelDistance: 120
    });
    expect(options.map.units.distance.scale).toBe(120);

    controller.updateSectorOptions({ pixelDistance: 999 });
    expect(controller.getState().sectorPixelDistance).toBe(200);

    controller.updateSectorOptions({ shape: "oldWorld" });
    expect(controller.getState()).toMatchObject({
      sectorMapWidth: screen.width,
      sectorMapHeight: screen.height,
      sectorPixelDistance: 2
    });
    expect(options.map.units.distance.scale).toBe(2);

    controller.updateSectorOptions({ shape: "galaxy", mapWidth: 800, mapHeight: 600, pixelDistance: 50 });
    expect(controller.getState()).toMatchObject({
      sectorMapWidth: 800,
      sectorMapHeight: 600,
      sectorPixelDistance: 50
    });
  });

  it("renders scale bar, opens the system editor on a system click, 3-tier breadcrumb, and context-sensitive menus", async () => {
    const generateSectorMap = vi.fn(async req => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = {
        cells: { province: [1], religion: [1] },
        cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }],
        states: [{ i: 0 }, { i: 1, name: "Sol", form: "Republic", fullName: "Sol Republic", color: "#38bdf8" }],
        provinces: [{ i: 0 }, { i: 1, name: "Core", fullName: "Core Sector" }],
        religions: [{ i: 0 }, { i: 1, name: "Starlight", form: "Organized" }],
        burgs: [
          { i: 0 },
          { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 }
        ]
      } as never;
      options.map.seed = req.seed;
    });
    const controller = new AstralShellController({
      generateSectorMap,
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      generateSkin: vi.fn(async (spec: { seed: string }) => makeFakeWorld(spec.seed) as unknown as SkinWorldData),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateSector("Sector-UI");

    const scaleSector = mounted.root.querySelector<HTMLButtonElement>('[data-scale="sector"]')!;
    const scaleSystem = mounted.root.querySelector<HTMLButtonElement>('[data-scale="system"]')!;
    const scalePlanet = mounted.root.querySelector<HTMLButtonElement>('[data-scale="planet"]')!;
    expect(scaleSector.classList.contains("astral-scalebar__step--active")).toBe(true);
    expect(scaleSystem.disabled).toBe(true);

    // Sector panel visible on Create, Display, and Editors; Planet/System hidden
    const createSector = mounted.root.querySelector<HTMLElement>('[data-panel="create"] [data-scale-panel="sector"]')!;
    const createPlanet = mounted.root.querySelector<HTMLElement>('[data-panel="create"] [data-scale-panel="planet"]')!;
    expect(createSector.hidden).toBe(false);
    expect(createPlanet.hidden).toBe(true);

    // Display tab: the sector layer chips use State terminology and omit Cargo/Markets, no editor shortcuts
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="layers"]')!.click();
    const displayPanel = mounted.root.querySelector<HTMLElement>('[data-panel="layers"]')!;
    const layerLabels = [...displayPanel.querySelectorAll<HTMLButtonElement>("[data-sector-layer]")].map(
      btn => btn.textContent
    );
    expect(layerLabels).toContain("States");
    expect(layerLabels).toContain("Cultures");
    expect(layerLabels).toContain("Military");
    expect(layerLabels).not.toContain("Cargo");
    expect(layerLabels).not.toContain("Markets");
    expect(layerLabels).not.toContain("Trade");
    expect(displayPanel.querySelector('[data-action="open-goods"]')).toBeNull();
    expect(displayPanel.querySelector('[data-action="open-military"]')).toBeNull();

    // Editors tab: Sector groups and buttons match refactored structure and State terminology
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="editors"]')!.click();
    const editorsSector = mounted.root.querySelector<HTMLElement>(
      '[data-panel="editors"] [data-scale-panel="sector"]'
    )!;
    const editorSections = [...editorsSector.querySelectorAll<HTMLElement>(".astral-section")].map(section => ({
      title: section.querySelector(".astral-caption")?.textContent,
      buttons: [...section.querySelectorAll<HTMLButtonElement>("[data-sector-editor]")].map(b => b.textContent)
    }));
    expect(editorSections).toEqual([
      {
        title: "States",
        buttons: ["Star Systems", "States", "State Size Profiles", "Galactic Sectors", "Diplomacy", "Fleets & Armies"]
      },
      {
        title: "Infrastructure & Anomalies",
        buttons: ["Hyperlanes", "FTL Networks", "Megastructures", "Production Chains", "Anomalies", "Zones"]
      },
      {
        title: "Peoples",
        buttons: ["Species & Cultures", "Namebase Editor", "Creeds", "Organizations", "Characters", "Emblems"]
      },
      {
        title: "Presentation",
        buttons: ["Units & Scale", "Labels", "Rulers", "Data Charts"]
      }
    ]);

    // Selecting a star system enables System scale and opens the System Editor instead of an inspector card
    document.dispatchEvent(new CustomEvent("astral:system-select", { detail: { burgId: 1 } }));
    expect(scaleSystem.disabled).toBe(false);
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    expect(inspector.hidden).toBe(true);
    await vi.waitFor(() => expect(vi.mocked(AstralSystemEditor.open)).toHaveBeenCalledWith(1));

    // The System scale button enters the selected system (landing in the 2D chart) and reveals System menus & 3-tier breadcrumb
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="create"]')!.click();
    scaleSystem.click();
    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("system"));
    expect(controller.getState().mode).toBe("chart2d");

    expect(scaleSystem.classList.contains("astral-scalebar__step--active")).toBe(true);
    const createSystem = mounted.root.querySelector<HTMLElement>('[data-panel="create"] [data-scale-panel="system"]')!;
    expect(createSystem.hidden).toBe(false);
    expect(createSector.hidden).toBe(true);

    const breadcrumb = mounted.root.querySelector<HTMLElement>("#astral-breadcrumb")!;
    expect(breadcrumb.hidden).toBe(false);
    expect(breadcrumb.querySelector('[data-action="sector-return"]')).toBeNull();

    // Planet Type selector swaps between Orogen V2 and Skin controls in World view (lazily opening the body)
    scalePlanet.click();
    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("planet"));
    const planetSelect = mounted.root.querySelector<HTMLSelectElement>('[data-bind="planetType"]')!;
    planetSelect.value = "martian";
    planetSelect.dispatchEvent(new Event("change"));
    expect(controller.getState().planetType).toBe("martian");
    expect(mounted.root.querySelector<HTMLElement>('[data-role="orogen-fields"]')!.hidden).toBe(true);
    expect(mounted.root.querySelector<HTMLElement>('[data-role="skin-fields"]')!.hidden).toBe(false);

    // Clicking Sector in scalebar returns to Sector scale
    scaleSector.click();
    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("sector"));
    expect(breadcrumb.hidden).toBe(true);

    mounted.dispose();
  });

  it("drives sector shape/scale/presets, system astrophysics UI controls, double-click entry, and Focus on 1 World", async () => {
    const generateSectorMap = vi.fn(async req => {
      globalThis.grid = {
        points: [
          [100, 100],
          [200, 200]
        ],
        cells: { i: [0, 1] }
      } as never;
      globalThis.pack = {
        cells: { province: [1, 1], religion: [1, 1] },
        cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }],
        states: [{ i: 0 }, { i: 1, name: "Sol", form: "Republic", fullName: "Sol Republic", color: "#38bdf8" }],
        provinces: [{ i: 0 }, { i: 1, name: "Core", fullName: "Core Sector" }],
        religions: [{ i: 0 }, { i: 1, name: "Starlight", form: "Organized" }],
        burgs: [
          { i: 0 },
          { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 },
          { i: 2, name: "Vega", cell: 1, x: 200, y: 200, population: 40, capital: 0, state: 1, culture: 1, port: 0 }
        ]
      } as never;
      options.map.seed = req.seed;
    });
    const generatePlanet = vi.fn(async spec => makeFakeWorld(spec.seed));
    const generateSkin = vi.fn(async (spec: { seed: string }) => makeFakeWorld(spec.seed) as unknown as SkinWorldData);
    const controller = new AstralShellController({
      generateSectorMap,
      generatePlanet,
      generateSkin,
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    // Sector shape, size, and ly/px controls in Create tab
    const shapeSelect = mounted.root.querySelector<HTMLSelectElement>('[data-bind="sectorShape"]')!;
    shapeSelect.value = "isthmus";
    shapeSelect.dispatchEvent(new Event("change"));
    const widthInput = mounted.root.querySelector<HTMLInputElement>('[data-bind="sectorMapWidth"]')!;
    widthInput.value = "960";
    widthInput.dispatchEvent(new Event("change"));
    const pxDistInput = mounted.root.querySelector<HTMLInputElement>('[data-bind="sectorPixelDistance"]')!;
    pxDistInput.value = "5.5";
    pxDistInput.dispatchEvent(new Event("input"));
    const stellarDensityInput = mounted.root.querySelector<HTMLInputElement>('[data-bind="sectorStellarDensity"]')!;
    stellarDensityInput.value = "240";
    stellarDensityInput.dispatchEvent(new Event("input"));

    mounted.root.querySelector<HTMLButtonElement>('[data-action="generate-sector"]')!.click();
    await vi.waitFor(() => expect(controller.getState().hasSector).toBe(true));
    expect(generateSectorMap).toHaveBeenLastCalledWith(
      expect.objectContaining({ shape: "isthmus", width: 960, pixelDistance: 5.5, stellarDensity: 240 })
    );
    expect(controller.getState().sectorPixelDistance).toBe(5.5);
    expect(controller.getState().sectorStellarDensity).toBe(240);
    expect(options.generation.geography).toEqual({ mapSize: 33, latitude: 50, longitude: 50 });
    expect(options.map.climate.precipitation).toBe(240);

    // The sector map's double-click event enters the system
    document.dispatchEvent(new CustomEvent("astral:system-enter", { detail: { burgId: 2 } }));
    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("system"));
    expect(controller.getState().activeSystemBurgId).toBe(2);

    // System controls: Force Habitable, Planet Count, Orbit Spacing, Per-Planet Orbit AU, and Reroll
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="create"]')!.click();
    const forceHabBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="system-force-habitable"]')!;
    const beforeForceHab = controller.getState().systemForceHabitable;
    forceHabBtn.click();
    expect(controller.getState().systemForceHabitable).toBe(!beforeForceHab);

    const countRange = mounted.root.querySelector<HTMLInputElement>('[data-bind="systemPlanetCount"]')!;
    countRange.value = "4";
    countRange.dispatchEvent(new Event("input"));
    expect(controller.getState().systemPlanetCount).toBe(4);

    const orbitScaleRange = mounted.root.querySelector<HTMLInputElement>('[data-bind="systemOrbitScale"]')!;
    orbitScaleRange.value = "1.5";
    orbitScaleRange.dispatchEvent(new Event("input"));
    expect(controller.getState().systemOrbitScale).toBe(1.5);

    const rerollBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="system-reroll"]')!;
    rerollBtn.click();
    await vi.waitFor(() =>
      expect(controller.getState().system?.bodies.filter(b => b.kind === "planet").length).toBe(4)
    );

    const firstPlanet = controller.getState().system!.bodies.find(b => b.kind === "planet")!;
    const bodyOrbitRange = mounted.root.querySelector<HTMLInputElement>('[data-bind="bodyOrbitAU"]')!;
    bodyOrbitRange.value = "4.2";
    bodyOrbitRange.dispatchEvent(new Event("input"));
    expect(controller.getState().system!.bodies.find(b => b.id === firstPlanet.id)!.orbit.semiMajorAxisAU).toBe(4.2);

    // Focus on 1 World from Sector jumps straight to Earth-like Orogen V2 World
    await controller.returnToSector();
    const callsBeforeFocus = generatePlanet.mock.calls.length;
    mounted.root.querySelector<HTMLButtonElement>('[data-action="focus-single-world"]')!.click();
    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("planet"));
    expect(controller.getState().planetType).toBe("terran");
    expect(generatePlanet.mock.calls.length).toBe(callsBeforeFocus + 1);
    expect(mounted.root.querySelector<HTMLElement>('[data-role="sector-currents"]')!.hidden).toBe(true);

    mounted.dispose();
  });

  it("preserves explicit sector and civ options across Options.randomize() and anchors sectors in the Tropics", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async req => {
        Options.setGraphSize(req.width, req.height);
        Options.randomize();
        // Mirror generate()'s applyOverrides hook right after Options.randomize().
        (
          controller as unknown as {
            applySectorOptionsToFmg: (r: typeof req) => void;
          }
        ).applySectorOptionsToFmg(req);
        globalThis.grid = {
          points: [[100, 100]],
          cells: { i: [0] },
          features: [{ land: true, border: false }]
        } as never;
        Coordinates.generate();
      })
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    controller.updateSectorOptions({
      seed: "Fixed-Seed-99",
      shape: "pangea",
      mapWidth: 1024,
      mapHeight: 640,
      pixelDistance: 8.5,
      stellarDensity: 315,
      currents: false
    });
    controller.updateCivilizationOptions({
      density: 7,
      cultureSet: "grimdark",
      cultures: 8,
      states: 12,
      religions: 3,
      freeBurgs: 25,
      provincesRatio: 40,
      sizeVariety: 6.5,
      burgs: 320
    });

    await controller.generateSector();

    expect(options.generation.template).toBe("pangea");
    expect(options.generation.biome).toBeUndefined();
    expect(options.generation.graph.width).toBe(1024);
    expect(options.generation.graph.height).toBe(640);
    expect(options.generation.graph.density).toBe(7);
    expect(options.map.graph.points).toBe(40000);
    expect(options.generation.cultures.set).toBe("grimdark");
    expect(options.map.cultures.set).toBe("grimdark");
    expect(options.generation.cultures.limit).toBe(8);
    expect(options.generation.states.limit).toBe(12);
    expect(options.generation.religions.limit).toBe(3);
    expect(options.generation.states.freeBurgs).toBe(25);
    expect(options.generation.provinces.ratio).toBe(40);
    expect(options.generation.states.sizeVariety).toBe(6.5);
    expect(options.generation.burgs.limit).toBe(320);
    expect(options.map.units.distance.scale).toBe(8.5);
    expect(options.map.climate.precipitation).toBe(315);
    expect(options.map.politicalModel).toBe("sector");
    expect(options.map.sectorCurrents).toBe(false);
    expect(controller.getState().sectorCurrents).toBe(false);
    expect(options.map.geography).toMatchObject({ mapSize: 33, latitude: 50, longitude: 50 });
    expect(options.map.geography.coordinates.latN).toBeCloseTo(29.7, 1);
    expect(options.map.geography.coordinates.latS).toBeCloseTo(-29.7, 1);

    mounted.dispose();
  });

  it("shows the centered planet card on system entry and flies to clicked siblings without generating them until Open world", async () => {
    const generateSectorMap = vi.fn(async () => {
      globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
      globalThis.pack = {
        cells: { province: [1], religion: [1] },
        cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }],
        states: [{ i: 0 }, { i: 1, name: "Sol", form: "Republic", fullName: "Sol Republic", color: "#38bdf8" }],
        provinces: [{ i: 0 }, { i: 1, name: "Core", fullName: "Core Sector" }],
        religions: [{ i: 0 }, { i: 1, name: "Starlight", form: "Organized" }],
        burgs: [
          { i: 0 },
          { i: 1, name: "Altair", cell: 0, x: 100, y: 100, population: 250, capital: 1, state: 1, culture: 1, port: 1 }
        ]
      } as never;
    });
    const generatePlanet = vi.fn(async spec => makeFakeWorld(spec.seed));
    const generateSkin = vi.fn(async (spec: { seed: string }) => makeFakeWorld(spec.seed) as unknown as SkinWorldData);
    const runFullPipeline = vi.fn(async () => {});

    const controller = new AstralShellController({
      generateSectorMap,
      generatePlanet,
      generateSkin,
      runFullPipeline,
      runCivPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    const globeStage = {
      setClouds: vi.fn(),
      setAutoRotate: vi.fn(),
      setOverlayOptions: vi.fn(),
      setSystem: vi.fn(),
      flyToSystem: vi.fn(),
      focusSystemBody: vi.fn(),
      landOnBody: vi.fn(),
      clearSystem: vi.fn(),
      setSystemMotion: vi.fn()
    };
    const chartStageCalls = { setModel: vi.fn(), setThumbnails: vi.fn() };
    controller.attachViewportBridge({
      clearWorld: vi.fn(),
      setWorld: vi.fn(),
      refreshFmgLayers: vi.fn(async () => {}),
      setMode: vi.fn(async () => {}),
      getGlobeStage: () => globeStage,
      getChartStage: () => ({
        setModel: chartStageCalls.setModel,
        setThumbnails: chartStageCalls.setThumbnails,
        setSelection: vi.fn(),
        setSelectedPortal: vi.fn(),
        setPlacing: vi.fn(),
        setToggles: vi.fn(),
        fit: vi.fn()
      })
    } as never);

    await controller.generateSector("Orrery-UI-1");
    await controller.enterSystemFromSector(1, { mode: "globe3d" }); // this test drives the orrery

    const model = controller.getState().system!;
    const homeworld = model.bodies.find(body => body.id === model.homeworldId)!;
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;

    expect(controller.getState().viewLevel).toBe("system");
    expect(controller.getState().selectedBodyId).toBe(homeworld.id);
    // the chart sync delivered the model, and the thumbnail plumbing ran (jsdom paints nothing)
    expect(chartStageCalls.setModel).toHaveBeenCalled();
    expect(chartStageCalls.setThumbnails).toHaveBeenCalled();
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain(homeworld.name);
    expect(inspector.querySelector<HTMLButtonElement>(`[data-open-body="${homeworld.id}"]`)).not.toBeNull();
    expect(generatePlanet).not.toHaveBeenCalled();

    const sibling = model.bodies.find(body => body.id !== homeworld.id && isLandable(body))!;
    expect(sibling).toBeTruthy();

    // Focusing another world flies to it and shows its info card without generating.
    controller.focusBody(sibling.id);
    expect(globeStage.focusSystemBody).toHaveBeenCalledWith(sibling.id);
    expect(controller.getState().viewLevel).toBe("system");
    expect(controller.getState().selectedBodyId).toBe(sibling.id);
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain(sibling.name);
    expect(generatePlanet).not.toHaveBeenCalled();
    expect(generateSkin).not.toHaveBeenCalled();
    expect(runFullPipeline).not.toHaveBeenCalled();

    // Hovering off onto empty space does not wipe out the focused world's card, and clicking Open world generates it.
    controller.setInspectedPick(null);
    const openBtn = inspector.querySelector<HTMLButtonElement>(`[data-open-body="${sibling.id}"]`)!;
    expect(openBtn).not.toBeNull();
    openBtn.click();

    await vi.waitFor(() => expect(controller.getState().viewLevel).toBe("planet"));
    expect(controller.getState().activeBodyId).toBe(sibling.id);
    expect(generatePlanet.mock.calls.length + generateSkin.mock.calls.length).toBe(1);

    mounted.dispose();
  });

  it("updates system society live and passes bodySociety when opening a world", async () => {
    const fakePlanet = makeFakeWorld("Soc-Earth");
    const fakeSkin = {
      kind: "skin",
      spec: { archetype: "martian", seed: "Soc-Mars", labels: [], cratering: 0.45, liquids: 0.2 },
      albedo: { width: 1, height: 1, data: new Uint8ClampedArray(4) }
    } as unknown as SkinWorldData;
    const runFullPipeline = vi.fn(async () => {});
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => fakePlanet),
      generateSkin: vi.fn(async () => fakeSkin),
      runFullPipeline
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.generateWorld("Soc-Earth");
    const system = controller.ensureSystem();
    expect(system?.society?.regime).toBe("nearFuture");

    controller.setSystemSocietyOptions({ cultureRegime: "swordAndPlanet" });
    const updated = controller.getState().system!;
    expect(updated.society?.regime).toBe("swordAndPlanet");
    expect(updated.society?.habitabilityBoost).toBe(true);

    const sibling = updated.bodies.find(body => body.id !== updated.homeworldId && isLandable(body))!;
    expect(sibling).toBeTruthy();
    await controller.openBody(sibling.id);

    expect(runFullPipeline).toHaveBeenLastCalledWith(
      expect.anything(),
      undefined,
      expect.objectContaining({
        systemSociety: updated.society,
        bodySociety: updated.society!.bodies[sibling.id]
      })
    );

    mounted.dispose();
  });

  it("wires system culture controls and renders body society on the planet inspector card", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => makeFakeWorld("UI-Soc-Home")),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.generateWorld("UI-Soc-Home");
    await controller.zoomToSystem();
    expect(controller.getState().viewLevel).toBe("system");

    const regimeSelect = mounted.root.querySelector<HTMLSelectElement>('[data-bind="systemCultureRegime"]')!;
    const boostBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="system-habitability-boost"]')!;
    const rerollSocBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="system-reroll-society"]')!;
    const summaryEl = mounted.root.querySelector<HTMLElement>('[data-role="system-society-summary"]')!;

    expect(summaryEl.textContent).toContain("Near Future");

    regimeSelect.value = "swordAndPlanet";
    regimeSelect.dispatchEvent(new Event("change"));
    expect(controller.getState().system?.society?.regime).toBe("swordAndPlanet");
    expect(controller.getState().viewLevel).toBe("system");
    expect(boostBtn.classList.contains("astral-chip--active")).toBe(true);
    expect(summaryEl.textContent).toContain("Sword and Planet");

    const localCultBtn = mounted.root.querySelector<HTMLButtonElement>('[data-action="system-local-cultures"]')!;
    expect(localCultBtn.classList.contains("astral-chip--active")).toBe(false);
    expect(controller.getState().system?.society?.localCultures).toBe(false);
    expect(controller.getState().system?.society?.cultures.every(c => !c.parentCultureId)).toBe(true);

    localCultBtn.click();
    expect(localCultBtn.classList.contains("astral-chip--active")).toBe(true);
    expect(controller.getState().system?.society?.localCultures).toBe(true);
    expect(controller.getState().system?.society?.cultures.some(c => Boolean(c.parentCultureId))).toBe(true);
    localCultBtn.click();
    expect(localCultBtn.classList.contains("astral-chip--active")).toBe(false);
    expect(controller.getState().system?.society?.localCultures).toBe(false);

    const beforeIds = controller.getState().system!.bodies.map(b => b.id);
    const beforeSeed = controller.getState().system!.societySeed;
    rerollSocBtn.click();
    expect(controller.getState().system!.societySeed).not.toBe(beforeSeed);
    expect(controller.getState().system!.bodies.map(b => b.id)).toEqual(beforeIds);

    const coreBtns = [...mounted.root.querySelectorAll<HTMLButtonElement>("[data-system-core]")];
    expect(coreBtns.length).toBe(3);
    coreBtns.find(btn => btn.dataset.systemCore === "several")!.click();
    expect(controller.getState().system?.coreWorlds).toBe("several");
    expect(controller.getState().systemCoreWorlds).toBe("several");
    expect(controller.getState().system?.society?.cores.length).toBeGreaterThanOrEqual(1);
    expect(mounted.root.querySelector('[data-role="system-cores-summary"]')).toBeNull();
    expect(mounted.root.querySelector('[data-action="system-open-world"]')).toBeNull();
    coreBtns.find(btn => btn.dataset.systemCore === "one")!.click();
    expect(controller.getState().system?.society?.cores.length).toBe(1);

    boostBtn.click();
    expect(controller.getState().system?.society?.habitabilityBoost).toBe(false);
    expect(boostBtn.classList.contains("astral-chip--active")).toBe(false);

    await controller.setMode("chart2d");
    expect(controller.getState().mode).toBe("chart2d");
    await controller.setMode("globe3d");
    expect(controller.getState().mode).toBe("globe3d");

    const sibling = controller
      .getState()
      .system!.bodies.find(body => body.id !== controller.getState().system!.homeworldId && isLandable(body))!;
    controller.focusBody(sibling.id);
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    expect(inspector.textContent).toContain(sibling.name);
    expect(inspector.querySelector(`[data-open-body="${sibling.id}"]`)).not.toBeNull();
    const polities = controller.getState().system!.society!.bodies[sibling.id]?.polities ?? [];
    const bodySocCard = mounted.root.querySelector<HTMLElement>('[data-role="body-society"]');
    if (polities.length > 0) {
      expect(bodySocCard).not.toBeNull();
      expect(bodySocCard!.textContent).toContain(polities[0]!.name);
    } else {
      expect(bodySocCard).toBeNull();
    }

    const moon = controller.getState().system!.bodies.find(body => body.kind === "moon");
    if (moon) {
      controller.focusBody(moon.id);
      expect(inspector.textContent).toContain("km");
      expect(inspector.textContent).not.toContain("AU");
    }

    mounted.dispose();
  });

  it("adds, renames, and removes chart portals and persists them in the envelope and sector file", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {}),
      serializeMap: () => "saved-map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.generateWorld("Portal-1");
    controller.ensureSystem();
    const ids = controller
      .getState()
      .system!.bodies.filter(body => body.kind === "planet")
      .map(body => body.id);
    controller.addPortal(ids[0]!, ids[1]!);
    expect(controller.getState().system!.portals).toHaveLength(1);
    controller.addPortal(ids[1]!, ids[0]!); // the same pair reversed: ignored
    expect(controller.getState().system!.portals).toHaveLength(1);

    const portalId = controller.getState().system!.portals[0]!.id;
    controller.setSelectedPortal(portalId);
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    expect(inspector.textContent).toContain("Portal");
    const nameInput = inspector.querySelector<HTMLInputElement>("[data-portal-name]")!;
    nameInput.value = "The Shortcut";
    inspector.querySelector<HTMLButtonElement>("[data-portal-action='rename']")!.click();
    expect(controller.getState().system!.portals[0]!.name).toBe("The Shortcut");
    inspector.querySelector<HTMLButtonElement>("[data-portal-action='remove']")!.click();
    expect(controller.getState().system!.portals).toHaveLength(0);
    expect(controller.getState().selectedPortalId).toBeNull();

    controller.addPortal(ids[0]!, ids[1]!);
    const envelope = controller.getPersistenceEnvelope()!;
    const savedPortal = controller.getState().system!.portals[0]!;
    expect(envelope.system?.portals).toEqual([
      { id: savedPortal.id, fromBodyId: savedPortal.fromBodyId, toBodyId: savedPortal.toBodyId, lock: true }
    ]);
    const saved = await controller.buildSectorFile();
    expect(saved!.file.systems[0]!.options.portals?.length).toBe(1);
    await controller.clearOrogenWorld();
    await controller.importSector(new Blob([JSON.stringify(saved!.file)]));
    expect(controller.getState().system!.portals.length).toBe(1);

    mounted.dispose();
  });

  it("uses the 2D chart only at system scale and leaves it on every way out", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => makeFakeWorld("Chart-Mode-1")),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.generateWorld("Chart-Mode-1");
    // the chart is a system-scale mode: a planet-scale request is ignored
    await controller.setMode("chart2d");
    expect(controller.getState().mode).toBe("globe3d");

    await controller.zoomToSystem();
    await controller.setMode("chart2d");
    expect(controller.getState().mode).toBe("chart2d");
    // older builds must still read the save: the envelope never carries the chart mode
    expect(controller.getPersistenceEnvelope()?.mode).not.toBe("chart2d");

    // opening a world leaves the chart
    const home = controller.getState().system!.homeworldId;
    const sibling =
      controller.getState().system!.bodies.find(body => body.id !== home && isLandable(body)) ??
      controller.getState().system!.bodies.find(body => body.id === home)!;
    await controller.openBody(sibling.id);
    expect(controller.getState().mode).toBe("globe3d");
    expect(controller.getState().viewLevel).toBe("planet");

    // so does returning to the planet
    await controller.zoomToSystem();
    await controller.setMode("chart2d");
    controller.returnToPlanet();
    expect(controller.getState().mode).toBe("globe3d");
    expect(controller.getState().viewLevel).toBe("planet");

    mounted.dispose();
  });

  it("persists societySeed, regime, and habitabilityBoost across envelopes and unpinned sector rebuilds", async () => {
    const runFullPipeline = vi.fn(async () => {});
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline,
      serializeMap: () => "saved-map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });

    await controller.generateWorld("Persist-Soc");
    controller.ensureSystem();
    controller.setSystemSocietyOptions({
      cultureRegime: "swordAndPlanet",
      coreWorlds: "several",
      habitabilityBoost: true
    });
    controller.rerollSystemSociety();

    const originalSystem = controller.getState().system!;
    const savedSeed = originalSystem.societySeed!;
    const envelope = controller.getPersistenceEnvelope()!;
    expect(envelope.system?.cultureRegime).toBe("swordAndPlanet");
    expect(envelope.system?.coreWorlds).toBe("several");
    expect(envelope.system?.habitabilityBoost).toBe(true);
    expect(envelope.system?.societySeed).toBe(savedSeed);

    await controller.clearOrogenWorld();
    await controller.restoreFromPersistence(envelope);
    const restored = controller.getState().system!;
    expect(restored.cultureRegime).toBe("swordAndPlanet");
    expect(restored.coreWorlds).toBe("several");
    expect(controller.getState().systemCoreWorlds).toBe("several");
    expect(restored.habitabilityBoost).toBe(true);
    expect(restored.societySeed).toBe(savedSeed);
    expect(restored.society?.cultures.map(c => c.name)).toEqual(originalSystem.society!.cultures.map(c => c.name));

    const savedSector = await controller.buildSectorFile();
    expect(savedSector!.file.systems[0]!.options.societySeed).toBe(savedSeed);
    expect(savedSector!.file.systems[0]!.options.coreWorlds).toBe("several");
    await controller.clearOrogenWorld();
    await controller.importSector(new Blob([JSON.stringify(savedSector!.file)]));
    expect(controller.getState().system?.societySeed).toBe(savedSeed);
    expect(controller.getState().systemCoreWorlds).toBe("several");
    expect(runFullPipeline).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        systemSociety: expect.objectContaining({ regime: "swordAndPlanet" }),
        bodySociety: expect.anything()
      })
    );

    mounted.dispose();
  });

  it("opens system editors for cultures, polities, routes, and portals and persists edits", async () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      runFullPipeline: vi.fn(async () => {}),
      serializeMap: () => "saved-map"
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("Sys-Edit");
    await controller.zoomToSystem();
    await controller.setMode("chart2d");

    // Display tab has no Add portal / Fit chart buttons.
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="layers"]')!.click();
    expect(mounted.root.querySelector('[data-action="portal-add"]')).toBeNull();
    expect(mounted.root.querySelector('[data-action="chart-fit"]')).toBeNull();

    // Create tab puts society summary at the top of system panel and omits core summary / Open World.
    const createSys = mounted.root.querySelector<HTMLElement>('[data-panel="create"] [data-scale-panel="system"]')!;
    expect(createSys.firstElementChild?.getAttribute("data-role")).toBe("system-society-summary");

    // Editors tab has no Solar System info text or Return to Planet / Back to Sector, and has Open System Editor + 4 editors.
    mounted.root.querySelector<HTMLButtonElement>('[data-tab="editors"]')!.click();
    const editorsSys = mounted.root.querySelector<HTMLElement>('[data-panel="editors"] [data-scale-panel="system"]')!;
    expect(editorsSys.textContent).not.toContain("Solar System Tools");
    expect(editorsSys.querySelector('[data-action="system-to-planet"]')).toBeNull();
    expect(editorsSys.querySelector('[data-action="editors-back-sector"]')).toBeNull();
    expect(editorsSys.firstElementChild?.firstElementChild?.getAttribute("data-action")).toBe("edit-active-system");

    // 1. Cultures editor (FMG table-based dialog with lineage + clickable claims popup)
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="cultures"]')!.click();
    const cultDialog = document.getElementById("systemCulturesEditor")!;
    expect(cultDialog).not.toBeNull();
    expect(cultDialog.classList.contains("editorDialog")).toBe(true);
    expect(cultDialog.querySelector(".table > .header")).not.toBeNull();
    expect(cultDialog.querySelector('.table > .header [data-col="lineage"]')).not.toBeNull();
    const firstCultRow = cultDialog.querySelector<HTMLElement>(".table > .states")!;
    const editedCultId = firstCultRow.dataset.id!;
    const firstCultInput = firstCultRow.querySelector<HTMLInputElement>('input[data-col="name"]')!;
    firstCultInput.value = "Edited Martians";
    firstCultInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system?.society?.cultures.find(c => c.id === editedCultId)?.name).toBe(
      "Edited Martians"
    );
    expect(firstCultRow.querySelector('[data-col="lock"]')).not.toBeNull();
    // Clicking Claims opens the per-culture claims sub-dialog and adjusts share %
    firstCultRow.querySelector<HTMLElement>(".cultureClaims")!.click();
    const cultClaimsDialog = document.getElementById("systemCultureClaimsEditor")!;
    expect(cultClaimsDialog).not.toBeNull();
    expect(cultClaimsDialog.querySelector('.table > .states [data-col="lock"]')).not.toBeNull();
    const shareInput = cultClaimsDialog.querySelector<HTMLInputElement>('.table > .states input[data-col="share"]');
    if (shareInput) {
      shareInput.value = "42";
      shareInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // 2. Polities & Claims editor (FMG table-based dialog with Charter (Patron) column)
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="polities"]')!.click();
    const polDialog = document.getElementById("systemPolitiesEditor")!;
    expect(polDialog).not.toBeNull();
    expect(polDialog.classList.contains("editorDialog")).toBe(true);
    const patronSelect = polDialog.querySelector<HTMLSelectElement>('.table > .states select[data-col="patron"]')!;
    expect(patronSelect).not.toBeNull();
    const offworldOpts = [...patronSelect.options].filter(o => o.value !== "");
    expect(offworldOpts.some(o => /\(.+\)/.test(o.textContent ?? "") || o.textContent!.length > 0)).toBe(true);
    const firstPolRow = polDialog.querySelector<HTMLElement>(".table > .states")!;
    const firstPolInput = firstPolRow.querySelector<HTMLInputElement>('input[data-col="name"]')!;
    firstPolInput.value = "Edited Directorate";
    firstPolInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(
      Object.values(controller.getState().system?.society?.bodies ?? {}).some(b =>
        b.polities.some(p => p.name === "Edited Directorate")
      )
    ).toBe(true);
    expect(firstPolRow.querySelector('[data-col="lock"]')).not.toBeNull();

    // 3. Planets editor
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="planets"]')!.click();
    const planetsDialog = document.getElementById("systemPlanetsEditor")!;
    expect(planetsDialog).not.toBeNull();
    expect(planetsDialog.classList.contains("editorDialog")).toBe(true);
    const planetRow = planetsDialog.querySelector<HTMLElement>(".table > .states")!;
    const editedPlanetId = planetRow.dataset.id!;
    const planetNameInput = planetRow.querySelector<HTMLInputElement>('input[data-col="name"]')!;
    planetNameInput.value = "Renamed World";
    planetNameInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system?.bodies.find(b => b.id === editedPlanetId)?.name).toBe("Renamed World");
    expect(planetRow.querySelector('[data-col="lock"]')).not.toBeNull();
    expect(planetRow.querySelector('[data-col="detail"]')).not.toBeNull();
    expect(planetRow.querySelector('[data-col="burgs"]')).not.toBeNull();
    expect(planetRow.querySelector('[data-col="development"]')).not.toBeNull();
    expect(planetRow.querySelector('[data-col="remove"]')).not.toBeNull();
    expect(document.getElementById("sysPlanetsAdd")).not.toBeNull();

    // 4. Moons editor (planet filter below Search)
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="moons"]')!.click();
    const moonsDialog = document.getElementById("systemMoonsEditor")!;
    expect(moonsDialog).not.toBeNull();
    expect(moonsDialog.classList.contains("editorDialog")).toBe(true);
    const moonsFilterLabels = [...moonsDialog.querySelectorAll("#sysMoonsFilters > label")];
    expect(moonsFilterLabels[0]?.textContent).toContain("Search");
    expect(moonsFilterLabels[1]?.textContent).toContain("Planet");
    expect(document.getElementById("sysMoonsAdd")).not.toBeNull();
    if (moonsDialog.querySelector(".table > .states")) {
      expect(moonsDialog.querySelector('.table > .states [data-col="lock"]')).not.toBeNull();
    }

    // 5. Routes editor (FMG table-based dialog)
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="routes"]')!.click();
    const routesDialog = document.getElementById("systemRoutesEditor")!;
    expect(routesDialog).not.toBeNull();
    expect(routesDialog.classList.contains("editorDialog")).toBe(true);
    const beforeRoutes = controller.getState().system!.routes.length;
    document.getElementById("sysRoutesAdd")!.click();
    expect(controller.getState().system?.routesOverride?.length).toBe(beforeRoutes + 1);

    // 6. Portals editor (FMG table-based dialog)
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="portals"]')!.click();
    const portalsDialog = document.getElementById("systemPortalsEditor")!;
    expect(portalsDialog).not.toBeNull();
    expect(portalsDialog.classList.contains("editorDialog")).toBe(true);
    document.getElementById("sysPortalsAdd")!.click();
    expect(controller.getState().system?.portals.length).toBe(1);

    // Unlocked edits are NOT persisted (FMG lock/pin model)
    const unlockedEnv = controller.getPersistenceEnvelope()!;
    expect(unlockedEnv.system?.societyOverride).toBeUndefined();
    expect(unlockedEnv.system?.bodyOverrides).toBeUndefined();
    expect(unlockedEnv.system?.routesOverride).toBeUndefined();
    expect(unlockedEnv.system?.portals).toBeUndefined();

    // Lock edited rows across each table so they persist
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="cultures"]')!.click();
    document
      .querySelector<HTMLElement>(
        `#systemCulturesEditor .table > .states[data-id="${editedCultId}"] [data-col="lock"]`
      )!
      .click();
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="planets"]')!.click();
    document
      .querySelector<HTMLElement>(
        `#systemPlanetsEditor .table > .states[data-id="${editedPlanetId}"] [data-col="lock"]`
      )!
      .click();
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="routes"]')!.click();
    const addedRouteId = controller.getState().system!.routes.at(-1)!.id;
    document
      .querySelector<HTMLElement>(`#systemRoutesEditor .table > .states[data-id="${addedRouteId}"] [data-col="lock"]`)!
      .click();
    editorsSys.querySelector<HTMLButtonElement>('[data-system-editor="portals"]')!.click();
    document.querySelector<HTMLElement>('#systemPortalsEditor .table > .states [data-col="lock"]')!.click();

    // Envelope persistence round-trip preserves locked edits
    const env = controller.getPersistenceEnvelope()!;
    expect(env.system?.societyOverride?.cultures.find(c => c.id === editedCultId)?.name).toBe("Edited Martians");
    expect(env.system?.bodyOverrides?.[editedPlanetId]?.name).toBe("Renamed World");
    expect(env.system?.routesOverride?.some(r => r.id === addedRouteId)).toBe(true);
    expect(env.system?.portals?.length).toBe(1);

    await controller.clearOrogenWorld();
    await controller.restoreFromPersistence(env);
    expect(controller.getState().system?.society?.cultures.find(c => c.id === editedCultId)?.name).toBe(
      "Edited Martians"
    );
    expect(controller.getState().system?.bodies.find(b => b.id === editedPlanetId)?.name).toBe("Renamed World");
    expect(controller.getState().system?.portals.length).toBe(1);
    expect(controller.getState().system?.routes.some(r => r.id === addedRouteId)).toBe(true);

    mounted.dispose();
  });

  it("delivers shared terrain-only previews to the 2D chart and invalidates when body archetype changes", async () => {
    const controller = new AstralShellController({
      generateSectorMap: vi.fn(async () => {
        globalThis.grid = { points: [[100, 100]], cells: { i: [0] } } as never;
        globalThis.pack = {
          cells: { province: [1], religion: [1] },
          cultures: [{ i: 0 }, { i: 1, name: "Terran", base: "TRKTE", color: "#38bdf8" }],
          states: [{ i: 0 }, { i: 1, name: "Sol", form: "Republic", fullName: "Sol Republic", color: "#38bdf8" }],
          provinces: [{ i: 0 }, { i: 1, name: "Core", fullName: "Core Sector" }],
          religions: [{ i: 0 }, { i: 1, name: "Starlight", form: "Organized" }],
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
              port: 1
            }
          ]
        } as never;
      }),
      generatePlanet: vi.fn(async spec => makeFakeWorld(spec.seed)),
      generateSkin: vi.fn(async (spec: { seed: string }) => makeFakeWorld(spec.seed) as unknown as SkinWorldData),
      runFullPipeline: vi.fn(async () => {}),
      runCivPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    const setThumbnails = vi.fn();
    controller.attachViewportBridge({
      clearWorld: vi.fn(),
      setWorld: vi.fn(),
      refreshFmgLayers: vi.fn(async () => {}),
      setMode: vi.fn(async () => {}),
      getGlobeStage: () => ({
        setClouds: vi.fn(),
        setAutoRotate: vi.fn(),
        setOverlayOptions: vi.fn(),
        setSystem: vi.fn(),
        flyToSystem: vi.fn(),
        focusSystemBody: vi.fn(),
        landOnBody: vi.fn(),
        clearSystem: vi.fn(),
        setSystemMotion: vi.fn()
      }),
      getChartStage: () => ({
        setModel: vi.fn(),
        setThumbnails,
        setSelection: vi.fn(),
        setSelectedPortal: vi.fn(),
        setPlacing: vi.fn(),
        setToggles: vi.fn(),
        fit: vi.fn()
      })
    } as never);

    await controller.generateSector("Chart-Preview-1");
    await controller.enterSystemFromSector(1, { mode: "chart2d" });

    const model = controller.getState().system!;
    const target = model.bodies.find(b => b.kind === "planet" && b.archetype !== "gas_giant")!;
    const surface = surfaceForBody(model, target, "preview")!;
    const key = surface.kind === "skin" ? surface.spec.archetype : surface.spec.seed;
    expect(key).toBeTruthy();

    // Stub a 2D canvas context so orthographic projection + PNG encoding succeed in jsdom.
    const fakeImg = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    const getCtxSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          createImageData: fakeImg,
          getImageData: (_x: number, _y: number, w: number, h: number) => fakeImg(w, h),
          putImageData: () => {}
        }) as unknown as CanvasRenderingContext2D
    );
    const toUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockReturnValue("data:image/png;base64,PREVIEW");

    try {
      const { surfacePreviewKey } = await import("@/bridge/system/system-model");
      const equirect = document.createElement("canvas");
      equirect.width = 64;
      equirect.height = 32;
      controller.setBodyPreview(model.systemSeed, target.id, equirect, 0, surfacePreviewKey(surface));

      const latestThumbs = setThumbnails.mock.calls.at(-1)?.[0] as Map<string, string>;
      expect(latestThumbs.get(target.id)).toBe("data:image/png;base64,PREVIEW");

      // Changing the body's archetype invalidates the stale preview on the chart.
      const nextArchetype = target.archetype === "terran" ? "lunar" : "terran";
      controller.setSystemBodyParams(target.id, { archetype: nextArchetype });
      const afterEditThumbs = setThumbnails.mock.calls.at(-1)?.[0] as Map<string, string>;
      expect(afterEditThumbs.has(target.id)).toBe(false);
    } finally {
      getCtxSpy.mockRestore();
      toUrlSpy.mockRestore();
    }

    mounted.dispose();
  });
});
