// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { createDefaultOrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import { resolveOrganizationArchetype } from "@/data/settings";
import { mountAstralShell } from "@/shell/shell-mount";
import { AstralShellController } from "@/shell/shell-state";
import type { Faction } from "@/types/factions";
import type { OriginGoodRecord } from "@/types/planetary";
import { Dialog } from "@/ui/dialog/dialog";
import { createEditorsTab } from "./editors-tab";
import { openSystemDevelopmentsEditor } from "./system-developments-editor";
import {
  mountSystemEditorPanel,
  openCultureClaimsEditor,
  openSystemBeltsEditor,
  openSystemCharacterDetails,
  openSystemCharactersEditor,
  openSystemFactionsEditor,
  openSystemGoodsEditor,
  openSystemMoonsEditor,
  openSystemPlanetsEditor,
  openSystemPolitiesEditor,
  openSystemRegionsEditor,
  openSystemStructuresEditor
} from "./system-editors";
import { openSystemOrganizationDetails } from "./system-organizations-editor";
import { openSystemNodeView } from "./world-regions";

function makeFakeWorld(seed = "EditorsTest"): OrogenWorldData {
  const spec = createDefaultOrogenSpec(seed, { quality: "preview" });
  return {
    kind: "orogen",
    cacheKey: `cache-${seed}`,
    spec,
    numericSeed: 12345,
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

async function createSystemController(seed = "EditorsSys"): Promise<AstralShellController> {
  const world = makeFakeWorld(seed);
  const controller = new AstralShellController({
    generatePlanet: vi.fn(async () => world),
    runFullPipeline: vi.fn(async () => {})
  });
  await controller.generateWorld(seed);
  await controller.zoomToSystem();
  return controller;
}

describe("system-editors (Belts & Structures)", () => {
  afterEach(() => {
    Dialog.closeAll();
    document.body.innerHTML = "";
  });

  it("renders Belts and Structures chips in the system Editors tab", () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => makeFakeWorld()),
      runFullPipeline: vi.fn(async () => {})
    });
    const tab = createEditorsTab(controller);
    expect(tab.element.querySelector('[data-system-editor="belts"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="structures"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="developments"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="goods"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="regions"]')).toBeTruthy();
  });

  it("lists every region and filters it by world", async () => {
    const controller = await createSystemController("RegionsEditorSys");
    const model = controller.getState().system!;
    const worlds = Object.entries(model.society!.bodies).filter(([, body]) => body.regionMap?.regions.length);
    expect(worlds.length).toBeGreaterThan(0);
    const total = worlds.reduce((sum, [, body]) => sum + (body.regionMap?.regions.length ?? 0), 0);

    openSystemRegionsEditor(controller);
    expect(document.querySelectorAll("#sysRegionsBody .states")).toHaveLength(Math.min(total, 100));

    const [firstBodyId, firstBody] = worlds[0]!;
    const worldFilter = document.getElementById("sysRegionsWorld") as HTMLSelectElement;
    worldFilter.value = firstBodyId;
    worldFilter.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelectorAll("#sysRegionsBody .states")).toHaveLength(
      Math.min(firstBody.regionMap!.regions.length, 100)
    );

    const firstRow = document.querySelector<HTMLElement>("#sysRegionsBody .states")!;
    expect(firstRow.querySelector('[data-col="region"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="location"]')?.textContent).toBeTruthy();
    expect(firstRow.querySelector('[data-col="terrain"]')?.textContent).toBeTruthy();
    expect(firstRow.querySelector('[data-col="culture"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="state"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="burg"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="population"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="area"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="role"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="prosperity"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="corruption"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="offworld"]')).toBeTruthy();
    expect(firstRow.querySelector('[data-col="map"].icon-globe')).toBeTruthy();
  });

  it("lists wildland big-ticket offworld goods and opens gateway status breakdown", async () => {
    const controller = await createSystemController("WildlandGoodsEditorSys");
    await controller.rerollSystem({ cultureRegime: "nearFuture" });
    const society = controller.getState().system!.society!;
    const offworld = society.offworld!;
    expect(Object.keys(offworld.gateways).length).toBeGreaterThan(0);

    openSystemGoodsEditor(controller);
    const rows = document.querySelectorAll("#sysGoodsBody .states");
    expect(rows.length).toBeGreaterThan(0);
    expect(document.querySelector("#sysGoodsBody .states [data-col='status']")).toBeTruthy();
    expect(document.querySelector("#sysGoodsBody .states [data-col='routes']")).toBeTruthy();

    document.querySelector<HTMLElement>("#sysGoodsBody .states[data-good='electronics']")!.click();
    expect(document.querySelector("#systemGoodEditor")).toBeTruthy();
    expect(document.querySelector("#sysGoodRegionBody")).toBeTruthy();
  });

  it("lists the system goods snapshot and opens one good's region split", async () => {
    const controller = await createSystemController("GoodsEditorSys");
    const model = controller.getState().system!;
    const grain: OriginGoodRecord = {
      key: "grain",
      name: "Grain",
      unit: "ton",
      kind: "raw",
      tags: ["food"],
      value: 2,
      icon: "goods-grain",
      color: "#aa8844",
      flow: "LOCAL",
      produced: 10,
      bought: 0,
      sold: 0,
      deposits: 2
    };
    const tools: OriginGoodRecord = {
      key: "tools",
      name: "Tools",
      unit: "crate",
      kind: "manufactured",
      tags: ["tool"],
      value: 5,
      icon: "goods-tools",
      color: "#445566",
      flow: "MFG",
      produced: 4,
      bought: 0,
      sold: 0
    };
    const salt: OriginGoodRecord = {
      key: "salt",
      name: "Salt",
      unit: "bag",
      kind: "raw",
      tags: ["mineral"],
      value: 1,
      icon: "goods-salt",
      color: "#ccddee",
      flow: "BUY",
      produced: 0,
      bought: 7,
      sold: 0
    };
    model.originEconomy = { burgId: 1, burgName: "Altair", goods: [grain, tools, salt] };
    model.originContext = undefined;
    model.society!.regime = "sectorColony";
    const body = Object.values(model.society!.bodies).find(entry => entry.regionMap?.regions.length)!;
    const regions = body.regionMap!.regions;
    regions[0]!.production = { grain: 10 };
    regions[0]!.deposits = { grain: 2 };
    regions[1]!.production = { tools: 4 };
    regions[2]!.imports = { salt: 7 };

    openSystemGoodsEditor(controller);
    expect(document.querySelectorAll("#sysGoodsBody .states")).toHaveLength(3);
    expect(document.querySelector("#sysGoodsBody .states[data-good='tools'] [data-col='type']")?.textContent).toBe(
      "MFG"
    );

    const flow = document.getElementById("sysGoodsFlow") as HTMLSelectElement;
    flow.value = "MFG";
    flow.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelectorAll("#sysGoodsBody .states")).toHaveLength(1);

    document.querySelector<HTMLElement>("#sysGoodsBody .states[data-good='tools']")!.click();
    expect(document.querySelector("#systemGoodEditor")).toBeTruthy();
    expect(document.querySelectorAll("#sysGoodRegionBody .states")).toHaveLength(1);
    expect(document.querySelector("#sysGoodRegionBody .states [data-col='produced']")?.textContent).toBe("4");
    expect(document.querySelector("#sysGoodRegionBody .states [data-col='deposits']")?.textContent).toBe("—");
  });

  it("adds, updates, focuses, and removes belts via controller and Belts Editor", async () => {
    const controller = await createSystemController("BeltsEditorSys");
    const initialCount = controller.getState().system!.belts.length;

    openSystemBeltsEditor(controller);
    document.getElementById("sysBeltsAdd")!.click();

    const afterAdd = controller.getState().system!;
    expect(afterAdd.belts).toHaveLength(initialCount + 1);
    const added = afterAdd.belts[afterAdd.belts.length - 1]!;

    const row = document.querySelector<HTMLElement>(`#sysBeltsBody .states[data-id="${added.id}"]`)!;
    expect(row).toBeTruthy();

    const nameInput = row.querySelector<HTMLInputElement>('[data-col="name"]')!;
    nameInput.value = "Kuiper Forge";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.belts.find(b => b.id === added.id)?.name).toBe("Kuiper Forge");

    const compSelect = row.querySelector<HTMLSelectElement>('[data-col="composition"]')!;
    compSelect.value = "metallic";
    compSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.belts.find(b => b.id === added.id)?.composition).toBe("metallic");

    const refreshedRow = document.querySelector<HTMLElement>(`#sysBeltsBody .states[data-id="${added.id}"]`)!;
    refreshedRow.querySelector<HTMLElement>('[data-col="locate"]')!.click();
    expect(controller.getState().selectedBodyId).toBe(added.id);

    document.querySelector<HTMLElement>(`#sysBeltsBody .states[data-id="${added.id}"] [data-col="remove"]`)!.click();
    expect(controller.getState().system!.belts).toHaveLength(initialCount);
    expect(controller.getState().selectedBodyId).toBeNull();
  });

  it("adds, edits and removes region, belt and structure developments", async () => {
    const controller = await createSystemController("DevelopmentsEditorSys");
    controller.addSystemBelt({ name: "Dev Belt", innerAU: 2.1, outerAU: 2.5, composition: "metallic" });
    controller.addSystemStructure({
      kind: "station",
      name: "Dev Station",
      anchor: { type: "star", orbitAU: 1.4 }
    });
    const model = controller.getState().system!;
    const belt = model.belts.find(entry => entry.name === "Dev Belt")!;
    const structure = model.structures[0]!;
    openSystemDevelopmentsEditor(controller);

    const type = document.getElementById("sysDevAnchorType") as HTMLSelectElement;
    const host = document.getElementById("sysDevHost") as HTMLSelectElement;
    const template = document.getElementById("sysDevTemplate") as HTMLSelectElement;
    const add = document.getElementById("sysDevAdd")!;

    type.value = "region";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    expect(host.options.length).toBeGreaterThan(0);
    template.value = "shrine";
    add.click();

    type.value = "belt";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    host.value = belt.id;
    template.value = "mine";
    add.click();

    type.value = "structure";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    host.value = structure.id;
    template.value = "shipyard";
    add.click();

    const developments = controller.getState().system!.developments;
    expect(developments).toHaveLength(3);
    expect(developments.map(development => development.anchor.type).sort()).toEqual(["belt", "region", "structure"]);

    type.value = "all";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    const regionDev = developments.find(development => development.anchor.type === "region")!;
    const row = document.querySelector<HTMLElement>(`#sysDevBody .states[data-id="${regionDev.id}"]`)!;
    row.querySelector<HTMLElement>('[data-col="settlement"]')!.click();
    expect(document.getElementById("developmentSettlementLink")).toBeTruthy();
    Dialog.close("developmentSettlementLink");

    const name = row.querySelector<HTMLInputElement>('[data-col="name"]')!;
    name.value = "Relay Shrine";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.developments.find(entry => entry.id === regionDev.id)?.name).toBe(
      "Relay Shrine"
    );

    const status = row.querySelector<HTMLSelectElement>('[data-col="status"]')!;
    status.value = "construction";
    status.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.developments.find(entry => entry.id === regionDev.id)?.status).toBe(
      "construction"
    );

    const tier = row.querySelector<HTMLSelectElement>('[data-col="tier"]')!;
    tier.value = "major";
    tier.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.developments.find(entry => entry.id === regionDev.id)?.tier).toBe("major");

    const owner = row.querySelector<HTMLInputElement>('[data-col="owner"]')!;
    owner.value = "pol-1";
    owner.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.developments.find(entry => entry.id === regionDev.id)?.ownerPolityId).toBe(
      "pol-1"
    );

    const notes = row.querySelector<HTMLInputElement>('[data-col="notes"]')!;
    notes.value = "Keeps the relay lit";
    notes.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.developments.find(entry => entry.id === regionDev.id)?.notes).toBe(
      "Keeps the relay lit"
    );

    const beltDev = controller.getState().system!.developments.find(development => development.anchor.type === "belt")!;
    document.querySelector<HTMLElement>(`#sysDevBody .states[data-id="${beltDev.id}"] [data-col="remove"]`)!.click();
    expect(controller.getState().system!.developments).toHaveLength(2);
  });

  it("shows per-development and system economy effects in the Developments Editor", async () => {
    const controller = await createSystemController("DevelopmentsEffectsSys");
    controller.addSystemDevelopment({
      defId: "spaceport",
      anchor: { type: "star", orbitAU: 1.5 },
      status: "active",
      tier: "major",
      lock: true
    });
    const development = controller.getState().system!.developments[0]!;
    openSystemDevelopmentsEditor(controller);

    const row = document.querySelector<HTMLElement>(`#sysDevBody .states[data-id="${development.id}"]`)!;
    const effectsCell = row.querySelector<HTMLElement>('[data-col="effects"]')!;
    expect(effectsCell.textContent).toContain("Production +4%");
    expect(effectsCell.textContent).toContain("Station upkeep +0.4");
    expect(effectsCell.dataset.tip).toContain("Spaceport");
    const summary = document.getElementById("sysDevEffects")!;
    expect(summary.textContent).toContain("Effects: Production +4%");
    expect(summary.dataset.tip).toContain("Spaceport");

    const status = row.querySelector<HTMLSelectElement>('[data-col="status"]')!;
    status.value = "planned";
    status.dispatchEvent(new Event("change", { bubbles: true }));
    const plannedRow = document.querySelector<HTMLElement>(`#sysDevBody .states[data-id="${development.id}"]`)!;
    expect(plannedRow.querySelector('[data-col="effects"]')?.textContent).toBe("—");
    expect(plannedRow.querySelector<HTMLElement>('[data-col="effects"]')?.dataset.tip).toContain(
      "No economy effect while inactive"
    );
    expect(document.getElementById("sysDevEffects")?.textContent).toContain("Effects: none");
  });

  it("reskins development template, row and effect preview names while keeping custom names", async () => {
    const controller = await createSystemController("DevelopmentsReskinSys");
    const previousSetting = options.generation?.setting;
    if (options.generation) options.generation.setting = "astralTrek";
    try {
      const model = controller.getState().system!;
      const bodyId = Object.entries(model.society!.bodies).find(([, body]) => body.regionMap?.regions.length)?.[0];
      const regionId = model.society!.bodies[bodyId!]?.regionMap?.regions[0]?.id;
      const anchor = { type: "region" as const, bodyId: bodyId!, regionId: regionId! };
      controller.addSystemDevelopment({
        defId: "smithy",
        anchor,
        name: "Old Forge",
        status: "active",
        tier: "major",
        lock: true
      });
      controller.addSystemDevelopment({
        defId: "tannery",
        anchor,
        status: "active",
        lock: true
      });
      openSystemDevelopmentsEditor(controller);
      const picker = document.getElementById("sysDevTemplate") as HTMLSelectElement;
      expect([...picker.options].find(option => option.value === "smithy")?.textContent).toBe("Machine Shop");
      expect([...picker.options].find(option => option.value === "tannery")?.textContent).toBe("Synthetics Plant");

      const rows = [...document.querySelectorAll<HTMLElement>("#sysDevBody .states")];
      const smithyRow = rows.find(row => row.querySelector('[data-col="template"]')?.textContent === "Machine Shop")!;
      const tanneryRow = rows.find(
        row => row.querySelector('[data-col="template"]')?.textContent === "Synthetics Plant"
      )!;
      expect(smithyRow.querySelector<HTMLInputElement>('[data-col="name"]')?.value).toBe("Old Forge");
      expect(tanneryRow.querySelector<HTMLInputElement>('[data-col="name"]')?.value).toBe("Synthetics Plant");
      expect(tanneryRow.querySelector('[data-col="effects"]')?.textContent).toContain("Production +3%");

      const summary = document.getElementById("sysDevEffects")!;
      expect(summary.dataset.tip).toContain("Old Forge");
      expect(summary.dataset.tip).toContain("Synthetics Plant");
    } finally {
      if (previousSetting === undefined) {
        if (options.generation) delete (options.generation as { setting?: string }).setting;
      } else if (options.generation) {
        options.generation.setting = previousSetting;
      }
    }
  });

  it("wires the legacy adoption action in the Developments Editor and renders add bar as full-width flex row", async () => {
    const controller = await createSystemController("DevelopmentsLegacySys");
    const adopt = vi.spyOn(controller, "adoptLegacySystemDevelopments").mockImplementation(() => {});
    openSystemDevelopmentsEditor(controller, { burgId: 7 });
    const dialog = document.getElementById("systemDevelopmentsEditor")!;
    const win = dialog.closest<HTMLElement>(".dialog-window")!;
    expect(win.style.width).toBe("1000px");
    expect(win.querySelectorAll(".dialog-resize")).toHaveLength(0);
    const addBar = document.getElementById("sysDevAddBar")!;
    expect(addBar.classList.contains("editorTopBar")).toBe(true);
    document.getElementById("sysDevAdoptLegacy")!.click();
    expect(adopt).toHaveBeenCalledWith(7);
  });

  it("links and creates settlement structures from a development row", async () => {
    const controller = await createSystemController("DevelopmentsSettlementLink");
    controller.addSystemDevelopment({
      defId: "spaceport",
      anchor: { type: "star", orbitAU: 1.5 },
      status: "active",
      lock: true
    });
    const development = controller.getState().system!.developments[0]!;
    vi.spyOn(controller, "listSettlementStructures").mockReturnValue([
      { burgId: 7, name: "Haven", structures: [{ id: "settle-1", structureId: "waterfront" }] }
    ]);
    const link = vi.spyOn(controller, "linkSystemDevelopment").mockReturnValue(null);
    const create = vi.spyOn(controller, "createSettlementStructureForDevelopment").mockReturnValue(null);
    openSystemDevelopmentsEditor(controller);

    document
      .querySelector<HTMLElement>(`#sysDevBody .states[data-id="${development.id}"] [data-col="settlement"]`)!
      .click();
    expect(document.getElementById("developmentSettlementLink")).toBeTruthy();
    document.getElementById("devLinkConfirm")!.click();
    expect(link).toHaveBeenCalledWith(development.id, 7, "settle-1");

    document
      .querySelector<HTMLElement>(`#sysDevBody .states[data-id="${development.id}"] [data-col="settlement"]`)!
      .click();
    document.getElementById("devCreateStructure")!.click();
    expect(create).toHaveBeenCalledWith(development.id, 7);
  });

  it("opens developments from belt, structure and region rows", async () => {
    const controller = await createSystemController("DevelopmentsEntrySys");
    controller.addSystemBelt({ name: "Entry Belt", innerAU: 2.1, outerAU: 2.5, composition: "metallic" });
    controller.addSystemStructure({
      kind: "station",
      name: "Entry Station",
      anchor: { type: "star", orbitAU: 1.4 }
    });
    const model = controller.getState().system!;
    const belt = model.belts.find(entry => entry.name === "Entry Belt")!;
    const structure = model.structures[0]!;

    openSystemBeltsEditor(controller);
    const beltCell = document.querySelector<HTMLElement>(
      `#sysBeltsBody .states[data-id="${belt.id}"] [data-col="developments"]`
    )!;
    expect(beltCell).toBeTruthy();
    beltCell.click();
    expect(document.getElementById("systemDevelopmentsEditor")).toBeTruthy();
    Dialog.close("systemBeltsEditor");

    openSystemStructuresEditor(controller);
    const structureCell = document.querySelector<HTMLElement>(
      `#sysStructsBody .states[data-id="${structure.id}"] [data-col="developments"]`
    )!;
    expect(structureCell).toBeTruthy();
    structureCell.click();
    expect(document.getElementById("systemDevelopmentsEditor")).toBeTruthy();
    Dialog.close("systemStructuresEditor");

    openSystemRegionsEditor(controller);
    const regionCell = document.querySelector<HTMLElement>("#sysRegionsBody .states [data-col='developments']")!;
    expect(regionCell).toBeTruthy();
    regionCell.click();
    expect(document.getElementById("systemDevelopmentsEditor")).toBeTruthy();
  });

  it("marks developments whose host disappears as orphaned", async () => {
    const controller = await createSystemController("DevelopmentsOrphanSys");
    controller.addSystemBelt({ name: "Orphan Belt", innerAU: 2.1, outerAU: 2.5, composition: "metallic" });
    const belt = controller.getState().system!.belts.find(entry => entry.name === "Orphan Belt")!;
    controller.addSystemDevelopment({
      defId: "mine",
      anchor: { type: "belt", beltId: belt.id },
      status: "active",
      lock: true
    });
    const development = controller.getState().system!.developments[0]!;
    openSystemDevelopmentsEditor(controller, { anchorType: "belt", hostId: belt.id });
    expect(
      document.querySelector(`#sysDevBody .states[data-id="${development.id}"] [data-col="location"]`)?.textContent
    ).not.toContain("⚠");

    controller.removeSystemBelt(belt.id);
    expect(
      document.querySelector(`#sysDevBody .states[data-id="${development.id}"] [data-col="location"]`)?.textContent
    ).toContain("⚠");
  });

  it("opens a giant sheet from system nodes", async () => {
    document.body.innerHTML = '<div id="dialogs"></div>';
    const controller = await createSystemController("NodeSheetsSys");
    const model = controller.getState().system!;
    const target = model.bodies.find(body => body.kind === "planet" && body.id !== model.homeworldId)!;
    const giantBody = { ...target, archetype: "gas_giant" as const, colonizable: false };
    const giantModel = { ...model, bodies: model.bodies.map(body => (body.id === target.id ? giantBody : body)) };
    const giantController = {
      getState: () => ({ ...controller.getState(), system: giantModel })
    } as unknown as AstralShellController;

    expect(openSystemNodeView(giantController, target.id)).toBe(true);
    const giant = document.getElementById("systemGiantPlanetDialog")!;
    expect(giant).toBeTruthy();
    expect(giant.querySelector("[data-giant-info]")?.textContent).toContain(target.name);
    expect(giant.querySelector("[data-giant-map] svg")).toBeTruthy();
    expect(giant.querySelector("[data-regions-authoring]")).toBeNull();
    expect(giant.querySelector("[data-regions-table]")).toBeNull();
    Dialog.closeAll();
  });

  it("edits belt polity and culture from the Belts Editor", async () => {
    const controller = await createSystemController("BeltOwnerSys");
    controller.addSystemBelt({ name: "Owner Belt", innerAU: 2.2, outerAU: 3.4, composition: "metallic" });
    const belt = controller.getState().system!.belts.find(entry => entry.name === "Owner Belt")!;
    openSystemBeltsEditor(controller);

    const row = document.querySelector<HTMLElement>(`#sysBeltsBody .states[data-id="${belt.id}"]`)!;
    const polityInput = row.querySelector<HTMLInputElement>('[data-col="polity"]')!;
    polityInput.value = "Belt Union";
    polityInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.society!.belts[belt.id]!.polities[0]!.name).toBe("Belt Union");

    const culture =
      controller.getState().system!.society!.cultures[1] ?? controller.getState().system!.society!.cultures[0]!;
    const cultureSelect = row.querySelector<HTMLSelectElement>('[data-col="culture"]')!;
    cultureSelect.value = culture.id;
    cultureSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.society!.belts[belt.id]!.polities[0]!.cultureId).toBe(culture.id);
  });

  it("edits structure polity and culture from the Structures Editor", async () => {
    const controller = await createSystemController("StructOwnerSys");
    openSystemStructuresEditor(controller);
    document.getElementById("sysStructsAdd")!.click();
    const structure = controller.getState().system!.structures[0]!;

    const row = document.querySelector<HTMLElement>(`#sysStructsBody .states[data-id="${structure.id}"]`)!;
    const polityInput = row.querySelector<HTMLInputElement>('[data-col="polity"]')!;
    polityInput.value = "Orbital Authority";
    polityInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.society!.structures![structure.id]!.polities[0]!.name).toBe(
      "Orbital Authority"
    );

    const culture =
      controller.getState().system!.society!.cultures[1] ?? controller.getState().system!.society!.cultures[0]!;
    const cultureSelect = row.querySelector<HTMLSelectElement>('[data-col="culture"]')!;
    cultureSelect.value = culture.id;
    cultureSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.society!.structures![structure.id]!.polities[0]!.cultureId).toBe(culture.id);
  });

  it("drops the removed stat columns from the Planets and Moons editors", async () => {
    const controller = await createSystemController("CelestialColumnsSys");
    openSystemPlanetsEditor(controller);
    const planetHeaders = [...document.querySelectorAll<HTMLElement>("#systemPlanetsEditorHeader [data-col]")].map(
      el => el.dataset.col
    );
    expect(planetHeaders).toContain("development");
    expect(planetHeaders).not.toContain("stability");
    expect(planetHeaders).not.toContain("prosperity");
    expect(planetHeaders).not.toContain("product");
    expect(planetHeaders).not.toContain("wealth");
    expect(planetHeaders).not.toContain("corruption");
    expect(planetHeaders).not.toContain("tax");
    Dialog.closeAll();

    openSystemMoonsEditor(controller);
    const moonHeaders = [...document.querySelectorAll<HTMLElement>("#systemMoonsEditorHeader [data-col]")].map(
      el => el.dataset.col
    );
    expect(moonHeaders).not.toContain("stability");
    expect(moonHeaders).not.toContain("prosperity");
    expect(moonHeaders).not.toContain("product");
    expect(moonHeaders).not.toContain("wealth");
    expect(moonHeaders).not.toContain("corruption");
    expect(moonHeaders).not.toContain("tax");
  });

  it("uses head-count inputs and read-only % pop in bottom-up systems", async () => {
    const controller = await createSystemController("BottomUpEditorsSys");
    controller.getState().system!.coreWorlds = "one";

    openSystemPlanetsEditor(controller);
    const planetRow = document.querySelector<HTMLElement>("#sysPlanetsBody .states")!;
    expect(planetRow.querySelector('input[data-col="populationShare"]')).toBeNull();
    expect(planetRow.querySelector('[data-col="populationShare"]')?.textContent).toContain("%");
    Dialog.closeAll();

    controller.addSystemBelt({ name: "Bottom-up Belt", innerAU: 2.2, outerAU: 3.4, composition: "metallic" });
    openSystemBeltsEditor(controller);
    const beltRow = document.querySelector<HTMLElement>("#sysBeltsBody .states")!;
    expect(beltRow.querySelector('input[data-col="population"]')).toBeTruthy();
    expect(beltRow.querySelector('input[data-col="populationShare"]')).toBeNull();
    Dialog.closeAll();

    openSystemStructuresEditor(controller);
    document.getElementById("sysStructsAdd")!.click();
    const structureRow = document.querySelector<HTMLElement>("#sysStructsBody .states")!;
    expect(structureRow.querySelector('input[data-col="population"]')).toBeTruthy();
    expect(structureRow.querySelector('input[data-col="populationShare"]')).toBeNull();
  });

  it("adds, updates, and removes structures via Structures Editor", async () => {
    const controller = await createSystemController("StructsEditorSys");

    openSystemStructuresEditor(controller);
    const kindSelect = document.getElementById("sysStructsAddKind") as HTMLSelectElement;
    kindSelect.value = "orbital";
    document.getElementById("sysStructsAdd")!.click();

    const afterAdd = controller.getState().system!;
    expect(afterAdd.structures).toHaveLength(1);
    const orbital = afterAdd.structures[0]!;
    expect(orbital.kind).toBe("orbital");

    const row = document.querySelector<HTMLElement>(`#sysStructsBody .states[data-id="${orbital.id}"]`)!;
    expect(row).toBeTruthy();

    const nameInput = row.querySelector<HTMLInputElement>('[data-col="name"]')!;
    nameInput.value = "Chiark Orbital";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(controller.getState().system!.structures[0]!.name).toBe("Chiark Orbital");

    const statusSelect = row.querySelector<HTMLSelectElement>('[data-col="status"]')!;
    statusSelect.value = "derelict";
    statusSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(controller.getState().system!.structures[0]!.status).toBe("derelict");

    const refreshedRow = document.querySelector<HTMLElement>(`#sysStructsBody .states[data-id="${orbital.id}"]`)!;
    refreshedRow.querySelector<HTMLElement>('[data-col="locate"]')!.click();
    expect(controller.getState().selectedBodyId).toBe(orbital.id);

    document
      .querySelector<HTMLElement>(`#sysStructsBody .states[data-id="${orbital.id}"] [data-col="remove"]`)!
      .click();
    expect(controller.getState().system!.structures).toHaveLength(0);
    expect(controller.getState().selectedBodyId).toBeNull();
  });

  it("renders inspector cards for selected belts and structures with editor actions", async () => {
    const world = makeFakeWorld("InspectorNonPlanet");
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => world),
      runFullPipeline: vi.fn(async () => {})
    });
    const mounted = mountAstralShell(controller, { attachWebGL: false });
    await controller.generateWorld("InspectorNonPlanet");
    await controller.zoomToSystem();

    controller.addSystemBelt({ name: "Rim Belt", innerAU: 3.1, outerAU: 4.0, composition: "icy", density: "sparse" });
    const belt = controller.getState().system!.belts.find(b => b.name === "Rim Belt")!;
    controller.focusNode(belt.id);
    const inspector = mounted.root.querySelector<HTMLElement>("#astral-inspector")!;
    expect(inspector.hidden).toBe(false);
    expect(inspector.textContent).toContain("Rim Belt");
    expect(inspector.textContent).toContain("icy · sparse density");
    expect(inspector.querySelector("[data-open-belts-editor]")).toBeTruthy();

    controller.addSystemStructure({
      kind: "dyson",
      name: "Sol Cage",
      anchor: { type: "star", orbitAU: 0.4 }
    });
    const dyson = controller.getState().system!.structures[0]!;
    controller.focusNode(dyson.id);
    expect(inspector.textContent).toContain("Sol Cage");
    expect(inspector.textContent).toContain("Dyson swarm · 25%");
    expect(inspector.querySelector("[data-open-structures-editor]")).toBeTruthy();

    mounted.dispose();
  });

  it("renders full-width filters in Structures Editor and embeds Belts/Structures panels with editorDialog class", async () => {
    const controller = await createSystemController("EmbedPanelsSys");

    openSystemStructuresEditor(controller);
    const filters = document.getElementById("sysStructsFilters")!;
    expect(filters.classList.contains("editorFilters")).toBe(true);
    expect(filters.getAttribute("style")).toBeNull();
    Dialog.close("systemStructuresEditor");

    const beltsHost = document.createElement("div");
    document.body.append(beltsHost);
    const beltsMount = mountSystemEditorPanel(controller, "belts", beltsHost);
    expect(beltsHost.classList.contains("editorDialog")).toBe(true);
    expect(beltsHost.querySelector("#sysBeltsBody")).toBeTruthy();
    beltsMount.destroy();

    const structsHost = document.createElement("div");
    document.body.append(structsHost);
    const structsMount = mountSystemEditorPanel(controller, "structures", structsHost);
    expect(structsHost.classList.contains("editorDialog")).toBe(true);
    expect(structsHost.querySelector("#sysStructsBody")).toBeTruthy();
    structsMount.destroy();
  });

  it("moves polity claims across worlds, belts, and structures via target dropdown in Polities and Culture Claims editors", async () => {
    const controller = await createSystemController("MoveClaimsSys");
    controller.addSystemBelt({ id: "belt-claim", name: "Claim Belt", innerAU: 2.5, outerAU: 3.2 });
    controller.addSystemStructure({
      id: "st-claim",
      kind: "station",
      name: "Claim Station",
      anchor: { type: "star", orbitAU: 1.5 }
    });

    const sys = controller.getState().system!;
    const cult = sys.society!.cultures[0]!;
    const firstPolity = sys.society!.bodies[sys.homeworldId]!.polities[0]!;

    // Move claim from homeworld to station in Polities Editor
    openSystemPolitiesEditor(controller);
    const targetSelect = document.querySelector<HTMLSelectElement>(
      `#sysPolitiesBody .states[data-id="${firstPolity.id}"] select[data-col="target"]`
    )!;
    expect(targetSelect).toBeTruthy();
    expect(targetSelect.querySelector('option[value="belt:belt-claim"]')).toBeTruthy();
    expect(targetSelect.querySelector('option[value="structure:st-claim"]')).toBeTruthy();

    targetSelect.value = "structure:st-claim";
    targetSelect.dispatchEvent(new Event("change", { bubbles: true }));

    const afterStruct = controller.getState().system!.society!;
    expect(afterStruct.bodies[sys.homeworldId]!.polities.some(p => p.id === firstPolity.id)).toBe(false);
    expect(afterStruct.structures["st-claim"]!.polities.some(p => p.id === firstPolity.id)).toBe(true);
    Dialog.close("systemPolitiesEditor");

    // Move claim from station to belt in Culture Claims Editor
    openCultureClaimsEditor(controller, cult.id);
    const claimTargetSelect = document.querySelector<HTMLSelectElement>(
      `#sysCultClaimsBody .states[data-id="${firstPolity.id}"] select[data-col="target"]`
    )!;
    expect(claimTargetSelect).toBeTruthy();
    expect(claimTargetSelect.value).toBe("structure:st-claim");

    claimTargetSelect.value = "belt:belt-claim";
    claimTargetSelect.dispatchEvent(new Event("change", { bubbles: true }));

    const afterBelt = controller.getState().system!.society!;
    expect(afterBelt.structures["st-claim"]!.polities.some(p => p.id === firstPolity.id)).toBe(false);
    expect(afterBelt.belts["belt-claim"]!.polities.some(p => p.id === firstPolity.id)).toBe(true);
  });

  it("exposes Factions and Characters editors across sector, system, and planet scales", () => {
    const controller = new AstralShellController({
      generatePlanet: vi.fn(async () => makeFakeWorld()),
      runFullPipeline: vi.fn(async () => {})
    });
    const tab = createEditorsTab(controller);
    expect(tab.element.querySelector('[data-sector-editor="sector-factions"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-sector-editor="sector-characters"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="factions"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-system-editor="characters"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-editor="factions"]')).toBeTruthy();
    expect(tab.element.querySelector('[data-editor="characters"]')).toBeTruthy();
  });

  it("opens and edits 10x System Organizations (regions + non-planetoids) and System Characters", async () => {
    if (!document.getElementById("dialogs")) document.body.insertAdjacentHTML("beforeend", '<div id="dialogs"></div>');
    const controller = await createSystemController("SysFactionsChars");
    const sys = controller.getState().system!;
    expect(sys.organizations?.organizations.length).toBeGreaterThan(0);
    expect(sys.characters?.length).toBeGreaterThan(0);

    openSystemFactionsEditor(controller);
    expect(document.querySelector("#systemFactionsEditor")).toBeTruthy();
    expect(document.querySelectorAll("[data-sys-org-rows] .states").length).toBeGreaterThan(0);
    expect(document.querySelector('#systemFactionsEditor [data-col="parent"]')?.textContent).toContain("Parent");

    document.querySelector<HTMLInputElement>("[data-sys-org-new-name]")!.value = "Belt Brewers";
    document.querySelector<HTMLButtonElement>("[data-sys-org-add]")!.click();
    await vi.waitFor(() => expect(document.querySelector("#factionOutpostsDialog")).toBeTruthy());
    expect(
      controller.getState().system!.organizations!.organizations.some(o => o.name === "Belt Brewers" && o.lock)
    ).toBe(true);
    Dialog.close("factionOutpostsDialog");
    Dialog.close("systemFactionsEditor");

    openSystemCharactersEditor(controller);
    expect(document.querySelector("#systemCharactersEditor")).toBeTruthy();
    expect(document.querySelectorAll("#sysCharactersRows .states").length).toBeGreaterThan(0);

    document.getElementById("sysCharactersAdd")!.click();
    expect(document.querySelector("#systemCharacterDetailsDialog")).toBeTruthy();
    expect(controller.getState().system!.characters!.some(c => c.name === "New Character" && c.manual)).toBe(true);
  });

  it("creates System organizations from the shared archetype catalog and starting package", async () => {
    if (!document.getElementById("dialogs")) document.body.insertAdjacentHTML("beforeend", '<div id="dialogs"></div>');
    const controller = await createSystemController("OrgArchetypeSys");
    openSystemFactionsEditor(controller);
    const before = new Set(controller.getState().system!.organizations!.organizations.map(org => org.id));
    const archetypeSelect = document.querySelector<HTMLSelectElement>("[data-sys-org-new-archetype]")!;
    const packageSelect = document.querySelector<HTMLSelectElement>("[data-sys-org-new-package]")!;

    archetypeSelect.value = "megacorp";
    archetypeSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(packageSelect.value).toBe("megacorp");
    expect(document.querySelector("[data-sys-org-catalog-note]")?.textContent).toContain("corporate combine");

    document.querySelector<HTMLInputElement>("[data-sys-org-new-name]")!.value = "";
    document.querySelector<HTMLButtonElement>("[data-sys-org-add]")!.click();
    await vi.waitFor(() => expect(document.querySelector("#factionOutpostsDialog")).toBeTruthy());

    const state = controller.getState().system!.organizations!;
    const created = state.organizations.find(org => !before.has(org.id))!;
    expect(created).toBeDefined();
    expect(created.archetypeId).toBe("megacorp");
    expect(created.templateId).toBe("megacorp");
    expect(created.scale).toBe(1000);
    expect(created.name).not.toBe("New Organization");
    expect(created.teams.some(team => team.teamId === "bureaucrats")).toBe(true);
    expect(created.buildingIds.length).toBeGreaterThan(0);
    const building = state.buildings.find(entry => entry.id === created.buildingIds[0])!;
    expect(building.templateId).toBe("guildhall");
    expect(building.rooms.length).toBeGreaterThan(0);
    expect(created.sectorFactionId).toBeDefined();
    const faction = (globalThis.pack?.factions ?? []).find(entry => entry.i === created.sectorFactionId);
    expect(faction?.type).toBe("megacorp");
    const expectedName = resolveOrganizationArchetype(
      "megacorp",
      controller.getState().system?.society?.settingId
    )!.name;
    expect(document.querySelector("#factionHeaderBadges")?.textContent).toContain(expectedName);
  });

  it("inline-edits the shared organization row fields at System level", async () => {
    if (!document.getElementById("dialogs")) document.body.insertAdjacentHTML("beforeend", '<div id="dialogs"></div>');
    const controller = await createSystemController("OrgInlineEdit");
    openSystemFactionsEditor(controller);

    const row = document.querySelector<HTMLElement>("[data-sys-org-rows] [data-org-id]")!;
    expect(row).toBeTruthy();
    const orgId = row.dataset.orgId!;
    const factionId = Number(row.dataset.id);
    const getFaction = () => (globalThis.pack?.factions ?? []).find(entry => entry.i === factionId)!;
    const rowFor = () => document.querySelector<HTMLElement>(`#systemOrgRow-${orgId}`)!;

    const nameInput = row.querySelector<HTMLInputElement>('[data-action="rename"]')!;
    nameInput.value = "Renamed System Org";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(getFaction().name).toBe("Renamed System Org");

    const category = rowFor().querySelector<HTMLSelectElement>('[data-action="category"]')!;
    category.value = "underworld";
    category.dispatchEvent(new Event("change", { bubbles: true }));
    expect(getFaction().category).toBe("underworld");

    const scale = rowFor().querySelector<HTMLSelectElement>('[data-action="scale"]')!;
    scale.value = "100";
    scale.dispatchEvent(new Event("change", { bubbles: true }));
    expect(getFaction().scale).toBe(100);
    expect(controller.getState().system!.organizations!.organizations.find(org => org.id === orgId)?.scale).toBe(100);

    const corruption = rowFor().querySelector<HTMLInputElement>('[data-action="corruption"]')!;
    corruption.value = "25";
    corruption.dispatchEvent(new Event("change", { bubbles: true }));
    expect(getFaction().corruption).toBe(25);
  });

  it("auto-populates Sector Orgs in System Orgs UI, validates manpower/building splits with computed Split %, and merges back on slice delete", async () => {
    if (!document.getElementById("dialogs")) document.body.insertAdjacentHTML("beforeend", '<div id="dialogs"></div>');
    const controller = await createSystemController("SectorSplitUI");
    const sectorFaction: Faction = {
      i: 12,
      name: "Vanguard Cartel",
      type: "trade_consortium",
      category: "commercial",
      allegiance: "chartered",
      alignment: "neutral",
      color: "#f59e0b",
      icon: "◆",
      culture: 1,
      foundedYear: 100,
      memberIds: [],
      values: [],
      expansionism: 1,
      expansionScope: "state",
      sovereignAmbition: false,
      scale: 10,
      hq: {
        cell: 5,
        burgId: 77,
        fortified: false,
        secrecy: 20,
        teams: [{ id: "st1", teamId: "soldiers", targetCapital: "gp", count: 1 }],
        buildings: [
          { id: "sb1", name: "Central Vault", rooms: [{ id: "sr1", roomId: "vault", targetCapital: "gp" }] },
          { id: "sb2", name: "Belt Relay", rooms: [{ id: "sr2", roomId: "office", targetCapital: "gp" }] }
        ],
        managers: [{ id: "sm1", managerId: "steward", active: true }]
      },
      outposts: [],
      influence: 40,
      stability: 70,
      corruption: 5,
      treasury: 1000,
      stateRelations: {},
      factionRelations: {},
      agenda: null,
      seasonsActive: 0
    };

    const sys = controller.getState().system!;
    controller.setSystemOrganizations({
      organizations: sys.organizations?.organizations ?? [],
      buildings: sys.organizations?.buildings ?? []
    });
    vi.spyOn(controller, "getSectorFactions").mockReturnValue([sectorFaction]);
    vi.spyOn(controller, "getState").mockImplementation(() => ({
      ...AstralShellController.prototype.getState.call(controller),
      activeSystemBurgId: 77
    }));
    vi.spyOn(controller, "syncSystemSectorOrgs").mockImplementation(() => {
      const cur = AstralShellController.prototype.getState.call(controller).system!;
      if (cur.organizations?.organizations.some(o => o.sectorFactionId === 12)) return;
      controller.setSystemOrganizations({
        organizations: [
          ...(cur.organizations?.organizations ?? []),
          {
            id: "sec-org-12",
            name: "Vanguard Cartel",
            scale: 10,
            anchor: { kind: "node", nodeId: cur.homeworldId },
            sectorFactionId: 12,
            sectorShare: 100,
            color: "#f59e0b",
            icon: "◆",
            allegiance: "chartered",
            teams: [{ id: "st1", teamId: "soldiers", targetCapital: "gp", count: 1 }],
            buildingIds: ["sec-bld-12-1", "sec-bld-12-2"],
            lock: false
          }
        ],
        buildings: [
          ...(cur.organizations?.buildings ?? []),
          {
            id: "sec-bld-12-1",
            name: "Central Vault",
            anchor: { kind: "node", nodeId: cur.homeworldId },
            rooms: [{ id: "sr1", roomId: "vault", targetCapital: "gp" }]
          },
          {
            id: "sec-bld-12-2",
            name: "Belt Relay",
            anchor: { kind: "node", nodeId: cur.homeworldId },
            rooms: [{ id: "sr2", roomId: "office", targetCapital: "gp" }]
          }
        ]
      });
    });

    openSystemFactionsEditor(controller);
    expect(document.querySelector('[data-org-id="sec-org-12"] [data-col="parent"]')?.textContent).toContain(
      "Vanguard Cartel"
    );
    expect(document.querySelector('[data-sys-org-split="12"]')).toBeTruthy();

    openSystemOrganizationDetails(controller, "sec-org-12");
    const tieSelect = document.querySelector<HTMLSelectElement>('[data-org-field="sectorFactionId"]');
    expect(tieSelect?.value).toBe("12");
    expect(document.querySelector("[data-sys-org-share-badge]")?.textContent).toContain("100%");
    expect(document.querySelector('input[data-org-field="sectorShare"]')).toBeNull();

    document.querySelector<HTMLButtonElement>('[data-detail-action="open-split"]')!.click();
    expect(document.querySelector("#systemFactionSplitDialog")).toBeTruthy();
    document.querySelector<HTMLButtonElement>('[data-split-action="add-row"]')!.click();

    const row2Staff = document.querySelector<HTMLInputElement>('[data-split-row="1"][data-split-team="st1"]')!;
    row2Staff.value = "20";
    row2Staff.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.querySelector<HTMLButtonElement>('[data-split-action="apply"]')!.disabled).toBe(true);

    const row2Bld = document.querySelector<HTMLInputElement>('[data-split-row="1"][data-split-bld="sec-bld-12-2"]')!;
    row2Bld.checked = true;
    row2Bld.dispatchEvent(new Event("change", { bubbles: true }));

    document.querySelector<HTMLButtonElement>('[data-split-action="balance-main"]')!.click();
    expect(document.querySelector<HTMLButtonElement>('[data-split-action="apply"]')!.disabled).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-split-action="apply"]')!.click();

    const afterSplit = controller
      .getState()
      .system!.organizations!.organizations.filter(o => !o.removed && o.sectorFactionId === 12);
    expect(afterSplit).toHaveLength(2);
    expect(afterSplit.map(o => o.sectorShare)).toEqual([55, 45]);

    const secondId = afterSplit[1]!.id;
    document.querySelector<HTMLButtonElement>(`#systemOrgRow-${secondId} [data-action="remove"]`)!.click();
    const afterDelete = controller
      .getState()
      .system!.organizations!.organizations.filter(o => !o.removed && o.sectorFactionId === 12);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0]!.sectorShare).toBe(100);
    expect(afterDelete[0]!.buildingIds).toHaveLength(2);
    Dialog.close("systemFactionsEditor");
  });

  it("renders tabbed System character sheet, rerolls traits, and promotes in-place", async () => {
    if (!document.getElementById("dialogs")) document.body.insertAdjacentHTML("beforeend", '<div id="dialogs"></div>');
    const controller = await createSystemController("SysCharTabs");
    openSystemCharactersEditor(controller);

    document.getElementById("sysCharactersAdd")!.click();
    const dlg = document.querySelector("#systemCharacterDetailsDialog")!;
    expect(dlg).toBeTruthy();

    const tabs = [...dlg.querySelectorAll<HTMLButtonElement>("[data-char-tab]")].map(b => b.dataset.charTab);
    expect(tabs).toEqual(["profile", "relations"]);

    dlg.querySelector<HTMLInputElement>("#sysCharName")!.value = "Commander Vance";
    dlg.querySelector<HTMLSelectElement>("#sysCharAlignment")!.value = "lawful";
    dlg.querySelector<HTMLButtonElement>("#sysRerollTraitsBtn")!.click();
    expect(dlg.querySelector("#sysCharTraitsBox")?.textContent?.trim().length).toBeGreaterThan(0);

    dlg.querySelector<HTMLButtonElement>("#sysPromoteCharBtn")!.click();
    expect(dlg.querySelector<HTMLInputElement>("#sysCharName")?.value).toBe("Commander Vance");
    expect(dlg.querySelector('[data-char-tab="hero"]')?.classList.contains("astral-tabs__tab--active")).toBe(true);

    dlg.querySelector<HTMLSelectElement>('[data-action="command"]')!.value = "d10";
    dlg.querySelector<HTMLButtonElement>("#sysSaveCharBtn")!.click();

    const saved = controller.getState().system!.characters!.find(c => c.name === "Commander Vance")!;
    expect(saved).toBeDefined();
    expect(saved.alignment).toBe("lawful");
    expect(saved.hero?.actions.command).toBe("d10");

    // Re-open and switch hero to FATE mode, edit FATE sheet, and save both non-destructively
    openSystemCharacterDetails(controller, saved.id);
    const reopen = document.querySelector("#systemCharacterDetailsDialog")!;
    reopen.querySelector<HTMLButtonElement>('[data-action="toggle-rule-menu"]')!.click();
    reopen.querySelector<HTMLButtonElement>('[data-rule-system="fate"]')!.click();
    reopen.querySelector<HTMLButtonElement>('[data-fate-action="add-aspect"]')!.click();
    const aspect = reopen.querySelector<HTMLInputElement>(".fateAspectInput")!;
    aspect.value = "Fleet Tactician of Helios";
    aspect.dispatchEvent(new Event("change", { bubbles: true }));
    reopen.querySelector<HTMLButtonElement>("#sysSaveCharBtn")!.click();

    const updated = controller.getState().system!.characters!.find(c => c.id === saved.id)!;
    expect(updated.hero?.actions.command).toBe("d10");
    expect(updated.fateHero?.aspects).toEqual(["Fleet Tactician of Helios"]);

    // Power tier selector renders and persists under a powers-enabled setting
    controller.getState().system!.society!.settingId = "cosmicSupers";
    openSystemCharacterDetails(controller, saved.id);
    const tieredDlg = document.querySelector("#systemCharacterDetailsDialog")!;
    const tierSel = tieredDlg.querySelector<HTMLSelectElement>("#sysCharPowerTier")!;
    expect(tierSel).not.toBeNull();
    tierSel.value = "4";
    tierSel.dispatchEvent(new Event("change", { bubbles: true }));
    expect(tieredDlg.querySelector("#sysCharPowerReadsAs")?.textContent).toContain("a fleet");
    tieredDlg.querySelector<HTMLButtonElement>("#sysSaveCharBtn")!.click();
    expect(controller.getState().system!.characters!.find(c => c.id === saved.id)?.powerTier).toBe(4);
    Dialog.close("systemCharactersEditor");
  });
});
