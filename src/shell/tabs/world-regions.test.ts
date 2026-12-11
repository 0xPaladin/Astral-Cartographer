// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { generateRegionMap } from "@/model/system/region-generator";
import type { AstralShellController } from "@/shell/shell-state";
import { Dialog } from "@/ui/dialog/dialog";
import { mountWorldRegionsPanel, openWorldRegions } from "./world-regions";

function controllerFor(bodyId: string, regime = "nearFuture", coreWorlds = "auto"): AstralShellController {
  const regionMap = generateRegionMap({
    bodyId,
    seed: "panel-seed",
    hi: 1,
    archetype: "terran",
    landAreaKm2: 148_940_000,
    detail: "standard",
    hydrographics: 60,
    population: 120_000,
    burgs: 10,
    cultures: [{ id: "culture-0" }, { id: "culture-1" }],
    states: [{ id: "state-0", cultureId: "culture-0", share: 0.4 }]
  });
  return {
    getState: () => ({
      system: {
        coreWorlds,
        bodies: [
          {
            id: bodyId,
            name: "Test World",
            kind: "planet",
            parentId: null,
            archetype: "terran",
            astro: {
              kind: "planet",
              HI: 1,
              radius: 6371,
              atmosphere: "Breathable",
              g: 1,
              tempC: 15,
              temp: "temperate",
              description: "Garden world"
            },
            orbit: { semiMajorAxisAU: 1, eccentricity: 0.01, angleRad: 0, periodDays: 365 },
            colonizable: true,
            materialized: false
          }
        ],
        society: {
          regime,
          cultures: [
            { id: "culture-0", name: "First", color: "#ff0000" },
            { id: "culture-1", name: "Second", color: "#00ff00" }
          ],
          bodies: {
            [bodyId]: {
              detail: "standard",
              population: 120_000,
              polities: [{ id: "state-0", name: "First State", color: "#0000ff" }],
              regionMap
            }
          }
        }
      }
    })
  } as unknown as AstralShellController;
}

function host(): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = `
    <div data-regions-map></div>
    <div data-regions-info></div>
    <div data-regions-authoring>
      <select data-region-detail></select>
      <input data-region-burgs type="number" />
      <span data-region-land-bias-value></span>
      <input data-region-land-bias type="range" min="0" max="100" step="5" value="80" />
    </div>
    <div data-regions-table></div>`;
  return container;
}

function moonController(): AstralShellController {
  const regionMap = generateRegionMap({
    bodyId: "moon",
    seed: "moon-seed",
    hi: 3,
    archetype: "lunar",
    landAreaKm2: 38_000_000,
    detail: "standard",
    hydrographics: 0,
    population: 0,
    burgs: 0,
    cultures: [{ id: "culture-0" }],
    states: []
  });
  return {
    getState: () => ({
      system: {
        bodies: [
          {
            id: "parent",
            name: "Parent",
            kind: "planet",
            parentId: null,
            archetype: "terran",
            astro: {
              kind: "planet",
              HI: 1,
              radius: 6371,
              atmosphere: "Breathable",
              g: 1,
              tempC: 15,
              temp: "temperate",
              description: "Garden world"
            },
            orbit: { semiMajorAxisAU: 1.5, eccentricity: 0.01, angleRad: 0, periodDays: 547.5 },
            colonizable: true,
            materialized: false
          },
          {
            id: "moon",
            name: "Luna",
            kind: "moon",
            parentId: "parent",
            archetype: "lunar",
            astro: {
              kind: "planet",
              HI: 3,
              radius: 1737,
              atmosphere: "None",
              g: 0.16,
              tempC: -20,
              temp: "cold",
              description: "Airless rock"
            },
            orbit: { semiMajorAxisAU: 60.33, eccentricity: 0.05, angleRad: 0, periodDays: 27.3 },
            colonizable: true,
            materialized: false
          }
        ],
        society: {
          regime: "nearFuture",
          cultures: [{ id: "culture-0", name: "First", color: "#ff0000" }],
          bodies: {
            moon: {
              detail: "standard",
              population: 0,
              polities: [],
              regionMap
            }
          }
        }
      }
    })
  } as unknown as AstralShellController;
}

afterEach(() => {
  Dialog.closeAll();
  document.body.innerHTML = "";
});

describe("mountWorldRegionsPanel", () => {
  it("hides the local economy sheets for an Auto world", () => {
    document.body.innerHTML = '<div id="dialogs"></div>';
    openWorldRegions(controllerFor("panel-world", "sectorColony"), "panel-world");
    expect(document.querySelector("[data-region-goods]")).toBeNull();
    expect(document.querySelector("[data-region-markets]")).toBeNull();
    expect(document.querySelector("[data-region-economy]")).toBeNull();
  });

  it("keeps the local economy sheets for a wildland", () => {
    document.body.innerHTML = '<div id="dialogs"></div>';
    openWorldRegions(controllerFor("panel-world", "nearFuture"), "panel-world");
    expect(document.querySelector("[data-region-goods]")).toBeTruthy();
    expect(document.querySelector("[data-region-markets]")).toBeTruthy();
    expect(document.querySelector("[data-region-economy]")).toBeTruthy();
  });

  it("renders the body info and an editable region table", () => {
    const container = host();
    const panel = mountWorldRegionsPanel(controllerFor("panel-world"), "panel-world", container);
    expect(container.querySelector("[data-region-id]")).toBeTruthy();
    expect(container.querySelector("[data-burg-id]")).toBeTruthy();
    expect(container.querySelector("[data-regions-info]")?.textContent).toContain("Test World");
    expect(container.querySelector("[data-regions-info]")?.textContent).toContain("10 burgs");
    expect(container.querySelector("[data-regions-info]")?.textContent).not.toContain("First State");
    expect(container.querySelector("[data-regions-table]")?.textContent).toContain("Region");
    expect(container.querySelector("[data-regions-table] .table .header")).toBeTruthy();
    expect(container.querySelector("[data-regions-table] .table .states")).toBeTruthy();
    expect(container.querySelector('[data-region-field="populationShare"]')).toBeTruthy();
    expect(container.querySelector('[data-col="population"]')).toBeTruthy();
    expect(container.querySelector('[data-region-field="terrain"]')).toBeTruthy();
    expect(container.querySelector('[data-region-field="culture"]')).toBeTruthy();
    const headerCols = [...container.querySelectorAll<HTMLElement>("[data-regions-table] .header > [data-col]")].map(
      el => el.dataset.col
    );
    expect(headerCols).toEqual([
      "name",
      "burg",
      "culture",
      "state",
      "orgs",
      "terrain",
      "suitability",
      "populationShare",
      "population"
    ]);
    expect(container.querySelector("[data-region-detail]")).toBeTruthy();
    expect(container.querySelector("[data-region-burgs]")).toBeTruthy();
    panel.destroy();
  });

  it("shows a moon's parent AU, parent distance in K km, and radius", () => {
    const container = host();
    const panel = mountWorldRegionsPanel(moonController(), "moon", container);
    const info = container.querySelector("[data-regions-info]")?.textContent ?? "";
    expect(info).toContain("1.50 AU | 384 K km (27 days)");
    expect(info).toContain("R 1,737 km");
    panel.destroy();
  });

  it("puts the map beside a side column with the info/editor above the table", () => {
    document.body.innerHTML = '<div id="dialogs"></div>';
    openWorldRegions(controllerFor("panel-world"), "panel-world");
    const layout = document.querySelector("#worldRegionsDialog .astral-regions__layout")!;
    const [map, side] = [...layout.children] as HTMLElement[];
    expect(map!.classList.contains("astral-regions__map")).toBe(true);
    expect(side!.classList.contains("astral-regions__side")).toBe(true);
    expect(side!.querySelector("[data-regions-info]")).toBeTruthy();
    expect(side!.querySelector("[data-regions-authoring]")).toBeTruthy();
    expect(side!.querySelector("[data-regions-table]")).toBeTruthy();
    expect(side!.lastElementChild?.hasAttribute("data-regions-table")).toBe(true);
  });

  it("starts with the compact region columns and exposes the standard column picker", () => {
    document.body.innerHTML = '<div id="dialogs"></div>';
    openWorldRegions(controllerFor("panel-world"), "panel-world");
    const style = document.getElementById("worldRegionsDialogColumnsStyle");
    expect(style?.textContent).toContain('[data-col="terrain"]');
    expect(style?.textContent).toContain('[data-col="suitability"]');
    expect(style?.textContent).toContain('[data-col="population"]');
    expect(style?.textContent).not.toContain('[data-col="burg"]');
    expect(document.getElementById("worldRegionsDialogColumnsButton")).toBeTruthy();
    expect(
      document.querySelector("[data-regions-table] [data-regions-table-tools] #worldRegionsDialogColumnsButton")
    ).toBeTruthy();
  });

  it("writes a table edit back into the region map", () => {
    const container = host();
    const base = controllerFor("panel-world");
    const calls: Array<[string, { regionMap?: { regions: Array<{ id: string; name?: string }> } }]> = [];
    const controller = {
      ...base,
      setSystemBodyRegion: (id: string, patch: unknown) => calls.push([id, patch as never])
    } as unknown as AstralShellController;

    const panel = mountWorldRegionsPanel(controller, "panel-world", container);
    const input = container.querySelector<HTMLInputElement>('[data-region-field="name"]')!;
    input.value = "Renamed";
    input.dispatchEvent(new Event("change", { bubbles: true }));

    expect(calls).toHaveLength(1);
    expect(calls[0]![0]).toBe("panel-world");
    expect(calls[0]![1].regionMap?.regions[0]?.name).toBe("Renamed");
    panel.destroy();
  });

  it("edits a region share without changing the world total", () => {
    const container = host();
    const base = controllerFor("panel-world");
    const calls: Array<[string, string, number]> = [];
    const controller = {
      ...base,
      setSystemRegionPopulationShare: (bodyId: string, regionId: string, share: number) =>
        calls.push([bodyId, regionId, share])
    } as unknown as AstralShellController;

    const panel = mountWorldRegionsPanel(controller, "panel-world", container);
    const input = container.querySelector<HTMLInputElement>('[data-region-field="populationShare"]')!;
    const regionId = input.dataset.regionId!;
    input.value = "50";
    input.dispatchEvent(new Event("change", { bubbles: true }));

    expect(calls).toEqual([["panel-world", regionId, 0.5]]);
    panel.destroy();
  });

  it("edits a region population and keeps % pop calculated for a bottom-up system", () => {
    const container = host();
    const base = controllerFor("panel-world", "nearFuture", "one");
    const calls: Array<[string, string, number]> = [];
    const controller = {
      ...base,
      setSystemRegionPopulation: (bodyId: string, regionId: string, people: number) =>
        calls.push([bodyId, regionId, people])
    } as unknown as AstralShellController;

    const panel = mountWorldRegionsPanel(controller, "panel-world", container);
    expect(container.querySelector('[data-region-field="populationShare"]')).toBeNull();
    const input = container.querySelector<HTMLInputElement>('[data-region-field="population"]')!;
    const regionId = input.dataset.regionId!;
    input.value = "250000";
    input.dispatchEvent(new Event("change", { bubbles: true }));

    expect(calls).toEqual([["panel-world", regionId, 250000]]);
    panel.destroy();
  });

  it("updates land bias via slider and notifies setSystemBodyRegion", () => {
    const container = host();
    const base = controllerFor("panel-world");
    const calls: unknown[] = [];
    const controller = {
      ...base,
      setSystemBodyRegion: (id: string, patch: unknown) => calls.push([id, patch]),
      getRegionBackgroundUrl: () => "data:image/png;base64,BG"
    } as unknown as AstralShellController;

    const panel = mountWorldRegionsPanel(controller, "panel-world", container);
    expect(container.querySelector("image.astral-regions__bg")?.getAttribute("href")).toBe("data:image/png;base64,BG");

    const slider = container.querySelector<HTMLInputElement>("[data-region-land-bias]")!;
    slider.value = "40";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    expect(container.querySelector("[data-region-land-bias-value]")?.textContent).toBe("40%");
    slider.dispatchEvent(new Event("change", { bubbles: true }));
    expect(calls).toEqual([["panel-world", { landBias: 0.4 }]]);
    panel.destroy();
  });
});
