import { describe, expect, it } from "vitest";
import { Layers } from "@/renderers/layers";
import { ASTRAL_LAYER_TOGGLES } from "./astral-layer-labels";
import { ASTRAL_DEFAULT_PRESET, ASTRAL_PRESETS } from "./astral-layers";

describe("the Astral layer profiles", () => {
  it("names every preset with registered layers", () => {
    for (const preset of Object.values(ASTRAL_PRESETS)) {
      expect(preset.name).toBeTruthy();
      for (const id of preset.layers) expect(Layers.has(id)).toBe(true);
    }
    expect(ASTRAL_PRESETS[ASTRAL_DEFAULT_PRESET]).toBeTruthy();
  });

  it("puts a button on every Astral layer and keeps shortcuts unique", () => {
    for (const id of ASTRAL_LAYER_TOGGLES.keys()) expect(Layers.has(id)).toBe(true);

    const shortcuts = [...ASTRAL_LAYER_TOGGLES.values()].map(button => button.shortcut).filter(Boolean);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });

  it("keeps removed layers out of every profile", () => {
    for (const preset of Object.values(ASTRAL_PRESETS)) expect(preset.layers).not.toContain("coreRim");
    for (const preset of Object.values(ASTRAL_PRESETS)) expect(preset.layers).not.toContain("composition");
    for (const preset of Object.values(ASTRAL_PRESETS)) expect(preset.layers).not.toContain("nebulae");
    expect(ASTRAL_LAYER_TOGGLES.has("goods")).toBe(false);
    expect(ASTRAL_LAYER_TOGGLES.has("markets")).toBe(false);
    expect(ASTRAL_LAYER_TOGGLES.get("states")?.label).toBe("States");
    expect(ASTRAL_LAYER_TOGGLES.get("cultures")?.label).toBe("Cultures");
    expect(ASTRAL_PRESETS.empires.name).toBe("States");
  });

  it("shows only states, hyperlanes, networks, systems, labels and the scale bar by default", () => {
    const ids = ASTRAL_PRESETS[ASTRAL_DEFAULT_PRESET].layers;
    expect([...ids].sort()).toEqual(["labels", "networks", "routes", "scaleBar", "states", "systems"]);
  });

  it("keeps no vignette in any Astral profile", () => {
    for (const preset of Object.values(ASTRAL_PRESETS)) expect(preset.layers).not.toContain("vignette");
  });

  it("exposes Gravity Shoals and Hyperspace Currents in the Astral chart", () => {
    expect(ASTRAL_PRESETS.dustDensity.name).toBe("Gravity Shoals");
    expect(ASTRAL_LAYER_TOGGLES.get("dustDensity")?.label.replace(/<\/?u>/g, "")).toBe("Gravity Shoals");
    expect(ASTRAL_LAYER_TOGGLES.get("rivers")?.label.replace(/<\/?u>/g, "")).toBe("Currents");
    expect(ASTRAL_PRESETS.systems.layers).toContain("rivers");
  });
});
