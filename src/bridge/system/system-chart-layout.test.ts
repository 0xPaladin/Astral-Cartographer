import { describe, expect, it } from "vitest";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import type { CelestialBody } from "@/model/system/solar-system";
import { generateSystemRoutes } from "@/model/system/system-routes";
import { generateSystemSociety } from "@/model/system/system-society";
import type { PackedGraph } from "@/types/packed-graph";
import { buildChartLayout, claimsFromPack, DEFAULT_CHART_TOGGLES, ringArc } from "./system-chart-layout";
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

function model(bodies: CelestialBody[], coreWorlds?: "one" | "several", belts?: unknown[]): SystemModel {
  const society = generateSystemSociety({
    systemSeed: "chart-test",
    bodies,
    homeworldId: bodies[0]!.id,
    regime: "nearFuture",
    ...(coreWorlds ? { coreWorlds } : {}),
    ...(belts ? { belts: belts as never } : {})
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
  it("lays worlds out as evenly padded flex slots ordered by orbit distance", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4), planet("p3", 8)];
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal");
    expect(layout.orientation).toBe("horizontal");
    expect(layout.worlds.map(w => w.bodyId)).toEqual(["p0", "p1", "p2", "p3"]);

    const slots = layout.slots.filter(slot => slot.kind === "world");
    expect(slots.length).toBe(4);
    const gap = slots[1]!.start - (slots[0]!.start + slots[0]!.width);
    for (const [idx, slot] of slots.slice(1).entries()) {
      const previous = slots[idx]!;
      expect(slot.start - (previous.start + previous.width)).toBeCloseTo(gap, 5); // set padding
      expect(slot.width).toBe(slots[0]!.width); // equal flex slots
    }
    // positions don't depend on the live orbital angle
    const shifted = model(bodies.map((body, idx) => planet(body.id, body.orbit.semiMajorAxisAU, 1, idx * 1.1)));
    const moved = buildChartLayout(shifted, new Map(), "horizontal");
    expect(moved.worlds.map(w => [w.x, w.y])).toEqual(layout.worlds.map(w => [w.x, w.y]));
  });

  it("flips between a left-to-right row and a bottom-up column with the sun on the start edge", () => {
    const bodies = [planet("p0", 1), planet("p1", 2), planet("p2", 4)];
    const horizontal = buildChartLayout(model(bodies), new Map(), "horizontal");
    const vertical = buildChartLayout(model(bodies), new Map(), "vertical");
    expect(vertical.orientation).toBe("vertical");
    for (const [idx, world] of vertical.worlds.entries()) {
      const flat = horizontal.worlds[idx]!;
      // same slot along the strip, mirrored onto the other axis, climbing bottom-up
      expect(-world.y).toBeCloseTo(flat.x, 5);
      expect(world.x).toBe(0);
    }
    expect(horizontal.worlds[0]!.x).toBeGreaterThan(0);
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
    const layout = buildChartLayout(planModel, new Map(), "horizontal");
    const home = layout.worlds[0]!;
    expect(home.claims.length).toBe(society.bodies.p0!.polities.length);
    expect(home.claims.reduce((sum, claim) => sum + claim.share, 0)).toBeLessThanOrEqual(1.001);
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

    const mappedLayout = buildChartLayout(planModel, new Map([["p0", pack]]), "horizontal");
    expect(mappedLayout.worlds[0]!.mapped).toBe(true);
    expect(mappedLayout.worlds[0]!.claims[0]!.name).toBe("Arcadia");
    expect(mappedLayout.worlds[1]!.mapped).toBe(false);
  });

  it("puts moons in their own smaller sub-row beside their planet and collapses the rest", () => {
    const bodies = [
      planet("p0", 1),
      moon("p0-moon-0", "p0", 0.05),
      moon("p0-moon-1", "p0", 0.08),
      moon("p0-moon-2", "p0", 0.11),
      moon("p0-moon-3", "p0", 0.14),
      moon("p0-moon-4", "p0", 0.17),
      moon("p0-moon-5", "p0", 0.2)
    ];
    const layout = buildChartLayout(model(bodies), new Map(), "horizontal");
    const parent = layout.worlds[0]!;
    const claimed = layout.moons;
    const collapsed = layout.moonCounts.reduce((sum, entry) => sum + entry.count, 0);
    // the sub-row draws at most five; the rest collapse into a count at its end
    expect(claimed.length).toBeLessThanOrEqual(5);
    expect(claimed.length + collapsed).toBe(6);
    // drawn moons are smaller than their parent and stack in a sub-row above it
    for (const moonDisc of claimed) {
      expect(moonDisc.radius).toBeLessThan(parent.radius);
      expect(moonDisc.y).toBeLessThan(parent.y);
    }
    if (collapsed > 0) {
      const countEntry = layout.moonCounts[0]!;
      expect(countEntry.y).toBeLessThan(parent.y);
      expect(countEntry.count).toBe(collapsed);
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
      new Map(),
      "horizontal"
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
      expect(patronage.some(tie => Math.hypot(tie.to.x - holdingWorld.x, tie.to.y - holdingWorld.y) < 4)).toBe(true);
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
      new Map(),
      "horizontal"
    );
    const lineage = layout.ties.filter(tie => tie.kind === "lineage");
    const offWorld = society.cultures.filter(cult => cult.homeBodyId !== "l0");
    expect(offWorld.length).toBeGreaterThan(0);
    const expected = offWorld.reduce(
      (sum, cult) => sum + (cult.parentCultureId ? 1 : 0) + (cult.coParentCultureId ? 1 : 0),
      0
    );
    expect(lineage.length).toBe(expected);
    for (const tie of lineage) expect(tie.color).toBeTruthy();
  });

  it("lays lanes over the engine's routes, bowed off the strip", () => {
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
    const layout = buildChartLayout(model, new Map(), "horizontal");

    expect(layout.lanes.map(lane => lane.id)).toEqual(model.routes!.map(route => route.id));
    for (const lane of layout.lanes) {
      const mid = { x: (lane.from.x + lane.to.x) / 2, y: (lane.from.y + lane.to.y) / 2 };
      // the bow leaves the strip's centre line
      expect(lane.ctrl.y).toBeGreaterThan(mid.y);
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
      new Map(),
      "horizontal"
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
        expect(holding.bodyId).not.toBe(seatCulture.homeBodyId);
      }
    }
    const cultureIds = new Set(layout.legend.map(entry => entry.cultureId));
    expect(cultureIds.size).toBe(layout.legend.length);
  });

  it("gives belts their own slots with claim segments, and the legend their holdings", () => {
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
    const layout = buildChartLayout(
      { ...model(worlds, "one"), belts } as unknown as SystemModel,
      new Map(),
      "horizontal"
    );

    const beltSlots = layout.slots.filter(slot => slot.kind === "belt");
    expect(beltSlots).toHaveLength(belts.length);
    const beltSlot = beltSlots[0]!;
    expect(beltSlot.caption).toContain("2.10");
    expect(beltSlot.caption).toContain("3.10");
    for (const [idx, claim] of (beltSlot.claims ?? []).entries()) {
      const previousTo = idx === 0 ? 0 : beltSlot.claims![idx - 1]!.to;
      expect(claim.from).toBeCloseTo(previousTo, 5); // contiguous segments
      expect(claim.to).toBeLessThanOrEqual(1.001);
    }

    const beltHoldings = layout.legend.flatMap(entry => entry.holdings.filter(h => h.bodyId === beltSlot.id));
    expect(beltHoldings.length).toBe(society.belts["belt-0"]!.polities.length);
    for (const holding of beltHoldings) expect(holding.name).toBe("Test Belt");
  });

  it("reserves a habitable band slot of its own only when no world sits in the zone", () => {
    const inZone = [planet("h0", 1.0, 1), planet("h1", 2, 3), planet("h2", 4, 4)];
    const withPlanet = buildChartLayout(model(inZone), new Map(), "horizontal");
    // a world already occupies the habitable range: its slot is the band, no reserved slot
    expect(withPlanet.slots.some(slot => slot.kind === "habitable")).toBe(false);
    expect(withPlanet.slots.filter(slot => slot.tint === "#38f8b0").length).toBe(1);

    const outOfZone = [planet("c0", 0.4, 4), planet("c1", 6, 4)];
    const withoutPlanet = buildChartLayout(model(outOfZone), new Map(), "horizontal");
    expect(withoutPlanet.slots.some(slot => slot.kind === "habitable")).toBe(true);
    const hzSlot = withoutPlanet.slots.find(slot => slot.kind === "habitable")!;
    expect(hzSlot.caption).toContain("Habitable");
  });
});
