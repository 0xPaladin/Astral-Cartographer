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
        bodies: [{ id: bodyId, name: "Test World" }],
        society: {
          regime,
          cultures: [
            { id: "culture-0", name: "First", color: "#ff0000" },
            { id: "culture-1", name: "Second", color: "#00ff00" }
          ],
          bodies: {
            [bodyId]: {
              detail: "standard",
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
    <div data-regions-summary></div>
    <div class="astral-row" data-regions-modes>
      <button type="button" data-region-mode="terrain"></button>
      <button type="button" data-region-mode="culture"></button>
      <button type="button" data-region-mode="state"></button>
    </div>
    <div data-regions-authoring>
      <select data-region-detail></select>
      <input data-region-burgs type="number" />
      <span data-region-land-bias-value></span>
      <input data-region-land-bias type="range" min="0" max="100" step="5" value="80" />
    </div>
    <div data-regions-details></div>`;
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

  it("renders the region map, summary and empty-selection hint", () => {
    const container = host();
    const panel = mountWorldRegionsPanel(controllerFor("panel-world"), "panel-world", container);
    expect(container.querySelector("[data-region-id]")).toBeTruthy();
    expect(container.querySelector("[data-burg-id]")).toBeTruthy();
    expect(container.querySelector("[data-regions-summary]")?.textContent).toContain("10 burgs");
    expect(container.querySelector("[data-regions-details]")?.textContent).toContain("Click a region");
    expect(container.querySelector("[data-region-detail]")).toBeTruthy();
    expect(container.querySelector("[data-region-burgs]")).toBeTruthy();
    expect(container.querySelector("[data-region-apply]")).toBeNull();
    expect(container.querySelector("[data-region-promote]")).toBeNull();
    expect(container.querySelector('[data-region-mode="terrain"]')?.getAttribute("aria-pressed")).toBe("true");
    panel.destroy();
  });

  it("switches the tint mode and tears down its listener", () => {
    const container = host();
    const panel = mountWorldRegionsPanel(controllerFor("panel-world"), "panel-world", container);
    const culture = container.querySelector<HTMLButtonElement>('[data-region-mode="culture"]')!;
    culture.click();
    expect(culture.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('[data-region-id="region-0"]')?.getAttribute("fill")).toMatch(/^#[0-9a-f]{6}$/);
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
