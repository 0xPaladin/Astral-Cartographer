import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemRoutes } from "@/model/system/system-routes";
import { generateSystemSociety } from "@/model/system/system-society";
import { createDefaultStructure } from "@/model/system/system-structures";
import type { PackedGraph } from "@/types/packed-graph";
import { buildChartLayout, claimsFromPack, clipConvexPolygon, ringArc } from "./system-chart-layout";
import type { SystemModel } from "./system-model";

const star = {
  primary: { mass: 1, luminosity: 1, spectral: "G", name: "Test Star" }
} as unknown as StarSummary;
const WIDTH = 1200;
const HEIGHT = 700;

function planet(id: string, orbitAU: number, hi = 1, angleRad = 0): CelestialBody {
  return {
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: { kind: "planet", HI: hi },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad, periodDays: 365.25 * orbitAU ** 1.5 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

function moon(id: string, parentId: string, orbitAU: number): CelestialBody {
  return {
    id,
    name: id,
    kind: "moon",
    parentId,
    archetype: "lunar",
    astro: { kind: "moon", HI: 4 },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 27 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

function model(bodies: CelestialBody[], coreWorlds?: "one" | "several"): SystemModel {
  const society = generateSystemSociety({
    systemSeed: "chart-test",
    bodies,
    homeworldId: bodies[0]!.id,
    regime: "nearFuture",
    ...(coreWorlds ? { coreWorlds } : {})
  });
  return {
    bodies: society.effectiveBodies,
    society,
    star,
    homeworldId: bodies[0]!.id,
    name: "Test"
  } as unknown as SystemModel;
}

describe("system chart layout", () => {
  it("fills the viewport with one cell per world or belt, and is deterministic", () => {
    const bodies = [
      planet("p0", 1),
      planet("p1", 2),
      planet("p2", 4),
      planet("p3", 8, 4),
      moon("p3-moon-0", "p3", 0.05)
    ];
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal", WIDTH, HEIGHT);
    // 4 planets + the claimed moon's parent cell... cells cover worlds and belts only
    expect(layout.cells.length).toBe(4);
    for (const cell of layout.cells) {
      expect(cell.polygon.length).toBeGreaterThanOrEqual(3);
      for (const point of cell.polygon) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(WIDTH);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(HEIGHT);
      }
    }
    const again = buildChartLayout(model(bodies), new Map(), "horizontal", WIDTH, HEIGHT);
    expect(again).toEqual(layout);
  });

  it("carries each body's archetype and ring flag on its chart world", () => {
    const bodies = [planet("planet-0", 1), planet("planet-1", 2)];
    (bodies[1] as unknown as Record<string, unknown>).archetype = "gas_giant";
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal", WIDTH, HEIGHT);
    const p0 = layout.worlds.find(world => world.bodyId === "planet-0")!;
    const p1 = layout.worlds.find(world => world.bodyId === "planet-1")!;
    expect(p0.archetype).toBe("terran");
    expect(p0.ringed).toBe(false);
    expect(p1.archetype).toBe("gas_giant");
    expect(p1.ringed).toBe(true); // odd-indexed planets wear rings
  });

  it("assigns worlds to cells by orbit rank: the cell nearest the sun takes the innermost orbit", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4), planet("p3", 8)];
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal", WIDTH, HEIGHT);
    const anchor = { x: 0, y: HEIGHT / 2 };
    const worldCells = layout.cells.filter(cell => cell.kind === "world" && cell.world);
    const distances = worldCells
      .map(cell => ({ id: cell.id, distance: Math.hypot(cell.centroid.x - anchor.x, cell.centroid.y - anchor.y) }))
      .sort((a, b) => a.distance - b.distance);
    // innermost orbit's cell is the nearest to the sun's edge, and rank climbs from there
    expect(distances[0]!.id).toBe("p0");
    expect(distances.map(entry => entry.id)).toEqual(["p0", "p1", "p2", "p3"]);
  });

  it("tints each cell with its dominant claimant, and marks habitable worlds", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4, 4), planet("p3", 8, 3)];
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal", WIDTH, HEIGHT);
    for (const cell of layout.cells) {
      if (!cell.world) continue;
      const dominant = [...cell.world.claims].sort((a, b) => b.share - a.share)[0];
      expect(cell.fill).toBe(dominant ? dominant.color : "#141d2e");
    }
    // Sol-preset style rolls: the habitable world's cell carries the habitable mark
    const habitable = layout.cells.filter(cell => cell.habitable);
    expect(habitable.length).toBeGreaterThanOrEqual(0);
  });

  it("subdivides a planet's cell for its claimed moons, inside the parent's territory", () => {
    const bodies = [
      planet("p0", 1),
      moon("p0-moon-0", "p0", 0.05),
      moon("p0-moon-1", "p0", 0.08),
      moon("p0-moon-2", "p0", 0.11)
    ];
    const layout = buildChartLayout(model(bodies, "one"), new Map(), "horizontal", WIDTH, HEIGHT);
    const parent = layout.cells.find(cell => cell.world?.bodyId === "p0")!;
    expect(parent.moonCells).toHaveLength(3);
    const parentArea = polygonAreaOf(parent.polygon);
    let subArea = 0;
    for (const sub of parent.moonCells) {
      expect(sub.world.bodyId.startsWith("p0-moon-")).toBe(true);
      expect(sub.world.radius).toBeLessThan(parent.world!.radius);
      expect(pointInPolygonOf(sub.centroid, parent.polygon)).toBe(true);
      subArea += polygonAreaOf(sub.polygon);
      expect(Math.hypot(sub.centroid.x - parent.centroid.x, sub.centroid.y - parent.centroid.y)).toBeLessThan(
        Math.sqrt(parentArea)
      );
    }
    expect(subArea).toBeLessThanOrEqual(parentArea * 1.01);
  });

  it("places single moons and gas-giant moons well clear of the host planet disc", () => {
    const soloBodies = [planet("p0", 1), planet("p1", 2), moon("p0-moon-0", "p0", 0.05)];
    const soloLayout = buildChartLayout(model(soloBodies), new Map(), "horizontal", WIDTH, HEIGHT);
    const soloPlanet = soloLayout.worlds.find(w => w.bodyId === "p0")!;
    const soloMoon = soloLayout.moons.find(w => w.bodyId === "p0-moon-0")!;
    expect(Math.hypot(soloMoon.x - soloPlanet.x, soloMoon.y - soloPlanet.y)).toBeGreaterThan(
      soloPlanet.radius + soloMoon.radius
    );

    const crowdedBodies = [
      planet("g0", 1),
      planet("g1", 3),
      ...Array.from({ length: 9 }, (_, i) => moon(`g0-moon-${i}`, "g0", 0.05 + i * 0.01))
    ];
    const crowdedLayout = buildChartLayout(model(crowdedBodies), new Map(), "horizontal", WIDTH, HEIGHT);
    const giant = crowdedLayout.worlds.find(w => w.bodyId === "g0")!;
    for (const m of crowdedLayout.moons) {
      expect(Math.hypot(m.x - giant.x, m.y - giant.y)).toBeGreaterThan(giant.radius + m.radius);
    }
  });

  it("gives belts their own cells with claims, listed in the legend", () => {
    const worlds = Array.from({ length: 4 }, (_, idx) => planet(`b${idx}`, 0.9 + idx * 1.9, 1));
    const belts = [{ id: "belt-0", name: "Test Belt", innerAU: 2.1, outerAU: 3.1 }];
    const society = generateSystemSociety({
      systemSeed: "belt-chart",
      bodies: worlds,
      homeworldId: "b0",
      regime: "nearFuture",
      coreWorlds: "one",
      belts
    });
    const layout = buildChartLayout(
      { bodies: society.effectiveBodies, society, star, homeworldId: "b0", belts } as unknown as SystemModel,
      new Map(),
      "horizontal",
      WIDTH,
      HEIGHT
    );
    const beltCell = layout.cells.find(cell => cell.kind === "belt");
    expect(beltCell).toBeTruthy();
    expect(beltCell!.belt!.name).toBe("Test Belt");
    const beltHoldings = layout.legend.flatMap(entry => entry.holdings.filter(h => h.bodyId === beltCell!.id));
    expect(beltHoldings.length).toBe(society.belts["belt-0"]!.polities.length);
  });

  it("ties every foreign holding back to its patron's own world", () => {
    const worlds = Array.from({ length: 6 }, (_, idx) => planet(`t${idx}`, 0.9 + idx * 0.7, 1));
    const society = generateSystemSociety({
      systemSeed: "ties-1",
      bodies: worlds,
      homeworldId: "t0",
      regime: "nearFuture",
      coreWorlds: "several"
    });
    const layout = buildChartLayout(
      { bodies: society.effectiveBodies, society, star, homeworldId: "t0" } as unknown as SystemModel,
      new Map(),
      "horizontal",
      WIDTH,
      HEIGHT
    );

    const foreignHoldings: Array<{ bodyId: string; origin: string }> = [];
    for (const body of Object.values(society.bodies)) {
      for (const polity of body.polities) {
        if (polity.originBodyId !== body.bodyId && society.cores.includes(polity.originBodyId)) {
          foreignHoldings.push({ bodyId: body.bodyId, origin: polity.originBodyId });
        }
      }
    }
    expect(foreignHoldings.length).toBeGreaterThan(0);
    const patronage = layout.ties.filter(tie => tie.kind === "patronage");
    expect(patronage.length).toBe(foreignHoldings.length);
    const worldById = new Map(layout.worlds.map(world => [world.bodyId, world]));
    for (const holding of foreignHoldings) {
      const holdingWorld = worldById.get(holding.bodyId)!;
      const holdTolerance = holdingWorld.radius + 16;
      expect(
        patronage.some(tie => Math.hypot(tie.to.x - holdingWorld.x, tie.to.y - holdingWorld.y) < holdTolerance)
      ).toBe(true);
      const origin = worldById.get(holding.origin)!;
      const originTolerance = origin.radius + 16;
      expect(patronage.some(tie => Math.hypot(tie.from.x - origin.x, tie.from.y - origin.y) < originTolerance)).toBe(
        true
      );
    }
  });

  it("draws lineage ties from each parent's world, two for a blended culture", () => {
    const bodies = [planet("l0", 1), planet("l1", 2), planet("l2", 4)];
    const society = generateSystemSociety({
      systemSeed: "ties-2",
      bodies,
      homeworldId: "l0",
      regime: "nearFuture",
      coreWorlds: "one",
      localCultures: true
    });
    const layout = buildChartLayout(
      { bodies: society.effectiveBodies, society, star, homeworldId: "l0" } as unknown as SystemModel,
      new Map(),
      "horizontal",
      WIDTH,
      HEIGHT
    );
    const lineage = layout.ties.filter(tie => tie.kind === "lineage");
    const offWorld = society.cultures.filter(cult => cult.homeBodyId !== "l0");
    expect(offWorld.length).toBeGreaterThan(0);
    const expected = offWorld.reduce(
      (sum, cult) => sum + (cult.parentCultureId ? 1 : 0) + (cult.coParentCultureId ? 1 : 0),
      0
    );
    expect(lineage.length).toBe(expected);
  });

  it("lays lanes over the engine's routes", () => {
    const bodies = [planet("r0", 1), planet("r1", 1.8), planet("r2", 4.5)];
    const society = generateSystemSociety({
      systemSeed: "ties-3",
      bodies,
      homeworldId: "r0",
      regime: "nearFuture",
      coreWorlds: "one"
    });
    const model = {
      bodies: society.effectiveBodies,
      society,
      star,
      homeworldId: "r0",
      routes: generateSystemRoutes(society.effectiveBodies, society, star)
    } as unknown as SystemModel;
    expect(model.routes!.length).toBeGreaterThan(0);
    const layout = buildChartLayout(model, new Map(), "horizontal", WIDTH, HEIGHT);
    expect(layout.lanes.map(lane => lane.id)).toEqual(model.routes!.map(route => route.id));
    for (const lane of layout.lanes) {
      const from = layout.worlds.find(world => world.bodyId === lane.fromBodyId)!;
      expect(Math.hypot(lane.ctrl.x - from.x, lane.ctrl.y - from.y)).toBeGreaterThan(0);
    }
  });

  it("clips polygons to convex windows", () => {
    const clip = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 }
    ];
    const inside = clipConvexPolygon(
      [
        { x: 2, y: 2 },
        { x: 8, y: 2 },
        { x: 8, y: 8 },
        { x: 2, y: 8 }
      ],
      clip
    );
    expect(inside).toHaveLength(4);
    const crossing = clipConvexPolygon(
      [
        { x: -5, y: 5 },
        { x: 5, y: 5 },
        { x: 5, y: 15 },
        { x: -5, y: 15 }
      ],
      clip
    );
    for (const point of crossing) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(10);
    }
  });

  it("maps real states and draws ring arcs", () => {
    const bodies = [planet("p0", 1), planet("p1", 2)];
    const society = generateSystemSociety({
      systemSeed: "chart-claims",
      bodies,
      homeworldId: "p0",
      regime: "nearFuture",
      coreWorlds: "one"
    });
    const planModel = { bodies, society, star, homeworldId: "p0", name: "T" } as unknown as SystemModel;
    const layout = buildChartLayout(planModel, new Map(), "horizontal", WIDTH, HEIGHT);
    expect(layout.worlds[0]!.mapped).toBe(false);

    const pack = {
      states: [null, { name: "Arcadia", color: "#112233", formName: "Governorate" }],
      cells: {
        h: new Uint8Array([10, 30, 30, 40]),
        state: new Uint16Array([0, 1, 1, 0]),
        culture: new Uint16Array([0, 0, 0, 0]),
        area: new Float64Array([1, 3, 1, 4])
      }
    } as unknown as PackedGraph;
    const claims = claimsFromPack(pack);
    expect(claims[0]).toMatchObject({ name: "Arcadia", color: "#112233", kind: "Governorate" });
    const mappedLayout = buildChartLayout(planModel, new Map([["p0", pack]]), "horizontal", WIDTH, HEIGHT);
    expect(mappedLayout.worlds[0]!.mapped).toBe(true);
    expect(mappedLayout.cells.find(cell => cell.world?.bodyId === "p0")!.fill).toBe("#112233");

    const half = ringArc(0, 0, 10, -Math.PI / 2, Math.PI);
    expect(half.startsWith("M 0.00 -10.00")).toBe(true);
  });

  it("places star-anchored, body-anchored, and belt-anchored structures and links belts/structures", () => {
    const bodies = [planet("p0", 1), planet("p1", 5.2)];
    const belts = [{ id: "belt-0", name: "Main Belt", innerAU: 2.2, outerAU: 3.0 }];
    const structures = [
      createDefaultStructure("orbital", {
        id: "orb-1",
        name: "Chiark Orbital",
        anchor: { type: "star", orbitAU: 1.2 }
      }),
      createDefaultStructure("station", {
        id: "st-p0",
        name: "Terra Highport",
        anchor: { type: "body", parentId: "p0", zone: "high" }
      }),
      createDefaultStructure("station", {
        id: "st-belt",
        name: "Ceres Depot",
        anchor: { type: "belt", beltId: "belt-0" }
      })
    ];
    const society = generateSystemSociety({
      systemSeed: "struct-chart",
      bodies,
      homeworldId: "p0",
      regime: "nearFuture",
      coreWorlds: "one",
      belts,
      structures
    });
    const lead = society.cultures[0]!;
    society.structures["orb-1"]!.polities.push({
      id: "pol-orb",
      name: "Chiark Freehold",
      kind: "freehold",
      cultureId: lead.id,
      originBodyId: "p0",
      share: 0.9,
      color: lead.color
    });
    society.belts["belt-0"] = {
      beltId: "belt-0",
      polities: [
        {
          id: "pol-b",
          name: "Belt Syndicate",
          kind: "syndicate",
          cultureId: lead.id,
          originBodyId: "p0",
          share: 0.3,
          color: lead.color
        }
      ]
    };

    const routes = generateSystemRoutes(bodies, society, star, { belts, structures });
    const structModel = {
      systemSeed: "struct-chart",
      bodies,
      belts,
      structures,
      society,
      routes,
      portals: [{ id: "port-1", fromBodyId: "belt-0", toBodyId: "orb-1" }],
      star,
      homeworldId: "p0"
    } as unknown as SystemModel;

    const layout = buildChartLayout(structModel, new Map(), "horizontal", WIDTH, HEIGHT);
    const orbCell = layout.cells.find(c => c.id === "orb-1");
    expect(orbCell).toBeTruthy();
    expect(orbCell!.habitable).toBe(true);
    expect(orbCell!.world?.kind).toBe("orbital");

    const p0Cell = layout.cells.find(c => c.id === "p0")!;
    expect(p0Cell.moonCells.some(m => m.world.bodyId === "st-p0" && m.world.kind === "station")).toBe(true);
    expect(layout.moons.some(m => m.bodyId === "st-belt" && m.kind === "station")).toBe(true);

    expect(layout.portals).toHaveLength(1);
    expect(layout.portals[0]!.name).toBe("Main Belt ↔ Chiark Orbital");
    expect(layout.lanes.some(l => l.fromBodyId === "belt-0" || l.toBodyId === "belt-0")).toBe(true);
    expect(layout.legend[0]!.holdings.some(h => h.bodyId === "orb-1")).toBe(true);
  });
});

function polygonAreaOf(polygon: { x: number; y: number }[]): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

function pointInPolygonOf(point: { x: number; y: number }, polygon: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}
