import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemRoutes, hohmannTransfer } from "@/model/system/system-routes";
import { generateSystemSociety } from "@/model/system/system-society";
import { createDefaultStructure } from "@/model/system/system-structures";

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

  it("handles co-orbital rendezvous and routes to settled belts and structures", () => {
    const coOrbital = hohmannTransfer(1, 1, 1);
    expect(coOrbital.deltaVMs).toBeGreaterThan(0);
    expect(Number.isFinite(coOrbital.synodicDays)).toBe(true);

    const bodies = [planet("p0", 1), planet("p1", 5.2)];
    const belts: Belt[] = [
      { id: "belt-settled", name: "Main Belt", innerAU: 2.2, outerAU: 3.0 },
      { id: "belt-wild", name: "Wild Belt", innerAU: 7.0, outerAU: 8.0 }
    ];
    const structures = [
      createDefaultStructure("station", {
        id: "st-p0",
        name: "Orbital Shipyard",
        anchor: { type: "body", parentId: "p0", zone: "high" }
      }),
      createDefaultStructure("orbital", {
        id: "orb-1",
        name: "GSV Hub",
        anchor: { type: "star", orbitAU: 1.4 }
      }),
      createDefaultStructure("dyson", {
        id: "dys-unclaimed",
        name: "Empty Swarm",
        anchor: { type: "star", orbitAU: 0.3 }
      })
    ];
    const soc = society(bodies);
    const leadCult = soc.cultures[0]!;
    soc.belts["belt-settled"] = {
      beltId: "belt-settled",
      polities: [
        {
          id: "pol-b",
          name: "Belt Syndicate",
          kind: "syndicate",
          cultureId: leadCult.id,
          originBodyId: "p0",
          share: 0.25,
          color: leadCult.color
        }
      ]
    };
    soc.belts["belt-wild"] = { beltId: "belt-wild", polities: [] };
    soc.structures["st-p0"] = {
      structureId: "st-p0",
      role: "outpost",
      cultures: [{ cultureId: leadCult.id, share: 1, status: "charter" }],
      polities: [
        {
          id: "pol-st",
          name: "Highport Guild",
          kind: "charter",
          cultureId: leadCult.id,
          originBodyId: "p0",
          share: 1,
          color: leadCult.color
        }
      ],
      summary: "outpost"
    };
    soc.structures["orb-1"] = {
      structureId: "orb-1",
      role: "charter",
      cultures: [{ cultureId: leadCult.id, share: 1, status: "charter" }],
      polities: [
        {
          id: "pol-orb",
          name: "Orbital Commonwealth",
          kind: "freehold",
          cultureId: leadCult.id,
          originBodyId: "p0",
          share: 1,
          color: leadCult.color
        }
      ],
      summary: "charter"
    };

    const routes = generateSystemRoutes(bodies, soc, star, { belts, structures });
    const endpoints = new Set(routes.flatMap(r => [r.fromBodyId, r.toBodyId]));
    expect(endpoints.has("belt-settled")).toBe(true);
    expect(endpoints.has("st-p0")).toBe(true);
    expect(endpoints.has("orb-1")).toBe(true);
    expect(endpoints.has("belt-wild")).toBe(false);
    expect(endpoints.has("dys-unclaimed")).toBe(false);
    expect(routes.some(r => r.kind === "trunk" && connects(r, "p0", "orb-1"))).toBe(true);
    expect(routes.every(r => r.deltaVMs > 0 && Number.isFinite(r.synodicDays))).toBe(true);
  });
});
