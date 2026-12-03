import { describe, expect, it } from "vitest";
import { createGasGiantMaterial, gasGiantColorsFor } from "./gas-giant-material";

const ICE_HEXES = new Set(["#3B5BA5", "#7FCDCD", "#6A4C93", "#2E8B8B"]);

describe("gas-giant-material", () => {
  it("picks three distinct band colours per body, deterministically", () => {
    const a = gasGiantColorsFor("planet-2");
    const b = gasGiantColorsFor("planet-2");
    expect(a).toEqual(b);
    expect(new Set([a.mainColor1, a.mainColor2, a.darkColor]).size).toBe(3);
    expect(gasGiantColorsFor("planet-3")).not.toEqual(a);
  });

  it("keeps an ice giant to the cold palette", () => {
    const colors = gasGiantColorsFor("planet-5", "ice");
    for (const hex of [colors.mainColor1, colors.mainColor2, colors.darkColor]) {
      expect(ICE_HEXES.has(hex)).toBe(true);
    }
  });

  it("builds a lit shader material with the band uniforms", () => {
    const material = createGasGiantMaterial({ bodyId: "planet-2" });
    expect(material.isShaderMaterial).toBe(true);
    expect(material.uniforms.seed).toBeTruthy();
    expect(material.uniforms.starPosition).toBeTruthy();
    expect(material.fragmentShader).toContain("snoise");
    expect(material.fragmentShader).toContain("fractalColors");
    expect(material.fragmentShader).not.toContain("fractal(samplePoint");
    expect(material.vertexShader).toContain("vUnitSamplePoint");

    const ice = createGasGiantMaterial({ bodyId: "planet-5", variant: "ice" });
    expect(ice.fragmentShader).toContain("i < 3");
  });
});
