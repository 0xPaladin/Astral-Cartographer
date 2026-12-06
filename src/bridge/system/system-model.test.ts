import { describe, expect, it } from "vitest";
import "@/model/globals";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { createDefaultOrogenSpec } from "../orogen-spec";
import {
  adoptSystem,
  isLandable,
  surfaceForBody,
  updateModelBodyArchetype,
  updateModelOrbit,
  updateModelSociety
} from "./system-model";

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
    type: archetype === "gas_giant" ? "gas giant" : "rocky",
    radius: 6371,
    density: 5.5,
    hydrographics: 50,
    atmosphere: "Breathable",
    color: "#333",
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

describe("system-model", () => {
  it("adopts a system around the active planet and pins it as the homeworld", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysModel-1") };
    const model = adoptSystem(homeworld);

    expect(model.systemSeed).toBe("SysModel-1");
    expect(model.bodies.length).toBeGreaterThan(0);
    expect(model.homeworldId).toBeTruthy();
    expect(model.homeworldSurface).toBe(homeworld);

    const home = model.bodies.find(body => body.id === model.homeworldId)!;
    expect(surfaceForBody(model, home, "preview")).toBe(homeworld);
    expect(adoptSystem(homeworld).bodies.map(body => body.id)).toEqual(model.bodies.map(body => body.id));
  });

  it("opens a terran sibling with its own Orogen spec and a hostile one with a skin", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysModel-2") };
    const model = { ...adoptSystem(homeworld), homeworldId: "planet-9" };

    const terran = makeBody("terran", { id: "planet-1" });
    const surface = surfaceForBody(model, terran, "preview");
    expect(surface?.kind).toBe("orogen");
    if (surface?.kind === "orogen") expect(surface.spec.seed).toBe("SysModel-2/planet-1");

    const lunar = makeBody("lunar", { id: "planet-2" });
    const skin = surfaceForBody(model, lunar, "preview");
    expect(skin?.kind).toBe("skin");
    if (skin?.kind === "skin") expect(skin.spec.archetype).toBe("lunar");

    const terraformed = surfaceForBody(model, lunar, "preview", "terraform");
    expect(terraformed?.kind).toBe("orogen");
    if (terraformed?.kind === "orogen") expect(terraformed.spec.seed).toContain("/terraformed");
  });

  it("never opens a gas giant or a Neptune-like body, even though the catalog calls it rocky", () => {
    const giant = makeBody("gas_giant");
    expect(isLandable(giant)).toBe(false);
    expect(
      surfaceForBody(adoptSystem({ kind: "orogen", spec: createDefaultOrogenSpec("g") }), giant, "preview")
    ).toBeNull();

    const neptune = makeBody("martian");
    (neptune.astro as Planet).subtype = "Neptune-like";
    const model = adoptSystem({ kind: "orogen", spec: createDefaultOrogenSpec("n") });
    expect(isLandable(neptune)).toBe(false);
    expect(surfaceForBody(model, neptune, "preview")).toBeNull();
  });

  it("supports forceHabitable=false, planetCount, orbitScale, orbit overrides, and planet type overrides", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysOpts-1") };
    const model = adoptSystem(homeworld, {
      forceHabitable: false,
      planetCount: 4,
      orbitScale: 1.5
    });
    expect(model.bodies.filter(b => b.kind === "planet")).toHaveLength(4);
    expect(model.forceHabitable).toBe(false);
    expect(model.planetCount).toBe(4);
    expect(model.orbitScale).toBe(1.5);

    const moved = updateModelOrbit(model, "planet-0", 2.5);
    const movedPlanet = moved.bodies.find(b => b.id === "planet-0")!;
    expect(movedPlanet.orbit.semiMajorAxisAU).toBe(2.5);
    expect(moved.orbitOverrides?.["planet-0"]).toBe(2.5);

    const retyped = updateModelBodyArchetype(moved, moved.homeworldId, "martian");
    const home = retyped.bodies.find(b => b.id === retyped.homeworldId)!;
    expect(home.archetype).toBe("martian");
    const overriddenSurface = surfaceForBody(retyped, home, "preview");
    expect(overriddenSurface?.kind).toBe("skin");
    if (overriddenSurface?.kind === "skin") expect(overriddenSurface.spec.archetype).toBe("martian");

    const zero = adoptSystem(homeworld, { forceHabitable: false, planetCount: 0 });
    expect(zero.bodies).toHaveLength(0);
    expect(zero.homeworldId).toBe("");
  });

  it("attaches SystemSociety and rebuilds effective bodies when switching culture regime", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysSociety-1") };
    const model = adoptSystem(homeworld, { cultureRegime: "nearFuture" });
    expect(model.society?.regime).toBe("nearFuture");
    expect(model.society?.settingId).toBe("nearFuture");
    expect(model.society?.bodies[model.homeworldId]?.role).toBe("cradle");

    const romantic = updateModelSociety(model, { cultureRegime: "swordAndPlanet" });
    expect(romantic.society?.regime).toBe("swordAndPlanet");
    expect(romantic.society?.settingId).toBe("swordAndPlanet");
    expect(romantic.society?.habitabilityBoost).toBe(true);
    const boosted = romantic.bodies.filter(body => isLandable(body) && body.astro.HI <= 2);
    expect(boosted.length).toBeGreaterThanOrEqual(
      model.bodies.filter(body => isLandable(body) && body.astro.HI <= 2).length
    );
  });

  it("derives delta-V lanes over the settled planets and rebuilds them with the society", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysRoutes-1") };
    const model = adoptSystem(homeworld, { cultureRegime: "nearFuture" });
    const settled = (candidate: typeof model) =>
      new Set(
        candidate.bodies
          .filter(body => body.kind === "planet" && (candidate.society?.bodies[body.id]?.polities.length ?? 0) > 0)
          .map(body => body.id)
      );

    expect(model.routes.every(route => settled(model).has(route.fromBodyId))).toBe(true);
    expect(model.routes.every(route => settled(model).has(route.toBodyId))).toBe(true);
    expect(model.routes.every(route => route.deltaVMs > 0)).toBe(true);

    const rebuilt = updateModelSociety(model, { societySeed: "SysRoutes-1b" });
    expect(rebuilt.routes.length).toBeGreaterThan(0);
    for (const route of rebuilt.routes) {
      expect(settled(rebuilt).has(route.fromBodyId)).toBe(true);
      expect(settled(rebuilt).has(route.toBodyId)).toBe(true);
    }
  });

  it("keeps hand-placed portals whose worlds exist and drops the orphans", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysPortals-1") };
    const model = adoptSystem(homeworld, { forceHabitable: true, planetCount: 4 });
    const ids = model.bodies.filter(body => body.kind === "planet").map(body => body.id);
    const portals = [
      { id: "portal-ok", fromBodyId: ids[0]!, toBodyId: ids[1]! },
      { id: "portal-self", fromBodyId: ids[0]!, toBodyId: ids[0]! },
      { id: "portal-orphan", fromBodyId: ids[0]!, toBodyId: "planet-99" }
    ];
    const next = adoptSystem(homeworld, { forceHabitable: true, planetCount: 4, portals });
    expect(next.portals).toEqual([{ id: "portal-ok", fromBodyId: ids[0]!, toBodyId: ids[1]! }]);

    const shrunk = adoptSystem(homeworld, { forceHabitable: true, planetCount: 1, portals });
    expect(shrunk.portals).toEqual([]);
  });
});
