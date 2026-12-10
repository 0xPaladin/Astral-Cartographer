import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  bodySceneRadius,
  framingDirection,
  framingDistance,
  moonNeighbourhoodRadius,
  moonTierMix,
  orbitAngle,
  orbitPeriodYears,
  orbitPoint,
  orbitSceneRadius,
  SYSTEM_SCALE,
  starOffsetForAnchor,
  starSceneRadius,
  systemTierMix
} from "./system-scale";

describe("system-scale", () => {
  it("scales orbits linearly in AU and anchors 1 AU at the reference distance", () => {
    expect(orbitSceneRadius(1)).toBeCloseTo(SYSTEM_SCALE.refUnits, 6);
    expect(orbitSceneRadius(0)).toBe(0);
    expect(orbitSceneRadius(0.1)).toBeCloseTo(0.1 * SYSTEM_SCALE.refUnits, 6);
    expect(orbitSceneRadius(10)).toBeCloseTo(10 * SYSTEM_SCALE.refUnits, 6);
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
    expect(bodySceneRadius(1)).toBeCloseTo(0.9, 6);
    expect(bodySceneRadius(0.1)).toBe(SYSTEM_SCALE.minBodyRadius);
    expect(bodySceneRadius(11.2)).toBe(SYSTEM_SCALE.maxBodyRadius);
    expect(bodySceneRadius(1)).toBeLessThan(bodySceneRadius(2));
    expect(bodySceneRadius(4)).toBe(SYSTEM_SCALE.maxBodyRadius);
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

  it("places the anchored body's own ring through the origin", () => {
    for (const eccentricity of [0, 0.2, 0.5]) {
      const radius = orbitSceneRadius(1);
      const offset = starOffsetForAnchor(radius, eccentricity);
      const angle = Math.acos(-eccentricity);
      const point = orbitPoint(radius, eccentricity, angle);
      expect(offset.x).toBeCloseTo(-point.x, 8);
      expect(offset.z).toBeCloseTo(-point.z, 8);
      // the star is one ring radius from the origin, so the ring passes through it
      expect(Math.hypot(offset.x, offset.z)).toBeCloseTo(radius, 8);
      expect(Math.hypot(point.x, point.z)).toBeCloseTo(radius, 8);
    }
  });

  it("looks at the planet from the side opposite the star, with the star in frame", () => {
    const star = new THREE.Vector3(1, 0, 0.4).normalize();
    const [x, y, z] = framingDirection([star.x, star.y, star.z]);
    const camera = new THREE.Vector3(x, y, z);
    expect(camera.length()).toBeCloseTo(1, 6);
    expect(camera.dot(star)).toBeLessThan(-0.5);
    expect(camera.y).toBeGreaterThan(0.15);
    expect(camera.y).toBeLessThan(SYSTEM_SCALE.framingTilt);
    // the star sits off the view axis by the framing offset, not behind the planet
    const opposite = star.clone().negate();
    expect(camera.dot(opposite)).toBeGreaterThan(Math.cos(SYSTEM_SCALE.framingOffsetRad + 0.2));
  });

  it("advances an orbit by its own period and fades the moons tier in and out", () => {
    expect(orbitPeriodYears(365.25)).toBeCloseTo(1, 6);
    expect(orbitAngle(0, 365.25, 0.25)).toBeCloseTo(Math.PI / 2, 6);
    expect(orbitAngle(0, 182.625, 0.25)).toBeCloseTo(Math.PI, 6);
    expect(orbitAngle(1, undefined, 1)).toBeCloseTo(1 + 2 * Math.PI, 6);

    expect(moonNeighbourhoodRadius(0)).toBeCloseTo(SYSTEM_SCALE.moonInnerRadius, 6);
    expect(moonNeighbourhoodRadius(2)).toBeCloseTo(SYSTEM_SCALE.moonInnerRadius + 2 * SYSTEM_SCALE.moonStep, 6);

    expect(moonTierMix(SYSTEM_SCALE.homeDistance)).toBe(0);
    expect(moonTierMix(SYSTEM_SCALE.moonTierInFull)).toBe(1);
    expect(moonTierMix(6)).toBe(1);
    expect(moonTierMix(8)).toBeGreaterThan(0);
    expect(moonTierMix(8)).toBeLessThan(1);
    expect(moonTierMix(SYSTEM_SCALE.moonTierOutFull)).toBe(0);
  });
});
