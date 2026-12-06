import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemRoutes } from "@/model/system/system-routes";
import { generateSystemSociety } from "@/model/system/system-society";
import type { PackedGraph } from "@/types/packed-graph";
import {
  buildChartLayout,
  chartAngle,
  chartOrbitRadius,
  claimsFromPack,
  DEFAULT_CHART_TOGGLES,
  ringArc
} from "./system-chart-layout";
import type { SystemModel } from "./system-model";

const star = {
  primary: { mass: 1, luminosity: 1, spectral: "G", name: "Test Star" }
} as unknown as StarSummary;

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
  it("spreads planets evenly and never reads their live orbital angle", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4), planet("p3", 8)];
    const layout = buildChartLayout(model(bodies), new Map());
    expect(layout.worlds.map(w => w.bodyId)).toEqual(["p0", "p1", "p2", "p3"]);

    const angles = layout.worlds.map(w => Math.atan2(w.y, w.x));
    const gaps = angles.slice(1).map((angle, idx) => ((angle - angles[idx]! + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    for (const gap of gaps) expect(Math.abs(gap)).toBeCloseTo(Math.PI / 2, 5);

    const shifted = model(bodies.map((body, idx) => planet(body.id, body.orbit.semiMajorAxisAU, 1, idx * 1.1)));
    const moved = buildChartLayout(shifted, new Map());
    expect(moved.worlds.map(w => [w.x, w.y])).toEqual(layout.worlds.map(w => [w.x, w.y]));
  });

  it("sits inner worlds on smaller rings than outer ones", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4)];
    const layout = buildChartLayout(model(bodies), new Map());
    const radii = layout.worlds.map(w => Math.hypot(w.x, w.y));
    for (const [idx, radius] of radii.slice(1).entries()) {
      expect(radius).toBeGreaterThan(radii[idx]!);
    }
    expect(radii[1]! / radii[0]!).toBeCloseTo(chartOrbitRadius(2) / chartOrbitRadius(1), 5);
    expect(chartAngle(0, 4)).toBeCloseTo(-Math.PI / 2, 8);
  });

  it("draws the plan's claims and a mapped world's real states instead", () => {
    const bodies = [planet("p0", 1), planet("p1", 2)];
    const society = generateSystemSociety({
      systemSeed: "chart-claims",
      bodies,
      homeworldId: "p0",
      regime: "nearFuture",
      coreWorlds: "one"
    });
    const planModel = { bodies, society, star, homeworldId: "p0", name: "T" } as unknown as SystemModel;
    const layout = buildChartLayout(planModel, new Map());
    const home = layout.worlds[0]!;
    const planShares = home.claims.map(claim => claim.share);
    expect(home.claims.length).toBe(society.bodies.p0!.polities.length);
    expect(planShares.reduce((sum, share) => sum + share, 0)).toBeLessThanOrEqual(1.001);
    expect(home.mapped).toBe(false);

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
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ name: "Arcadia", color: "#112233", kind: "Governorate" });
    expect(claims[0]!.share).toBeCloseTo(4 / 8, 5);

    const mappedLayout = buildChartLayout(planModel, new Map([["p0", pack]]));
    expect(mappedLayout.worlds[0]!.mapped).toBe(true);
    expect(mappedLayout.worlds[0]!.claims[0]!.name).toBe("Arcadia");
    expect(mappedLayout.worlds[1]!.mapped).toBe(false);
  });

  it("gives claimed moons their own disc and collapses unclaimed ones into a count", () => {
    const bodies = [
      planet("p0", 1),
      moon("p0-moon-0", "p0", 0.05),
      moon("p0-moon-1", "p0", 0.08),
      moon("p0-moon-2", "p0", 0.11)
    ];
    const layout = buildChartLayout(model(bodies), new Map());
    const parent = layout.worlds[0]!;
    const claimed = layout.moons;
    const collapsed = layout.moonCounts.reduce((sum, entry) => sum + entry.count, 0);
    expect(claimed.length + collapsed).toBe(3);
    for (const moon of claimed) {
      expect(moon.bodyId.startsWith("p0-moon-")).toBe(true);
      expect(Math.hypot(moon.x - parent.x, moon.y - parent.y)).toBeGreaterThan(0);
    }
  });

  it("draws ring arcs, including a full sweep", () => {
    const half = ringArc(0, 0, 10, -Math.PI / 2, Math.PI);
    expect(half).toContain("A 10.00 10.00 0 0 1");
    expect(half.startsWith("M 0.00 -10.00")).toBe(true);
    const full = ringArc(0, 0, 10, 0, Math.PI * 2);
    expect(full.match(/A 10\.00 10\.00/g)?.length).toBe(2);
    expect(DEFAULT_CHART_TOGGLES.claims).toBe(true);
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
      new Map()
    );

    const foreignHoldings: Array<{ bodyId: string; cultureId: string; origin: string }> = [];
    for (const body of Object.values(society.bodies)) {
      for (const polity of body.polities) {
        if (polity.originBodyId !== body.bodyId && society.cores.includes(polity.originBodyId)) {
          foreignHoldings.push({ bodyId: body.bodyId, cultureId: polity.cultureId, origin: polity.originBodyId });
        }
      }
    }
    expect(foreignHoldings.length).toBeGreaterThan(0);

    const patronage = layout.ties.filter(tie => tie.kind === "patronage");
    expect(patronage.length).toBe(foreignHoldings.length);
    const worldById = new Map(layout.worlds.map(world => [world.bodyId, world]));
    for (const holding of foreignHoldings) {
      const tie =
        patronage.find(tie => tie.to.x !== 0 || tie.to.y !== 0) &&
        patronage.find(
          tie =>
            Math.hypot(tie.to.x - worldById.get(holding.bodyId)!.x, tie.to.y - worldById.get(holding.bodyId)!.y) < 4
        );
      expect(tie).toBeTruthy();
      const origin = worldById.get(holding.origin)!;
      expect(patronage.some(tie => Math.hypot(tie.from.x - origin.x, tie.from.y - origin.y) < 4)).toBe(true);
    }
  });

  it("draws lineage ties from each parent's world, two for a blended culture", () => {
    const bodies = [planet("l0", 1), planet("l1", 2), planet("l2", 4)];
    const society = generateSystemSociety({
      systemSeed: "ties-2",
      bodies,
      homeworldId: "l0",
      regime: "nearFuture",
      coreWorlds: "one"
    });
    const layout = buildChartLayout(
      { bodies: society.effectiveBodies, society, star, homeworldId: "l0" } as unknown as SystemModel,
      new Map()
    );
    const lineage = layout.ties.filter(tie => tie.kind === "lineage");
    const offWorld = society.cultures.filter(cult => cult.homeBodyId !== "l0");
    expect(offWorld.length).toBeGreaterThan(0);
    // every one-parent off-world culture draws one tie; blended ones draw two
    const expected = offWorld.reduce(
      (sum, cult) => sum + (cult.parentCultureId ? 1 : 0) + (cult.coParentCultureId ? 1 : 0),
      0
    );
    expect(lineage.length).toBe(expected);
    for (const tie of lineage) expect(tie.color).toBeTruthy();
  });

  it("lays lanes over the engine's routes, bowed away from the star", () => {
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
    const layout = buildChartLayout(model, new Map());

    expect(layout.lanes.map(lane => lane.id)).toEqual(model.routes!.map(route => route.id));
    const byId = new Map(layout.worlds.map(world => [world.bodyId, world]));
    for (const lane of layout.lanes) {
      const mid = { x: (lane.from.x + lane.to.x) / 2, y: (lane.from.y + lane.to.y) / 2 };
      expect(Math.hypot(lane.ctrl.x, lane.ctrl.y)).toBeGreaterThan(Math.hypot(mid.x, mid.y));
      expect(byId.get(lane.fromBodyId)).toBeTruthy();
      expect(byId.get(lane.toBodyId)).toBeTruthy();
    }
  });

  it("lists each major power with its seat share and holdings", () => {
    const worlds = Array.from({ length: 6 }, (_, idx) => planet(`g${idx}`, 0.9 + idx * 0.7, 1));
    const society = generateSystemSociety({
      systemSeed: "ties-4",
      bodies: worlds,
      homeworldId: "g0",
      regime: "nearFuture",
      coreWorlds: "several"
    });
    const layout = buildChartLayout(
      { bodies: society.effectiveBodies, society, star, homeworldId: "g0" } as unknown as SystemModel,
      new Map()
    );

    const seated = society.cultures.filter(cult => society.cores.includes(cult.homeBodyId));
    expect(layout.legend.length).toBe(seated.length);
    for (const entry of layout.legend) {
      const seatCulture = seated.find(cult => cult.id === entry.cultureId)!;
      const seat = society.bodies[seatCulture.homeBodyId]!;
      expect(society.cores).toContain(seatCulture.homeBodyId);
      expect(seat.polities.find(p => p.cultureId === entry.cultureId)!.share).toBeCloseTo(entry.seatShare, 4);
      for (const holding of entry.holdings) {
        const holdingBody = society.bodies[holding.bodyId]!;
        expect(holdingBody.polities.some(p => p.cultureId === entry.cultureId && p.share === holding.share)).toBe(true);
        // a holding may sit on another core (a contested charter), never on the power's own seat
        expect(holding.bodyId).not.toBe(seatCulture.homeBodyId);
      }
    }
    const cultureIds = new Set(layout.legend.map(entry => entry.cultureId));
    expect(cultureIds.size).toBe(layout.legend.length);
  });

  it("draws belts as annuli with claims, and lists belt holdings in the legend", () => {
    const worlds = Array.from({ length: 5 }, (_, idx) => planet(`b${idx}`, 0.9 + idx * 0.7, 1));
    const belts = [{ id: "belt-0", name: "Test Belt", innerAU: 2.1, outerAU: 3.1 }];
    const society = generateSystemSociety({
      systemSeed: "belt-chart",
      bodies: worlds,
      homeworldId: "b0",
      regime: "nearFuture",
      coreWorlds: "one",
      belts
    });
    const model = {
      bodies: society.effectiveBodies,
      society,
      star,
      homeworldId: "b0",
      belts
    } as unknown as SystemModel;
    const layout = buildChartLayout(model, new Map());

    expect(layout.belts).toHaveLength(1);
    const belt = layout.belts[0]!;
    expect(belt.name).toBe("Test Belt");
    expect(belt.outer).toBeGreaterThan(belt.inner);
    expect(belt.outer).toBeCloseTo(chartOrbitRadius(3.1), 5);
    const claimed = belt.claims.reduce((sum, claim) => sum + claim.share, 0);
    expect(claimed).toBeLessThanOrEqual(1.001);

    // the legend carries belt syndicates as holdings of the powers that back them
    const beltHoldings = layout.legend.flatMap(entry => entry.holdings.filter(h => h.bodyId === belt.id));
    expect(beltHoldings.length).toBe(society.belts["belt-0"]!.polities.length);
    for (const holding of beltHoldings) expect(holding.name).toBe("Test Belt");
  });
});
