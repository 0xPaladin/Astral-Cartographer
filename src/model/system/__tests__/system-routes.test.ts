import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemRoutes, hohmannTransfer } from "@/model/system/system-routes";
import { generateSystemSociety } from "@/model/system/system-society";

const star = { primary: { mass: 1 } } as unknown as StarSummary;

function planet(id: string, orbitAU: number, hi = 1): CelestialBody {
  return {
    id,
    name: id,
    kind: "planet",
    parentId: null,
    archetype: "terran",
    astro: { kind: "planet", HI: hi },
    orbit: { semiMajorAxisAU: orbitAU, eccentricity: 0.01, angleRad: 0, periodDays: 365.25 * orbitAU ** 1.5 },
    colonizable: true,
    materialized: false
  } as unknown as CelestialBody;
}

function society(bodies: CelestialBody[]) {
  return generateSystemSociety({
    systemSeed: "routes-test",
    bodies,
    homeworldId: bodies[0]!.id,
    regime: "nearFuture",
    coreWorlds: "one"
  });
}

const connects = (route: { fromBodyId: string; toBodyId: string }, a: string, b: string) =>
  (route.fromBodyId === a && route.toBodyId === b) || (route.fromBodyId === b && route.toBodyId === a);

describe("system routes", () => {
  it("computes the Sol Hohmann table", () => {
    const mars = hohmannTransfer(1, 1.524, 1);
    expect(mars.deltaVMs).toBeGreaterThan(5400);
    expect(mars.deltaVMs).toBeLessThan(5800);
    expect(mars.transferDays).toBeGreaterThan(250);
    expect(mars.transferDays).toBeLessThan(270);
    expect(mars.synodicDays).toBeGreaterThan(760);
    expect(mars.synodicDays).toBeLessThan(800);

    const jupiter = hohmannTransfer(1, 5.2, 1);
    expect(jupiter.deltaVMs).toBeGreaterThan(14000);
    expect(jupiter.deltaVMs).toBeLessThan(14800);
    expect(hohmannTransfer(5.2, 1, 1)).toEqual(jupiter);
  });

  it("links every settled planet once and keeps unsettled ones out", () => {
    const bodies = [planet("p0", 1), planet("p1", 1.6), planet("p2", 5.2), planet("p3", 2.4)];
    const settled = society(bodies);
    const routes = generateSystemRoutes(bodies, settled, star);

    expect(routes.length).toBeGreaterThanOrEqual(settled.cores.length + 2);
    const endpoints = new Set(routes.flatMap(route => [route.fromBodyId, route.toBodyId]));
    for (const body of bodies) {
      expect(endpoints.has(body.id)).toBe(settled.bodies[body.id]!.polities.length > 0);
    }
    for (const core of settled.cores) {
      const trunks = routes.filter(route => connects(route, core, "p2"));
      expect(trunks.some(route => route.kind === "trunk")).toBe(true);
    }
  });

  it("prices inner lanes below outer ones", () => {
    const bodies = [planet("p0", 1), planet("p1", 1.6), planet("p2", 5.2)];
    const routes = generateSystemRoutes(bodies, society(bodies), star);
    const fromHome = (id: string) => routes.find(route => connects(route, "p0", id))!;
    expect(fromHome("p1").deltaVMs).toBeLessThan(fromHome("p2").deltaVMs);
  });

  it("stays empty without a star or a second settled world, and is deterministic", () => {
    const bodies = [planet("p0", 1), planet("p1", 1.6, 5), planet("p2", 5.2, 5)];
    expect(generateSystemRoutes(bodies, society(bodies), star)).toEqual([]);
    expect(
      generateSystemRoutes([bodies[0]!, planet("p9", 3, 5)], society([bodies[0]!, planet("p9", 3, 5)]), star)
    ).toEqual([]);
    expect(generateSystemRoutes(bodies, society(bodies), null)).toEqual([]);

    const settled = [planet("p0", 1), planet("p1", 1.6), planet("p2", 5.2)];
    expect(generateSystemRoutes(settled, society(settled), star)).toEqual(
      generateSystemRoutes(settled, society(settled), star)
    );
  });
});
