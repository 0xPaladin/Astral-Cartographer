import { describe, expect, it } from "vitest";
import {
  bodySceneRadius,
  framingDistance,
  orbitSceneRadius,
  SYSTEM_SCALE,
  starSceneRadius,
  systemTierMix
} from "./system-scale";

describe("system-scale", () => {
  it("compresses orbits logarithmically and anchors 1 AU at the reference distance", () => {
    expect(orbitSceneRadius(1)).toBeCloseTo(SYSTEM_SCALE.refUnits, 6);
    expect(orbitSceneRadius(0)).toBe(0);
    expect(orbitSceneRadius(0.1)).toBeCloseTo(3.79, 1);
    expect(orbitSceneRadius(77)).toBeLessThan(90);
    for (const [near, far] of [
      [0.1, 0.5],
      [0.5, 1],
      [1, 5],
      [5, 40]
    ] as const) {
      expect(orbitSceneRadius(far)).toBeGreaterThan(orbitSceneRadius(near));
    }
  });

  it("keeps a body you can see but never larger than its orbit", () => {
    expect(bodySceneRadius(1)).toBeCloseTo(1, 6);
    expect(bodySceneRadius(0.1)).toBe(SYSTEM_SCALE.minBodyRadius);
    expect(bodySceneRadius(10)).toBe(SYSTEM_SCALE.maxBodyRadius);
    expect(starSceneRadius(1)).toBe(SYSTEM_SCALE.starRadius);
    expect(starSceneRadius(0.1)).toBeGreaterThan(1.5);
  });

  it("fades the system in between the planet and the system tiers", () => {
    expect(systemTierMix(3.3)).toBe(0);
    expect(systemTierMix(SYSTEM_SCALE.tierIn)).toBe(0);
    expect(systemTierMix(SYSTEM_SCALE.tierOut)).toBe(1);
    expect(systemTierMix(130)).toBe(1);
    expect(systemTierMix((SYSTEM_SCALE.tierIn + SYSTEM_SCALE.tierOut) / 2)).toBeCloseTo(0.5, 6);
  });

  it("frames the system from the active body's orbit, within limits", () => {
    expect(framingDistance(1)).toBeCloseTo(44, 6);
    expect(framingDistance(0.01)).toBe(SYSTEM_SCALE.framingMin);
    expect(framingDistance(1000)).toBe(SYSTEM_SCALE.framingMax);
  });
});
