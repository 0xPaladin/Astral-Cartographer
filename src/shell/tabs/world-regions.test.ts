// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { generateRegionMap } from "@/model/system/region-generator";
import type { AstralShellController } from "@/shell/shell-state";
import { Dialog } from "@/ui/dialog/dialog";
import { mountWorldRegionsPanel, openWorldRegions } from "./world-regions";

function controllerFor(bodyId: string, regime = "nearFuture"): AstralShellController {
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
    expect(container.querySelector("[data-region-detail]")).toBeTruthy();
    expect(container.querySelector("[data-region-burgs]")).toBeTruthy();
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
