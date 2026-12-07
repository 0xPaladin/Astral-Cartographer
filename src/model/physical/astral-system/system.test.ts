import { describe, expect, it } from "vitest";
import { generateSystem, generateSystemPlanets, recomputePlanetOrbit } from "./system";

const SEED = "test-seed/astral/system/1";

function expectFinite(value: number | null | undefined) {
  expect(value).not.toBeNull();
  expect(value).not.toBeUndefined();
  expect(Number.isFinite(value as number)).toBe(true);
}

describe("the astro system port", () => {
  it("is deterministic across calls", () => {
    expect(generateSystem(SEED, { primaryType: "G" })).toEqual(generateSystem(SEED, { primaryType: "G" }));
  });

  it("forces the primary class and main-sequence luminosity", () => {
    for (const spectral of ["G", "F", "K", "A", "B", "M"]) {
      const system = generateSystem(SEED, { primaryType: spectral });
      expect(system.star.primary.spectral).toBe(spectral);
      expect(system.star.primary.lumClass).toBe("V");
    }
  });

  it("caps planets at ten for every class", () => {
    for (const spectral of ["G", "F", "K", "A", "B", "M"]) {
      for (let index = 0; index < 20; index += 1) {
        const system = generateSystem(`${SEED}/${spectral}/${index}`, { primaryType: spectral });
        expect(system.planets.length).toBeLessThanOrEqual(10);
      }
    }
  });

  it("keeps planet orbits, radii, periods and moons finite", () => {
    for (const spectral of ["G", "F", "K", "A", "B", "M"]) {
      const system = generateSystem(`${SEED}/${spectral}`, { primaryType: spectral });

      for (const planet of system.planets) {
        expectFinite(planet.orbit);
        expect(planet.orbit).toBeGreaterThan(0);
        expectFinite(planet.radius);
        expect(planet.radius).toBeGreaterThan(0);
        expectFinite(planet.periodDays);
        expect(planet.periodDays).toBeGreaterThan(0);
        expectFinite(planet.eccentricity);
        expectFinite(planet.minorAxis);
        expectFinite(planet.insolation);
        expectFinite(planet.HI);

        for (const moon of planet.moons) {
          expectFinite(moon.orbit);
          expectFinite(moon.radius);
          expectFinite(moon.density);
          expectFinite(moon.hydrographics);
          expectFinite(moon.insolation);
          expectFinite(moon.HI);
          expectFinite(moon.pos.x);
          expectFinite(moon.pos.y);
        }

        for (const moonOrbit of planet.orbits) expectFinite(moonOrbit);
      }
    }
  });

  it("keeps companion masses, separations and periods finite", () => {
    for (let index = 0; index < 30; index += 1) {
      const system = generateSystem(`${SEED}/companions/${index}`, { primaryType: "G" });

      for (const companion of system.star.companions) {
        expectFinite(companion.mass);
        expect(companion.mass).toBeGreaterThan(0);
        expectFinite(companion.separationAU);
        expect(companion.separationAU).toBeGreaterThan(0);
        expectFinite(companion.periodYears);
        expect(companion.periodYears).toBeGreaterThan(0);
        expectFinite(companion.massRatio);
        expect(companion.massRatio).toBeGreaterThanOrEqual(0.08);
        expect(companion.massRatio).toBeLessThanOrEqual(0.98);
      }
    }
  });

  it("lays every body out on finite coordinates", () => {
    const system = generateSystem(SEED, { primaryType: "G" });

    expectFinite(system.star.primary.pos?.x);
    expectFinite(system.star.primary.pos?.y);

    for (const companion of system.star.companions) {
      expectFinite(companion.pos?.x);
      expectFinite(companion.pos?.y);
    }

    for (const planet of system.planets) {
      expectFinite(planet.pos?.x);
      expectFinite(planet.pos?.y);
      for (const moon of planet.moons) {
        expectFinite(moon.pos.x);
        expectFinite(moon.pos.y);
      }
    }
  });

  it("totals the star masses and builds a Bode ladder", () => {
    const system = generateSystem(SEED, { primaryType: "G" });
    const mass = system.star.primary.mass + system.star.companions.reduce((sum, star) => sum + star.mass, 0);

    expect(system.star.totalMass).toBeCloseTo(mass, 2);
    expect(system.star.orbits).toHaveLength(18);
    for (const orbit of system.star.orbits) {
      expectFinite(orbit);
      expect(orbit).toBeGreaterThan(0);
    }
  });

  it("has no NaN anywhere in a generated system", () => {
    const system = generateSystem(SEED, { primaryType: "K" });

    const hasNaN = (value: unknown): boolean => {
      if (typeof value === "number") return Number.isNaN(value);
      if (Array.isArray(value)) return value.some(hasNaN);
      if (value && typeof value === "object") return Object.values(value).some(hasNaN);
      return false;
    };

    expect(hasNaN(system)).toBe(false);
  });

  it("rolls planet summaries off their own stream", () => {
    const system = generateSystem(SEED, { primaryType: "G" });
    const first = generateSystemPlanets(SEED, system.star);
    const second = generateSystemPlanets(SEED, system.star);

    expect(first).toEqual(second);
    expect(first.length).toBe(system.planets.length);
  });

  it("guarantees an earthlike world (planet or moon) when forceHabitable is true", () => {
    for (let index = 0; index < 100; index += 1) {
      const seed = `${SEED}/habitable-check/${index}`;
      const system = generateSystem(seed, { forceHabitable: true });

      // There must be at least one entry in HI[0] (HI 1: earthlike)
      expect(system.HI[0].length).toBeGreaterThanOrEqual(1);

      const firstHI1 = system.HI[0][0];
      if (typeof firstHI1 === "number") {
        // Planet
        const planet = system.planets[firstHI1];
        expect(planet.HI).toBe(1);
        expect(planet.description).toBe("earthlike");
        expect(planet.atmosphere).toBe("Breathable");
        expect(planet.hydrographics).toBeGreaterThan(0);
      } else {
        // Moon around a gas giant or parent planet
        const [planetIdx, moonIdx] = firstHI1;
        const planet = system.planets[planetIdx];
        const moon = planet.moons[moonIdx];
        expect(moon.HI).toBe(1);
        expect(moon.description).toBe("earthlike");
        expect(moon.atmosphere).toBe("Breathable");
        expect(moon.hydrographics).toBeGreaterThan(0);
      }
    }
  });

  it("supports explicit planetCount (0..12) and orbitScale", () => {
    const empty = generateSystem(`${SEED}/empty`, { forceHabitable: false, planetCount: 0 });
    expect(empty.planets).toHaveLength(0);

    const six = generateSystem(`${SEED}/six`, { primaryType: "G", forceHabitable: false, planetCount: 6 });
    expect(six.planets).toHaveLength(6);

    const wide = generateSystem(`${SEED}/six`, {
      primaryType: "G",
      forceHabitable: false,
      planetCount: 6,
      orbitScale: 2
    });
    expect(wide.planets).toHaveLength(6);
    for (let i = 0; i < 6; i += 1) {
      expect(wide.planets[i]!.orbit).toBeCloseTo(six.planets[i]!.orbit * 2, 2);
    }
  });

  it("recomputes period, insolation, and HI when a planet's orbit changes", () => {
    const system = generateSystem(`${SEED}/reorbit`, { primaryType: "G", forceHabitable: false, planetCount: 3 });
    const planet = system.planets[0]!;
    const oldPeriod = planet.periodDays!;
    const oldInsolation = planet.insolation;

    recomputePlanetOrbit(planet, system.star, planet.orbit * 4);
    expect(planet.periodDays!).toBeGreaterThan(oldPeriod);
    expect(planet.insolation).toBeLessThan(oldInsolation);
    expect(Number.isFinite(Number(planet.tempC))).toBe(true);
    expect(planet.HI).toBeGreaterThanOrEqual(1);
    expect(planet.HI).toBeLessThanOrEqual(5);
  });

  it("rolls zero to two belts that never cover a planet's orbit", () => {
    for (let seedIndex = 0; seedIndex < 30; seedIndex++) {
      const system = generateSystem(`${SEED}/belts/${seedIndex}`, { primaryType: "G" });
      expect(system.belts.length).toBeLessThanOrEqual(2);
      const orbits = system.planets.map(planet => planet.orbit);
      for (const belt of system.belts) {
        expect(belt.innerAU).toBeGreaterThan(0);
        expect(belt.outerAU).toBeGreaterThan(belt.innerAU);
        for (const orbit of orbits) {
          expect(orbit < belt.innerAU || orbit > belt.outerAU).toBe(true);
        }
      }
      expect(system.belts).toEqual(generateSystem(`${SEED}/belts/${seedIndex}`, { primaryType: "G" }).belts);
    }
  });

  it("names belts after the system designation", () => {
    const system = generateSystem("Sol-Preset-Roll", { primaryType: "G", systemName: "Vesper", planetCount: 6 });
    for (const belt of system.belts) {
      expect(belt.name.startsWith("Vesper")).toBe(true);
      expect(belt.name.endsWith("Belt")).toBe(true);
    }
  });
});
