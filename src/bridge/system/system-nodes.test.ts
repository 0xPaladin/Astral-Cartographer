import { describe, expect, it } from "vitest";
import { createDefaultVessel } from "@/model/astral/sector-vessels";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import { createDefaultStructure } from "@/model/system/system-structures";
import { getSystemNode, knownNodeIds, listSystemNodes, resolveNodeOrbitAU } from "./system-nodes";

const planetAstro = { kind: "planet", subtype: "terran", radius: 6371 } as Planet;
const giantAstro = { kind: "planet", subtype: "gas giant", radius: 70000 } as Planet;
const moonAstro = { kind: "moon", radius: 1737 } as Planet["moons"][number];

const bodies: CelestialBody[] = [
  {
    id: "planet-0",
    name: "Terra",
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: planetAstro,
    orbit: { semiMajorAxisAU: 1, eccentricity: 0.01, angleRad: 0, periodDays: 365 },
    colonizable: true,
    materialized: false
  },
  {
    id: "planet-1",
    name: "Jove",
    kind: "planet",
    parentId: null,
    archetype: "gas_giant",
    astro: giantAstro,
    orbit: { semiMajorAxisAU: 5.2, eccentricity: 0.04, angleRad: 0, periodDays: 4330 },
    colonizable: false,
    materialized: false
  },
  {
    id: "planet-1-moon-0",
    name: "Io",
    kind: "moon",
    parentId: "planet-1",
    archetype: "volcanic",
    astro: moonAstro,
    orbit: { semiMajorAxisAU: 6, eccentricity: 0.01, angleRad: 0, periodDays: 1.8 },
    colonizable: true,
    materialized: false
  }
];

const belts: Belt[] = [{ id: "belt-0", name: "Main Belt", innerAU: 2.2, outerAU: 3.4, composition: "metallic" }];

const structures = [
  createDefaultStructure("station", {
    id: "struct-1",
    name: "Io Foundry",
    anchor: { type: "body", parentId: "planet-1-moon-0", zone: "low" }
  }),
  createDefaultStructure("station", {
    id: "struct-2",
    name: "Ceres Depot",
    anchor: { type: "belt", beltId: "belt-0" }
  }),
  createDefaultStructure("orbital", {
    id: "struct-3",
    name: "Chiark Orbital",
    anchor: { type: "star", orbitAU: 1.15 }
  }),
  createDefaultStructure("dyson", {
    id: "struct-4",
    name: "Sol Swarm",
    anchor: { type: "star", orbitAU: 0.4 }
  })
];

describe("system-nodes", () => {
  it("resolves heliocentric AU for planets, moons, belts, and all structure anchor types", () => {
    const source = { bodies, belts, structures };

    expect(resolveNodeOrbitAU(source, "planet-0")).toBe(1);
    expect(resolveNodeOrbitAU(source, "planet-1-moon-0")).toBe(5.2);
    expect(resolveNodeOrbitAU(source, "belt-0")).toBe(2.8);
    expect(resolveNodeOrbitAU(source, "struct-1")).toBe(5.2);
    expect(resolveNodeOrbitAU(source, "struct-2")).toBe(2.8);
    expect(resolveNodeOrbitAU(source, "struct-3")).toBe(1.15);
    expect(resolveNodeOrbitAU(source, "struct-4")).toBe(0.4);
    expect(resolveNodeOrbitAU(source, "missing")).toBeNull();
  });

  it("lists unified nodes with claimable/routeable flags and known IDs", () => {
    const nodes = listSystemNodes({ bodies, belts, structures });
    expect(nodes).toHaveLength(8);
    expect(getSystemNode({ bodies, belts, structures }, "planet-1")?.claimable).toBe(false);
    expect(getSystemNode({ bodies, belts, structures }, "belt-0")?.claimable).toBe(true);
    expect(getSystemNode({ bodies, belts, structures }, "struct-3")?.nodeKind).toBe("orbital");
    expect(getSystemNode({ bodies, belts, structures }, "struct-1")?.parentId).toBe("planet-1-moon-0");

    const ids = knownNodeIds({ bodies, belts, structures });
    expect(ids.has("belt-0")).toBe(true);
    expect(ids.has("struct-4")).toBe(true);
    expect(ids.has("planet-99")).toBe(false);
  });

  it("projects docked megaships into node list, orbit lookup, and known IDs", () => {
    const dockedVessels = [
      createDefaultVessel("worldship", {
        id: "vessel-1",
        name: "Far Wanderer",
        location: { kind: "system", burgId: 1, anchor: { type: "star", orbitAU: 1.8 } }
      }),
      createDefaultVessel("foundry", {
        id: "vessel-2",
        name: "Deep Transit",
        location: { kind: "sector", x: 100, y: 200 }
      })
    ];
    const source = { bodies, belts, structures, dockedVessels };
    expect(resolveNodeOrbitAU(source, "vessel-1")).toBe(1.8);
    expect(resolveNodeOrbitAU(source, "vessel-2")).toBeNull();

    const vesselNode = getSystemNode(source, "vessel-1");
    expect(vesselNode?.nodeKind).toBe("megaship");
    expect(vesselNode?.claimable).toBe(false);
    expect(vesselNode?.routeable).toBe(true);

    const ids = knownNodeIds(source);
    expect(ids.has("vessel-1")).toBe(true);
    expect(ids.has("vessel-2")).toBe(false);
  });
});
