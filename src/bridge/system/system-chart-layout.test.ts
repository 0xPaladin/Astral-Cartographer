import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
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
});
