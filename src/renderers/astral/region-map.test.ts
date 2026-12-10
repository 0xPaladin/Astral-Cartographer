import { describe, expect, it } from "vitest";
import { layoutRegionMap } from "@/bridge/system/region-map-layout";
import { generateRegionMap } from "@/model/system/region-generator";
import { renderRegionMapSvg } from "@/renderers/astral/region-map";

const map = generateRegionMap({
  bodyId: "render-world",
  seed: "render-seed",
  hi: 1,
  archetype: "terran",
  landAreaKm2: 148_940_000,
  detail: "standard",
  hydrographics: 60,
  population: 100_000,
  burgs: 10,
  cultures: [{ id: "culture-0" }, { id: "culture-1" }],
  states: [{ id: "state-0", cultureId: "culture-0", share: 0.5 }]
});
const layout = layoutRegionMap(map);
const colors = { cultures: { "culture-0": "#ff0000", "culture-1": "#00ff00" }, states: { "state-0": "#0000ff" } };

describe("renderRegionMapSvg", () => {
  it("draws region cells, routes and burgs", () => {
    const svg = renderRegionMapSvg(map, layout, { mode: "terrain", colors });
    expect(svg).toContain('class="astral-regions__svg"');
    expect(svg).toContain('data-region-id="region-0"');
    expect(svg).toContain('data-burg-id="burg-0"');
    expect(svg).toContain("astral-regions__route");
    expect(svg).toContain("region-clip-render-world");
    expect(svg).not.toContain("undefined");
  });

  it("tints by terrain, culture and state", () => {
    const terrain = renderRegionMapSvg(map, layout, { mode: "terrain", colors });
    const culture = renderRegionMapSvg(map, layout, { mode: "culture", colors });
    const state = renderRegionMapSvg(map, layout, { mode: "state", colors });
    expect(terrain).toMatch(/fill="#[0-9a-f]{6}"/);
    expect(culture).toContain('fill="#ff0000"');
    expect(state).toContain('fill="#0000ff"');
    expect(state).toContain('fill="#64748b"'); // frontier
  });

  it("marks the selected region and burg", () => {
    const svg = renderRegionMapSvg(map, layout, {
      mode: "terrain",
      colors,
      selected: { kind: "region", id: "region-0" }
    });
    expect(svg).toContain('class="astral-regions__region is-selected"');
    const burg = renderRegionMapSvg(map, layout, {
      mode: "terrain",
      colors,
      selected: { kind: "burg", id: "burg-0" }
    });
    expect(burg).toContain('class="astral-regions__burg is-selected"');
    expect(burg).toContain("astral-regions__burg-label");
  });

  it("renders a Natural Earth background image and low-opacity terrain tint when provided", () => {
    const svg = renderRegionMapSvg(map, layout, {
      mode: "terrain",
      colors,
      backgroundUrl: "data:image/png;base64,TEST"
    });
    expect(svg).toContain('class="astral-regions__bg"');
    expect(svg).toContain('href="data:image/png;base64,TEST"');
    expect(svg).toContain('fill-opacity="0.24"');
    expect(svg).toContain('class="astral-regions__graticule"');
  });

  it("keeps sea cells nearly transparent in state/culture mode over an Orogen backdrop", () => {
    const withSea = structuredClone(map);
    withSea.regions[0]!.terrain = "sea";
    const svg = renderRegionMapSvg(withSea, layout, {
      mode: "state",
      colors,
      backgroundUrl: "data:image/png;base64,TEST"
    });
    expect(svg).toContain('data-region-id="region-0"');
    expect(svg).toContain('fill-opacity="0.06"');
    expect(svg).toContain('fill-opacity="0.48"');
  });
});
