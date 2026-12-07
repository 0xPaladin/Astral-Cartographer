import { describe, expect, it } from "vitest";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { archetypeLabel, bodySwatchColor, hasRings, mixColor, shadeColor, skinPalette, starColor } from "./system-look";

function makeBody(archetype: PlanetaryArchetype | "gas_giant", extra: Partial<CelestialBody> = {}): CelestialBody {
  const planet = {
    kind: "planet",
    parentSeed: null,
    seed: "s/0",
    i: 0,
    orbit: 1,
    eccentricity: 0.01,
    minorAxis: 1,
    insolation: 1,
    rmin: 0.9,
    rmax: 1.1,
    type: "rocky",
    radius: 6371,
    density: 5.5,
    hydrographics: 50,
    atmosphere: "Breathable",
    color: "#336699",
    orbits: [],
    moons: [],
    moonHI: [],
    HI: 1,
    description: "earthlike",
    g: "1.00",
    albedo: 0.2,
    tempC: "10.0",
    temp: "temperate"
  } as Planet;
  return {
    id: "planet-0",
    name: "Test I",
    kind: "planet",
    parentId: null,
    archetype,
    astro: planet,
    orbit: { semiMajorAxisAU: 1, eccentricity: 0.01, angleRad: 0, periodDays: 300 },
    colonizable: archetype !== "gas_giant",
    materialized: false,
    ...extra
  };
}

describe("system-look", () => {
  it("maps an archetype to its painter palette", () => {
    expect(skinPalette("lunar")).toBe("grey");
    expect(skinPalette("martian")).toBe("arid");
    expect(skinPalette("icy_moon")).toBe("frozen");
    expect(skinPalette("titan")).toBe("alien");
    expect(skinPalette("volcanic")).toBe("volcanic");
  });

  it("gives every body a distinct placeholder colour", () => {
    expect(bodySwatchColor(makeBody("terran"))).toBe("#336699");
    expect(bodySwatchColor(makeBody("lunar"))).not.toBe(bodySwatchColor(makeBody("martian")));
    expect(bodySwatchColor(makeBody("gas_giant"))).toBe("#7f9fc4");

    const arrayColor = makeBody("terran");
    (arrayColor.astro as Planet).color = ["#112233", "#445566"];
    expect(bodySwatchColor(arrayColor)).toBe("#3a75a4");
  });

  it("rings giants, Saturn, and every second planet", () => {
    expect(hasRings(makeBody("gas_giant", { id: "planet-1" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "planet-2" }))).toBe(false);
    expect(hasRings(makeBody("lunar", { id: "planet-3" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "saturn" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "planet-0", kind: "moon" }))).toBe(false);
  });

  it("shades and blends hex colours for disc art", () => {
    expect(shadeColor("#808080", 0.5)).toBe("#c0c0c0"); // halfway to white
    expect(shadeColor("#808080", -0.5)).toBe("#404040"); // halfway to black
    expect(shadeColor("#f00", 1)).toBe("#ffffff"); // short form expands
    expect(shadeColor("not-a-color", 0.5)).toBe("not-a-color"); // passthrough
    expect(mixColor("#000000", "#ffffff", 0.25)).toBe("#404040");
    expect(mixColor("#112233", "#ffffff", 0)).toBe("#112233");
  });

  it("labels a Neptune-like body as an ice giant", () => {
    const neptune = makeBody("martian");
    (neptune.astro as Planet).subtype = "Neptune-like";
    expect(archetypeLabel(neptune)).toBe("Ice giant");
    expect(archetypeLabel(makeBody("lunar"))).toBe("Lunar");
  });

  it("takes the star's colour from its spectral class", () => {
    expect(starColor("M")).toBe("rgb(255,64,0)");
    expect(starColor(undefined)).toBe(starColor("G"));
  });
});
