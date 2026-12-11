// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import "@/model/globals";
import { createDefaultVessel } from "@/model/astral/sector-vessels";
import { Layers } from "@/renderers/layers";
import { setAstralView } from "@/renderers/view-mode";
import { setViewportSize, setViewportTransform } from "@/renderers/viewport/viewport";
import { drawVessels, removeVessels, renderVesselsMarkup, setSectorVesselsProvider } from "./draw-vessels";

const BOUNDS = { x0: 0, y0: 0, x1: 1000, y1: 600, scale: 1 };

describe("draw-vessels (2D sector vessels layer)", () => {
  afterEach(() => {
    setSectorVesselsProvider(null);
    setAstralView(false);
    document.body.innerHTML = "";
  });

  it("renders deep space, docked, and transit vessels with empire colors and culls out-of-bounds markers", () => {
    globalThis.pack = {
      states: [
        { i: 0, name: "Neutrals" },
        { i: 1, name: "Sol", color: "#38bdf8" }
      ],
      burgs: [
        { i: 0 },
        { i: 1, name: "Altair", x: 120, y: 140, removed: false },
        { i: 2, name: "Vega", x: 320, y: 240, removed: false }
      ]
    } as never;

    const deepSpace = createDefaultVessel("survey_cruiser", {
      id: "v-deep",
      name: "Wanderer",
      location: { kind: "sector", x: 500, y: 300 },
      stateId: 1
    });
    const docked = createDefaultVessel("worldship", {
      id: "v-dock",
      name: "Grand Horizon",
      location: { kind: "system", burgId: 1, anchor: { type: "star", orbitAU: 1 } }
    });
    const transit = createDefaultVessel("foundry", {
      id: "v-transit",
      name: "Star Forge",
      status: "derelict",
      location: { kind: "transit", fromBurgId: 1, toBurgId: 2, progress: 0.5 }
    });
    const offscreen = createDefaultVessel("ark", {
      id: "v-far",
      name: "Far Ark",
      location: { kind: "sector", x: 5000, y: 5000 }
    });

    const html = renderVesselsMarkup(
      [
        { vessel: deepSpace, pos: { x: 500, y: 300 } },
        { vessel: docked, pos: { x: 120, y: 140 } },
        { vessel: transit, pos: { x: 220, y: 190 } },
        { vessel: offscreen, pos: { x: 5000, y: 5000 } }
      ],
      BOUNDS
    );

    const container = document.createElementNS("http://www.w3.org/2000/svg", "g");
    container.innerHTML = html;

    expect(container.querySelector("#vessel-v-deep polygon")?.getAttribute("fill")).toBe("#38bdf8");
    expect(container.querySelector(".vesselTether")).toBeTruthy();
    expect(container.querySelector(".vesselTransit")).toBeTruthy();
    expect(container.querySelector("#vessel-v-transit")?.getAttribute("opacity")).toBe("0.6");
    expect(container.querySelector("#vessel-v-far")).toBeNull();
  });

  it("reconciles #vessels layer when active in astral view and clears on removeVessels", () => {
    document.body.innerHTML = `<svg id="map"><g id="viewbox"><g id="vessels"></g></g></svg>`;
    globalThis.pack = { states: [], burgs: [] } as never;
    setViewportSize(500, 500);
    setViewportTransform(1, 0, 0);
    setAstralView(true);
    Layers.show("vessels");

    const v = createDefaultVessel("ark", {
      id: "v-1",
      name: "Ark One",
      location: { kind: "sector", x: 100, y: 100 }
    });
    setSectorVesselsProvider(() => [{ vessel: v, pos: { x: 100, y: 100 } }]);

    drawVessels();
    expect(document.querySelectorAll("#vessels .vesselMarker")).toHaveLength(1);

    removeVessels();
    expect(document.querySelectorAll("#vessels .vesselMarker")).toHaveLength(0);
  });
});
