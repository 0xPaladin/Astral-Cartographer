import { describe, expect, it } from "vitest";
import "@/model/globals";
import { createDefaultVessel } from "@/model/astral/sector-vessels";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { CelestialBody } from "@/model/system/solar-system";
import { addDevelopment, removeDevelopment, updateDevelopment } from "@/model/system/system-developments";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import type { PlanetaryArchetype } from "@/types/planetary";
import { createDefaultOrogenSpec } from "../orogen-spec";
import {
  addModelBelt,
  addModelMoon,
  addModelPlanet,
  addModelStructure,
  adoptSystem,
  isLandable,
  persistedSystemOverrides,
  removeModelBelt,
  removeModelBody,
  removeModelStructure,
  restoreProceduralBelts,
  surfaceForBody,
  syncModelDockedVessels,
  updateModelBelt,
  updateModelBodyArchetype,
  updateModelBodyRegion,
  updateModelOrbit,
  updateModelOrganizations,
  updateModelPortals,
  updateModelRegionPopulation,
  updateModelRegionPopulationShares,
  updateModelRoutes,
  updateModelSociety,
  updateModelStructure,
  updateModelSystemCultures,
  updateModelSystemPolities,
  updateModelSystemPopulationShares,
  updateModelSystemPopulations,
  updateModelSystemPopulationTotal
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
    expect(model.society?.bodies[model.society.cradleBodyId]?.role).toBe("cradle");

    const romantic = updateModelSociety(model, { cultureRegime: "swordAndPlanet" });
    expect(romantic.society?.regime).toBe("swordAndPlanet");
    expect(romantic.society?.settingId).toBe("swordAndPlanet");
    expect(romantic.society?.habitabilityBoost).toBe(true);
    const boosted = romantic.bodies.filter(body => isLandable(body) && body.astro.HI <= 2);
    expect(boosted.length).toBeGreaterThanOrEqual(
      model.bodies.filter(body => isLandable(body) && body.astro.HI <= 2).length
    );
  });

  it("carries the sector profile and policy through adoption and society rebuilds", () => {
    const profile: StatProfile = {
      people: 1000,
      development: 60,
      stability: 0.7,
      prosperity: 0.6,
      product: 10_000,
      productPerPerson: 10,
      taxBurden: 0.1,
      corruption: 5,
      authority: "sector",
      measured: true
    };
    const policy: PolityPolicy = {
      form: "Republic",
      salesTax: 0.1,
      pollTax: 2,
      marketFee: 5,
      budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 5 },
      corruption: 5,
      stabilityAdjustments: [],
      tariffs: [],
      treasury: 500
    };
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysStats-1") };
    const model = adoptSystem(homeworld, { sectorProfile: profile, sectorPolicy: policy });
    expect(model.sectorProfile).toEqual(profile);
    expect(model.sectorPolicy).toEqual(policy);
    expect(model.society?.profile).toEqual(profile);
    expect(model.society?.policy).toEqual(policy);

    const rebuilt = updateModelSociety(model, { cultureRegime: "nearFuture" });
    expect(rebuilt.sectorProfile).toEqual(profile);
    expect(rebuilt.sectorPolicy).toEqual(policy);
    expect(rebuilt.society?.profile).toEqual(profile);
    expect(rebuilt.society?.policy).toEqual(policy);
  });

  it("keeps deterministic region maps out of overrides but reports their counts", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("RegionOverride-1") };
    const model = adoptSystem(homeworld);
    const bodyId = model.homeworldId;
    const body = model.society!.bodies[bodyId]!;
    expect(body.regionMap).toBeTruthy();
    expect(body.detail).toBe("standard");
    expect(body.producedBurgs).toBe(body.regionMap!.burgs.length);

    const next = updateModelSystemCultures(model, model.society!.cultures);
    const override = next.societyOverride?.bodies[bodyId];
    if (!override) throw new Error("expected a locked body override");
    expect(override.regionMap).toBeUndefined();
    expect(override.detail).toBe(body.detail);
    expect(override.requestedBurgs).toBe(body.requestedBurgs);
    expect(override.producedBurgs).toBe(body.producedBurgs);

    const rebuilt = updateModelSociety(next, { cultureRegime: "nearFuture" });
    expect(rebuilt.society?.bodies[bodyId]?.regionMap).toBeTruthy();
    expect(rebuilt.society?.bodies[bodyId]?.detail).toBe("standard");
  });

  it("promotes, regenerates and edits one world's RegionMap with persistence", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("RegionAuthoring-1") };
    const model = adoptSystem(homeworld);
    const bodyId = model.homeworldId;
    const original = model.society!.bodies[bodyId]!;
    expect(original.regionMap).toBeTruthy();

    const promoted = updateModelBodyRegion(model, bodyId, { authored: true });
    expect(promoted.society!.bodies[bodyId]!.regionMapAuthored).toBe(true);
    expect(promoted.societyOverride?.bodies[bodyId]?.regionMap).toEqual(original.regionMap);

    const regenerated = updateModelBodyRegion(promoted, bodyId, { detail: "authored", burgs: 5 });
    const body = regenerated.society!.bodies[bodyId]!;
    expect(body.detail).toBe("authored");
    expect(body.regionMap!.burgs.length).toBeLessThanOrEqual(5);
    expect(regenerated.societyOverride?.bodies[bodyId]?.regionMap).toEqual(body.regionMap);

    const edited = structuredClone(body.regionMap!);
    edited.regions[0]!.cultureId = body.cultures[0]!.cultureId;
    const result = updateModelBodyRegion(regenerated, bodyId, { regionMap: edited });
    expect(result.society!.bodies[bodyId]!.regionMap!.regions[0]!.cultureId).toBe(body.cultures[0]!.cultureId);
    const persisted = result.societyOverride?.bodies[bodyId]?.regionMap;
    expect(persisted?.regions[0]?.cultureId).toBe(body.cultures[0]!.cultureId);
    expect(persistedSystemOverrides(result).societyOverride?.bodies[bodyId]?.regionMap?.regions[0]?.cultureId).toBe(
      body.cultures[0]!.cultureId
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

  it("adds, updates, tombstones, and restores belts while cascading anchored structures", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysBelts-1") };
    const base = adoptSystem(homeworld, { forceHabitable: true, planetCount: 5 });

    const withCustom = addModelBelt(base, {
      name: "Trojan Ring",
      innerAU: 4.5,
      outerAU: 4.2,
      composition: "icy",
      density: "sparse"
    });
    const customBelt = withCustom.belts.find(b => b.name === "Trojan Ring")!;
    expect(customBelt).toBeTruthy();
    expect(customBelt.innerAU).toBe(4.5);
    expect(customBelt.outerAU).toBeGreaterThan(customBelt.innerAU);
    expect(customBelt.lock).toBe(true);

    const edited = updateModelBelt(withCustom, customBelt.id, {
      name: "Outer Ice Ring",
      composition: "metallic",
      density: "dense"
    });
    expect(edited.belts.find(b => b.id === customBelt.id)?.name).toBe("Outer Ice Ring");
    expect(edited.belts.find(b => b.id === customBelt.id)?.composition).toBe("metallic");

    const withStation = addModelStructure(edited, {
      kind: "station",
      name: "Ring Mining Hub",
      anchor: { type: "belt", beltId: customBelt.id }
    });
    expect(withStation.structures).toHaveLength(1);

    const removed = removeModelBelt(withStation, customBelt.id);
    expect(removed.belts.some(b => b.id === customBelt.id)).toBe(false);
    expect(removed.structures).toHaveLength(0);

    // Procedural belt tombstone & restore (if the seed rolled one; otherwise inject via beltOverrides test)
    const procBelt = removed.belts[0];
    if (procBelt) {
      const tombstoned = removeModelBelt(removed, procBelt.id);
      expect(tombstoned.belts.some(b => b.id === procBelt.id)).toBe(false);
      expect(tombstoned.beltOverrides?.[procBelt.id]?.removed).toBe(true);
      expect(tombstoned.beltOverrides?.[procBelt.id]?.lock).toBe(true);
      const restored = restoreProceduralBelts(tombstoned);
      expect(restored.belts.some(b => b.id === procBelt.id)).toBe(true);
    }
  });

  it("adds, updates, removes, and persists locked non-planetoid structures across society updates", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysStructs-1") };
    const base = adoptSystem(homeworld, { forceHabitable: true, planetCount: 4, cultureRegime: "nearFuture" });

    const withOrbital = addModelStructure(base, {
      kind: "orbital",
      name: "Vavatch",
      anchor: { type: "star", orbitAU: 1.05 },
      lock: true
    });
    const withDyson = addModelStructure(withOrbital, {
      kind: "dyson",
      name: "Inner Swarm",
      anchor: { type: "star", orbitAU: 0.3 },
      lock: false
    });
    expect(withDyson.structures).toHaveLength(2);

    const orbitalId = withDyson.structures[0]!.id;
    const dysonId = withDyson.structures[1]!.id;

    const updated = updateModelStructure(withDyson, dysonId, {
      completionPct: 140,
      status: "construction"
    });
    const dyson = updated.structures.find(s => s.id === dysonId);
    expect(dyson?.kind === "dyson" && dyson.completionPct).toBe(100);
    expect(dyson?.status).toBe("construction");

    // Portals can connect planets and structures; removing the structure prunes the portal & manual route
    const withPortal = updateModelPortals(updated, [
      { id: "p-struct", fromBodyId: base.homeworldId, toBodyId: orbitalId, lock: true }
    ]);
    const withRoute = updateModelRoutes(withPortal, [
      {
        id: "r-struct",
        fromBodyId: base.homeworldId,
        toBodyId: orbitalId,
        kind: "trunk",
        deltaVMs: 1200,
        transferDays: 90,
        synodicDays: 400
      }
    ]);
    expect(withRoute.portals).toHaveLength(1);
    expect(withRoute.routes).toHaveLength(1);

    // Society updates keep both structures and portals intact
    const resocietied = updateModelSociety(withRoute, { cultureRegime: "swordAndPlanet" });
    expect(resocietied.structures).toHaveLength(2);
    expect(resocietied.portals).toHaveLength(1);

    // Only locked structures are persisted
    const persisted = persistedSystemOverrides(resocietied);
    expect(persisted.structures?.map(s => s.id)).toEqual([orbitalId]);

    const pruned = removeModelStructure(withRoute, orbitalId);
    expect(pruned.structures.map(s => s.id)).toEqual([dysonId]);
    expect(pruned.portals).toEqual([]);
    expect(pruned.routesOverride).toEqual([]);

    // Body-anchored structures drop if their host planet vanishes on re-adoption
    const anchored = addModelStructure(base, {
      kind: "station",
      name: "Outer Bastion",
      anchor: { type: "body", parentId: "planet-3", zone: "high" }
    });
    expect(anchored.structures).toHaveLength(1);
    const shrunk = adoptSystem(homeworld, {
      forceHabitable: false,
      planetCount: 1,
      structures: anchored.structures
    });
    expect(shrunk.structures).toEqual([]);
  });

  it("assigns claims to structures, updates routes, propagates cultures, and persists locked holdings", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysStructSoc-1") };
    const base = adoptSystem(homeworld, { forceHabitable: true, planetCount: 4, cultureRegime: "nearFuture" });
    const withOrbital = addModelStructure(base, {
      kind: "orbital",
      name: "Chiark",
      anchor: { type: "star", orbitAU: 1.35 },
      lock: true
    });
    const orbitalId = withOrbital.structures[0]!.id;
    const cult = withOrbital.society!.cultures[0]!;

    const claimed = updateModelSystemPolities(withOrbital, {
      structures: {
        [orbitalId]: {
          structureId: orbitalId,
          role: "charter",
          cultures: [],
          polities: [
            {
              id: "pol-chiark",
              name: "Chiark Freehold",
              kind: "freehold",
              cultureId: cult.id,
              originBodyId: base.homeworldId,
              share: 0.8,
              color: cult.color,
              lock: true
            }
          ],
          summary: ""
        }
      }
    });

    const soc = claimed.society!.structures[orbitalId]!;
    expect(soc.cultures).toHaveLength(1);
    expect(soc.summary).toContain("Chiark Freehold");
    expect(claimed.routes.some(r => r.fromBodyId === orbitalId || r.toBodyId === orbitalId)).toBe(true);

    // Propagate culture color changes into structure polities
    const recolored = updateModelSystemCultures(
      claimed,
      claimed.society!.cultures.map(c => (c.id === cult.id ? { ...c, color: "#123456" } : c))
    );
    expect(recolored.society!.structures[orbitalId]!.polities[0]!.color).toBe("#123456");

    // Locked structure polities survive persistedSystemOverrides
    const persisted = persistedSystemOverrides(recolored);
    expect(persisted.societyOverride?.structures?.[orbitalId]?.polities).toHaveLength(1);

    // Portals validate against all node IDs (structures + belts + bodies) and drop orphans
    const portaled = updateModelPortals(recolored, [
      { id: "p-ok", fromBodyId: base.homeworldId, toBodyId: orbitalId },
      { id: "p-bad", fromBodyId: base.homeworldId, toBodyId: "missing-node" }
    ]);
    expect(portaled.portals).toEqual([{ id: "p-ok", fromBodyId: base.homeworldId, toBodyId: orbitalId }]);
  });

  it("stores, persists and restores location-anchored developments", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysDevelopments-1") };
    const base = adoptSystem(homeworld, { forceHabitable: true, planetCount: 3 });
    const withStructure = addModelStructure(base, {
      kind: "station",
      name: "Highport",
      anchor: { type: "body", parentId: base.homeworldId, zone: "high" }
    });
    const structureId = withStructure.structures[0]!.id;
    const withBelt = addModelBelt(withStructure, { name: "Test Belt", innerAU: 1.5, outerAU: 1.8 });
    const beltId = withBelt.belts.find(belt => belt.name === "Test Belt")!.id;
    let model = addDevelopment(withBelt, {
      defId: "spaceport",
      anchor: { type: "structure", structureId }
    });
    model = addDevelopment(model, { defId: "mine", anchor: { type: "belt", beltId } });
    model = addDevelopment(model, {
      defId: "bastion",
      anchor: { type: "body", bodyId: base.homeworldId, zone: "high" }
    });
    model = addDevelopment(model, { defId: "shipyard", anchor: { type: "star", orbitAU: 1.1 } });
    model = addDevelopment(model, {
      defId: "drift",
      anchor: { type: "belt", beltId },
      lock: false
    });
    expect(model.developments).toHaveLength(5);

    const persisted = persistedSystemOverrides(model);
    expect(persisted.developments).toHaveLength(4);
    expect(persisted.developments?.some(development => development.defId === "drift")).toBe(false);

    const restored = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 3,
      structures: model.structures,
      developments: persisted.developments
    });
    expect(restored.developments).toHaveLength(4);
    expect(restored.developments.map(development => development.defId)).toEqual([
      "spaceport",
      "mine",
      "bastion",
      "shipyard"
    ]);

    const resocietied = updateModelSociety(restored, {});
    expect(resocietied.developments).toHaveLength(4);
  });

  it("adds, persists and restores authored planets and moons", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("CustomBodies-1") };
    const base = adoptSystem(homeworld);
    const planet = addModelPlanet(base);
    expect(planet.bodies.length).toBe(base.bodies.length + 1);
    const added = planet.bodies.at(-1)!;
    expect(added.kind).toBe("planet");
    expect(added.id.startsWith("custom-planet-")).toBe(true);
    expect(planet.customBodies?.some(body => body.id === added.id)).toBe(true);
    expect(persistedSystemOverrides(planet).customBodies?.some(body => body.id === added.id)).toBe(true);

    const withMoon = addModelMoon(planet, added.id);
    const moon = withMoon.bodies.at(-1)!;
    expect(moon.kind).toBe("moon");
    expect(moon.parentId).toBe(added.id);
    expect((withMoon.bodies.find(body => body.id === added.id)!.astro as Planet).moons.length).toBe(1);

    const restored = adoptSystem(homeworld, {
      systemSeed: withMoon.systemSeed,
      customBodies: persistedSystemOverrides(withMoon).customBodies
    });
    expect(restored.bodies.some(body => body.id === added.id)).toBe(true);
    expect(restored.bodies.some(body => body.id === moon.id)).toBe(true);
  });

  it("tombstones a removed procedural body and protects the homeworld", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("CustomBodies-2") };
    const base = adoptSystem(homeworld);
    const target = base.bodies.find(body => body.id !== base.homeworldId)!;
    const removed = removeModelBody(base, target.id);
    expect(removed.bodies.some(body => body.id === target.id)).toBe(false);
    expect(removed.bodyOverrides?.[target.id]?.removed).toBe(true);
    expect(persistedSystemOverrides(removed).bodyOverrides?.[target.id]?.removed).toBe(true);
    expect(removeModelBody(base, base.homeworldId)).toBe(base);
  });

  it("keeps population shares at 100% and recalculates every derived figure", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("Population-Shares-1") };
    const model = adoptSystem(homeworld, { systemPoints: 10, coreWorlds: "auto" });
    const society = model.society!;
    const populationOf = (next: typeof model) => {
      const current = next.society!;
      return (
        Object.values(current.bodies).reduce((sum, body) => sum + (body.population ?? 0), 0) +
        Object.values(current.belts).reduce((sum, belt) => sum + (belt.population ?? 0), 0) +
        Object.values(current.structures ?? {}).reduce((sum, structure) => sum + (structure.population ?? 0), 0)
      );
    };
    const sharesOf = (next: typeof model) => {
      const current = next.society!;
      return [
        ...Object.values(current.bodies).map(body => body.populationShare ?? 0),
        ...Object.values(current.belts).map(belt => belt.populationShare ?? 0),
        ...Object.values(current.structures ?? {}).map(structure => structure.populationShare ?? 0)
      ];
    };

    expect(sharesOf(model).reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);
    expect(populationOf(model)).toBe(society.systemPopulation);

    const body = Object.values(society.bodies).find(entry => (entry.population ?? 0) > 0)!;
    const shared = updateModelSystemPopulationShares(model, {
      kind: "body",
      id: body.bodyId,
      share: 0.5
    });
    expect(shared.society!.bodies[body.bodyId]!.populationShare).toBeCloseTo(0.5, 6);
    expect(sharesOf(shared).reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);
    expect(populationOf(shared)).toBe(society.systemPopulation);

    const moved = updateModelSystemPopulationTotal(shared, 1_000_000);
    expect(moved.society!.systemPopulation).toBe(1_000_000);
    expect(populationOf(moved)).toBe(1_000_000);

    const regionBody = Object.values(moved.society!.bodies).find(entry => entry.regionMap?.regions.length)!;
    const region = regionBody.regionMap!.regions[0]!;
    const regionMoved = updateModelRegionPopulationShares(moved, regionBody.bodyId, region.id, 0.5);
    const nextBody = regionMoved.society!.bodies[regionBody.bodyId]!;
    expect(nextBody.regionMap!.regions[0]!.populationShare).toBeCloseTo(0.5, 6);
    expect(nextBody.regionMap!.regions.reduce((sum, entry) => sum + (entry.populationShare ?? 0), 0)).toBeCloseTo(1, 6);
    expect(nextBody.regionMap!.regions.reduce((sum, entry) => sum + entry.population, 0)).toBe(nextBody.population);
  });

  it("builds population bottom-up from region, belt and structure head counts for explicit cores", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("Population-Bottom-Up-1") };
    const model = adoptSystem(homeworld, { systemPoints: 10, coreWorlds: "one" });
    const society = model.society!;
    const body = Object.values(society.bodies).find(entry => entry.regionMap?.regions.length)!;
    const region = body.regionMap!.regions[0]!;

    const regionEdited = updateModelRegionPopulation(model, body.bodyId, region.id, 1_234_567);
    const nextBody = regionEdited.society!.bodies[body.bodyId]!;
    expect(nextBody.regionMap!.regions[0]!.population).toBe(1_234_567);
    expect(nextBody.population).toBe(nextBody.regionMap!.regions.reduce((sum, entry) => sum + entry.population, 0));
    expect(nextBody.regionMap!.regions.reduce((sum, entry) => sum + (entry.populationShare ?? 0), 0)).toBeCloseTo(1, 6);

    const withBelt = addModelBelt(regionEdited, {
      name: "Bottom-up Belt",
      innerAU: 2.2,
      outerAU: 3.4,
      composition: "metallic"
    });
    const belt = Object.values(withBelt.society!.belts).at(-1)!;
    const beltEdited = updateModelSystemPopulations(withBelt, { belts: { [belt.beltId]: 500_000 } });
    expect(beltEdited.society!.belts[belt.beltId]!.population).toBe(500_000);
    expect(beltEdited.society!.belts[belt.beltId]!.populationShare).toBeGreaterThan(0);

    const sum = (next: typeof model) => {
      const current = next.society!;
      return (
        Object.values(current.bodies).reduce((total, entry) => total + (entry.population ?? 0), 0) +
        Object.values(current.belts).reduce((total, entry) => total + (entry.population ?? 0), 0) +
        Object.values(current.structures ?? {}).reduce((total, entry) => total + (entry.population ?? 0), 0)
      );
    };
    expect(beltEdited.society!.systemPopulation).toBe(sum(beltEdited));

    expect(updateModelSystemPopulationShares(beltEdited, { kind: "body", id: body.bodyId, share: 0.5 })).toBe(
      beltEdited
    );
    expect(updateModelSystemPopulationTotal(beltEdited, 999_999)).toBe(beltEdited);
    expect(updateModelRegionPopulationShares(beltEdited, body.bodyId, region.id, 0.5)).toBe(beltEdited);

    const explicit = adoptSystem(homeworld, {
      systemPoints: 10,
      coreWorlds: "auto",
      cultureRegime: "nearFuture"
    });
    const explicitBody = Object.values(explicit.society!.bodies).find(entry => entry.regionMap?.regions.length)!;
    expect(updateModelSystemPopulationShares(explicit, { kind: "body", id: explicitBody.bodyId, share: 0.5 })).toBe(
      explicit
    );
  });

  it("projects docked vessels without writing them to persisted structure overrides", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysVesselProj-1") };
    const base = adoptSystem(homeworld, { forceHabitable: true, planetCount: 3, cultureRegime: "swordAndPlanet" });
    const docked = createDefaultVessel("worldship", {
      id: "vessel-p1",
      name: "Citadel Hull",
      location: { kind: "system", burgId: 1, anchor: { type: "body", parentId: base.homeworldId, zone: "high" } }
    });

    const synced = syncModelDockedVessels(base, [docked]);
    expect(synced.dockedVessels?.map(v => v.id)).toEqual(["vessel-p1"]);
    expect(synced.structures).toEqual([]);
    expect(synced.society?.offworld?.gateways["vessel-p1"]?.kind).toBe("vessel");

    const updatedSociety = updateModelSociety(synced, { cultureRegime: "nearFuture" });
    expect(updatedSociety.dockedVessels?.map(v => v.id)).toEqual(["vessel-p1"]);

    const persisted = persistedSystemOverrides(updatedSociety);
    expect(persisted.structures).toBeUndefined();
  });

  it("seeds hook+tag structures, preserves locked edits and removed tombstones on reopen, and skips Sol", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysHookStruct-1") };
    const seeded = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "fleet-anchorage",
      worldTags: ["abandoned-colony"]
    });
    expect(seeded.structures.map(s => s.id)).toEqual([
      "hook-struct-1",
      "hook-struct-2",
      "tag-struct-abandoned-colony-1"
    ]);
    expect(seeded.structures.every(s => s.lock === false)).toBe(true);

    // Society updates keep unlocked generated stations intact
    const resocietied = updateModelSociety(seeded, { cultureRegime: "swordAndPlanet" });
    expect(resocietied.structures.map(s => s.id)).toEqual([
      "hook-struct-1",
      "hook-struct-2",
      "tag-struct-abandoned-colony-1"
    ]);

    // Lock one generated station and delete another -> persisted overrides hold locked + tombstone
    const customized = updateModelStructure(resocietied, "hook-struct-1", { name: "Highgate Bastion", lock: true });
    const tombstoned = removeModelStructure(customized, "hook-struct-2");
    expect(tombstoned.structures.map(s => s.id)).toEqual(["hook-struct-1", "tag-struct-abandoned-colony-1"]);

    const persisted = persistedSystemOverrides(tombstoned);
    expect(persisted.structures?.map(s => ({ id: s.id, lock: s.lock, removed: s.removed }))).toEqual([
      { id: "hook-struct-1", lock: true, removed: undefined },
      { id: "hook-struct-2", lock: true, removed: true }
    ]);

    // Reopen from persisted overrides: locked rename persists, deleted station stays dead, unlocked tag regenerates
    const reopened = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "fleet-anchorage",
      worldTags: ["abandoned-colony"],
      structures: persisted.structures
    });
    expect(reopened.structures.map(s => s.id)).toEqual(["hook-struct-1", "tag-struct-abandoned-colony-1"]);
    expect(reopened.structures.find(s => s.id === "hook-struct-1")?.name).toBe("Highgate Bastion");
    expect(persistedSystemOverrides(reopened).structures?.some(s => s.id === "hook-struct-2" && s.removed)).toBe(true);

    // Sol presets never receive hook/tag structures
    const sol = adoptSystem(homeworld, {
      isSolPreset: true,
      systemHook: "fleet-anchorage",
      worldTags: ["abandoned-colony"]
    });
    expect(sol.structures).toEqual([]);
  });

  it("seeds hook+tag developments, merges legacy flags, and persists locks & tombstones on reopen", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysHookDevs-1") };
    const seeded = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "holy-world",
      worldTags: ["alien-ruins"],
      legacyBurg: { port: 1 }
    });
    expect(seeded.developments.map(d => d.defId)).toContain("spaceport");
    expect(seeded.developments.map(d => d.defId)).toContain("temple");
    expect(seeded.developments.map(d => d.defId)).toContain("ruinSite");
    expect(seeded.developments.every(d => d.source === "generated" && d.lock === false)).toBe(true);

    // Lock one generated development and tombstone another
    const lockedOne = updateDevelopment(seeded, "hook-dev-1", { name: "Grand Cathedral", lock: true });
    const tombstoned = removeDevelopment(lockedOne, "tag-dev-alien-ruins-1");

    const persisted = persistedSystemOverrides(tombstoned);
    expect(persisted.developments?.find(d => d.id === "hook-dev-1")).toMatchObject({
      name: "Grand Cathedral",
      lock: true
    });
    expect(persisted.developments?.find(d => d.id === "tag-dev-alien-ruins-1")).toMatchObject({
      removed: true
    });

    // Reopen merges persisted locks + tombstones with freshly generated hook/tag/legacy seeds
    const reopened = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "holy-world",
      worldTags: ["alien-ruins"],
      legacyBurg: { port: 1 },
      developments: persisted.developments
    });
    expect(reopened.developments.find(d => d.id === "hook-dev-1")?.name).toBe("Grand Cathedral");
    expect(reopened.developments.some(d => d.id === "tag-dev-alien-ruins-1")).toBe(false);
    expect(reopened.developments.some(d => d.id === "legacy-dev-port")).toBe(true);
    expect(
      persistedSystemOverrides(reopened).developments?.some(d => d.id === "tag-dev-alien-ruins-1" && d.removed)
    ).toBe(true);
  });

  it("seeds hook+tag organizations, preserves locked/removed overrides and sector splits, and supports reset", () => {
    const homeworld = { kind: "orogen" as const, spec: createDefaultOrogenSpec("SysHookOrgs-1") };
    const seeded = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"],
      sectorBurgId: 7,
      sectorFactions: [
        {
          i: 11,
          name: "Sector Trade Charter",
          type: "trade_league",
          category: "commercial",
          allegiance: "chartered",
          alignment: "neutral",
          color: "#22d3ee",
          icon: "⚖",
          culture: 1,
          foundedYear: 10,
          memberIds: [],
          values: [],
          expansionism: 1,
          expansionScope: "state",
          sovereignAmbition: false,
          scale: 100,
          hq: { cell: 1, burgId: 7, fortified: false, secrecy: 10, teams: [], buildings: [] },
          outposts: [],
          influence: 50,
          corruption: 10,
          stability: 80,
          treasury: 1000,
          stateRelations: {},
          factionRelations: {},
          agenda: null,
          seasonsActive: 0
        }
      ]
    });

    const orgs = seeded.organizations?.organizations ?? [];
    expect(orgs.some(o => o.id === "sys-org-hook-1")).toBe(true);
    expect(orgs.some(o => o.id === "sys-org-tag-relic-cultists-1")).toBe(true);
    expect(orgs.some(o => o.sectorFactionId === 11)).toBe(true);

    // Lock one edited generated org and mark the other tombstoned -> lockedOnly merge keeps both on reopen
    const modified = {
      ...seeded.organizations!,
      organizations: orgs.map(o =>
        o.id === "sys-org-hook-1"
          ? { ...o, name: "Crimson Corsairs", lock: true }
          : o.id === "sys-org-tag-relic-cultists-1"
            ? { ...o, removed: true, lock: true }
            : o
      )
    };
    const withOverride = updateModelOrganizations(seeded, modified);
    const persisted = persistedSystemOverrides(withOverride);
    expect(persisted.organizationsOverride?.organizations.map(o => o.id).sort()).toEqual([
      "sys-org-hook-1",
      "sys-org-tag-relic-cultists-1"
    ]);

    const reopened = adoptSystem(homeworld, {
      forceHabitable: true,
      planetCount: 4,
      cultureRegime: "nearFuture",
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"],
      organizationsOverride: persisted.organizationsOverride
    });
    const reopenedOrgs = reopened.organizations?.organizations ?? [];
    expect(reopenedOrgs.find(o => o.id === "sys-org-hook-1")?.name).toBe("Crimson Corsairs");
    expect(reopenedOrgs.find(o => o.id === "sys-org-tag-relic-cultists-1")?.removed).toBe(true);

    // Resetting unlocked orgs preserves locked edits and tombstones
    const reset = updateModelOrganizations(withOverride, null);
    expect(reset.organizations?.organizations.find(o => o.id === "sys-org-hook-1")?.name).toBe("Crimson Corsairs");
    expect(reset.organizations?.organizations.find(o => o.id === "sys-org-tag-relic-cultists-1")?.removed).toBe(true);
  });
});
