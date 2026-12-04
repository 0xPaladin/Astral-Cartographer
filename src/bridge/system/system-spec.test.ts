import { describe, expect, it } from "vitest";
import type { Moon, Planet } from "@/model/physical/astral-system/planet";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { bodySpec, isProbablyLocked, LOCKED_PERIOD_DAYS, terraformBodySpec } from "./system-spec";

function makeBody(astro: Partial<Planet>, extra: Partial<CelestialBody> = {}): CelestialBody {
  const planet = {
    kind: "planet",
    parentSeed: null,
    seed: "system/planet-0",
    i: 0,
    orbit: 1,
    eccentricity: 0.02,
    minorAxis: 1,
    insolation: 1.1,
    rmin: 0.9,
    rmax: 1.2,
    type: "rocky",
    radius: 6371,
    density: 5.5,
    hydrographics: 65,
    atmosphere: "Breathable",
    color: "#3a75a4",
    orbits: [],
    moons: [],
    moonHI: [],
    HI: 1,
    description: "earthlike",
    g: "1.00",
    albedo: 0.2,
    tempC: "10.0",
    temp: "temperate",
    ...astro
  } as Planet;
  return {
    id: "planet-0",
    name: "Test I",
    kind: "planet",
    parentId: null,
    archetype: "terran" as PlanetaryArchetype,
    astro: planet,
    orbit: { semiMajorAxisAU: planet.orbit, eccentricity: planet.eccentricity, angleRad: 0, periodDays: 300 },
    colonizable: true,
    materialized: false,
    ...extra
  };
}

describe("system-spec", () => {
  it("derives the world from the body's sun, air, water and tilt, not from Earth's", () => {
    const body = makeBody({ insolation: 0.8, hydrographics: 40, atmosphere: "Filterable" }, { id: "planet-3" });
    const spec = bodySpec("Sys-1", body, "preview");

    expect(spec.seed).toBe("Sys-1/planet-3");
    expect(spec.quality).toBe("preview");
    expect(spec.plates.landCoverage).toBeCloseTo(0.6, 6);
    expect(spec.climate.solarConstantWm2).toBe(Math.round(1361 * 0.8));
    expect(spec.climate.greenhouseWm2).toBe(0);
    expect(spec.climate.precipScale).toBeCloseTo(0.78, 6);
    expect(spec.climate.yearLengthDays).toBe(300);
    expect(spec.climate.rotationPeriodHours).toBeGreaterThanOrEqual(18);
    expect(spec.climate.rotationPeriodHours).toBeLessThanOrEqual(30);
    expect(bodySpec("Sys-1", body, "preview")).toEqual(spec);
  });

  it("gives a thin atmosphere less greenhouse than a thick one", () => {
    const thin = bodySpec("Sys-1", makeBody({ atmosphere: "Trace" }), "preview");
    const breathable = bodySpec("Sys-1", makeBody({ atmosphere: "Breathable" }), "preview");
    expect(thin.climate.greenhouseWm2).toBeLessThan(breathable.climate.greenhouseWm2 ?? 0);
  });

  it("calls a short-period body around a K or M star tidally locked and gives it no tilt", () => {
    const body = makeBody({ periodDays: LOCKED_PERIOD_DAYS - 10 }, { id: "planet-1" });
    expect(isProbablyLocked(body, "M")).toBe(true);
    expect(isProbablyLocked(body, "K")).toBe(true);
    expect(isProbablyLocked(body, "G")).toBe(false);
    expect(bodySpec("Sys-1", body, "preview", "M").climate.tiltDeg).toBe(0);
    expect(bodySpec("Sys-1", body, "preview", "M").climate.rotationPeriodHours).toBe(96);
    expect(bodySpec("Sys-1", body, "preview", "G").climate.tiltDeg).toBeGreaterThan(0);
  });

  it("terraforms a hostile body into a seeded Earth-like world of its own", () => {
    const body = makeBody({ insolation: 0.43, tempC: "-60.0", temp: "cold" }, { id: "planet-4", archetype: "martian" });
    const spec = terraformBodySpec("Sys-1", body, "fast");
    expect(spec.seed).toBe("Sys-1/planet-4/terraformed");
    expect(spec.plates.landCoverage).toBeGreaterThanOrEqual(0.22);
    expect(spec.plates.landCoverage).toBeLessThanOrEqual(0.38);
    expect(spec.climate.greenhouseWm2).toBeGreaterThanOrEqual(-4);
    expect(spec.climate.greenhouseWm2).toBeLessThanOrEqual(6);
    expect(spec.climate.solarConstantWm2).toBe(Math.round(1361 * 0.43));
    expect(spec.climate.yearLengthDays).toBe(300);
    expect(spec.climate.rotationPeriodHours).toBeGreaterThanOrEqual(18);
    expect(spec.climate.rotationPeriodHours).toBeLessThanOrEqual(30);
  });

  it("reads a moon's insolation from its parent", () => {
    const moon = makeBody({ insolation: 0.5, periodDays: 20 }, { kind: "moon", id: "planet-2-moon-0" });
    (moon.astro as Moon).kind = "moon";
    expect(bodySpec("Sys-1", moon, "preview").climate.solarConstantWm2).toBe(Math.round(1361 * 0.5));
    expect(bodySpec("Sys-1", moon, "preview").climate.yearLengthDays).toBe(300);
    expect(isProbablyLocked(moon, "M")).toBe(false);
  });
});
