// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildTransparentFmgOverlaySvg } from "./fmg-overlay-compositor";

describe("fmg-overlay-compositor", () => {
  it("strips opaque physical/chrome layers and preserves civilization/RPG overlay groups", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "map";
    svg.style.backgroundColor = "#466eab";
    svg.innerHTML = `
      <defs></defs>
      <g id="viewbox" transform="translate(120 40) scale(2.5)">
        <g id="ocean"><rect width="1440" height="720" /></g>
        <g id="terrs"><path d="M0,0" /></g>
        <g id="biomes"><path d="M0,0" /></g>
        <g id="regions"><g id="statesBody"><path d="M10,10 L20,20" fill="#ff0000" /></g></g>
        <g id="borders"><path d="M10,10 L20,20" /></g>
        <g id="routes"><path d="M10,10 L30,30" /></g>
        <g id="markers"><circle cx="50" cy="50" r="4" /></g>
        <g id="labels"><text x="10" y="10">Capital</text></g>
        <g id="hiddenLayer" style="display: none"><path d="M0,0" /></g>
      </g>
      <g id="vignette"></g>
      <g id="scaleBar"></g>
    `;

    const overlay = buildTransparentFmgOverlaySvg(svg, {
      mapWidth: 1440,
      mapHeight: 720
    });

    expect(overlay.getAttribute("width")).toBe("1440");
    expect(overlay.getAttribute("height")).toBe("720");
    expect(overlay.getAttribute("viewBox")).toBe("0 0 1440 720");
    expect(overlay.style.backgroundColor).toBe("transparent");
    expect(overlay.querySelector("#viewbox")?.getAttribute("transform")).toBeNull();

    // Physical/chrome/hidden/label layers removed
    expect(overlay.querySelector("#ocean")).toBeNull();
    expect(overlay.querySelector("#terrs")).toBeNull();
    expect(overlay.querySelector("#biomes")).toBeNull();
    expect(overlay.querySelector("#vignette")).toBeNull();
    expect(overlay.querySelector("#scaleBar")).toBeNull();
    expect(overlay.querySelector("#labels")).toBeNull();
    expect(overlay.querySelector("#hiddenLayer")).toBeNull();

    // Layers that render as globe pins are stripped from the texture too
    expect(overlay.querySelector("#markers")).toBeNull();
    expect(overlay.querySelector("#armies")).toBeNull();
    expect(overlay.querySelector("#factions")).toBeNull();

    // Civilization/RPG layers preserved
    expect(overlay.querySelector("#statesBody path")).not.toBeNull();
    expect(overlay.querySelector("#borders path")).not.toBeNull();
    expect(overlay.querySelector("#routes path")).not.toBeNull();
    expect(overlay.querySelector("#burgIcons")).toBeNull();
  });

  it("keeps layers visible even when the source map is hidden for 3D mode", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "map";
    svg.style.visibility = "hidden";
    svg.innerHTML = `
      <defs></defs>
      <g id="viewbox">
        <g id="regions"><g id="statesBody"><path d="M10,10 L20,20" fill="#ff0000" /></g></g>
        <g id="hiddenLayer" style="display: none"><path d="M0,0" /></g>
      </g>
    `;

    const overlay = buildTransparentFmgOverlaySvg(svg, { mapWidth: 1440, mapHeight: 720 });

    expect(overlay.style.visibility).toBe("visible");
    expect(overlay.querySelector("#statesBody path")?.getAttribute("style") ?? "").not.toContain("visibility");
    expect(overlay.querySelector("#hiddenLayer")).toBeNull();
  });
});
