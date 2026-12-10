import { describe, expect, it } from "vitest";
import { distributeSystemEconomy } from "@/model/system/system-economy";
import type { BodySociety } from "@/model/system/system-society";
import type { RegionTerrain, WorldBurg, WorldRegion, WorldRegionMap } from "@/model/system/world-regions";
import type { OriginBurgEconomy, OriginGoodRecord } from "@/types/planetary";

const region = (id: string, terrain: RegionTerrain, opts: Partial<WorldRegion> = {}): WorldRegion => ({
  id,
  x: 0,
  y: 0,
  areaKm2: 10_000,
  suitability: 60,
  terrain,
  neighbours: [],
  population: 1_000,
  ...opts
});

const burg = (id: string, regionId: string, site: WorldBurg["site"]): WorldBurg => ({
  id,
  regionId,
  name: id,
  population: 500,
  kind: "town",
  site
});

const body = (bodyId: string, regions: WorldRegion[], burgs: WorldBurg[] = []): BodySociety => {
  const map: WorldRegionMap = {
    bodyId,
    seed: bodyId,
    detail: "authored",
    regions,
    burgs,
    cultures: [],
    states: [],
    routes: [],
    measured: false
  };
  return {
    bodyId,
    role: "cradle",
    effectiveArchetype: "terran",
    effectiveHI: 1,
    cultures: [],
    polities: [],
    targetStates: 0,
    targetBurgs: burgs.length,
    population: regions.reduce((sum, entry) => sum + entry.population, 0),
    regionMap: map,
    summary: ""
  };
};

const good = (overrides: Partial<OriginGoodRecord> & Pick<OriginGoodRecord, "key">): OriginGoodRecord => ({
  name: overrides.key,
  unit: "unit",
  kind: "raw",
  tags: [],
  value: 1,
  icon: "goods-wood",
  color: "#999999",
  flow: "LOCAL",
  produced: 0,
  bought: 0,
  sold: 0,
  ...overrides
});

const snapshot = (goods: OriginGoodRecord[]): OriginBurgEconomy => ({
  burgId: 1,
  burgName: "New Earth",
  goods
});

function fixture() {
  const w0 = body(
    "w0",
    [region("r0", "coast"), region("r1", "plain"), region("r2", "highland")],
    [burg("b0", "r0", "harbor"), burg("b1", "r1", "farmland"), burg("b2", "r2", "mine")]
  );
  const w1 = body(
    "w1",
    [region("r3", "plain"), region("r4", "coast"), region("r5", "sealed")],
    [burg("b3", "r3", "farmland"), burg("b4", "r4", "harbor"), burg("b5", "r5", "sealed-habitat")]
  );
  const economy = snapshot([
    good({
      key: "grain",
      name: "Grain",
      tags: ["food"],
      produced: 100,
      deposits: 10,
      depositBiomes: { 4: 10 }
    }),
    good({
      key: "tools",
      name: "Tools",
      tags: ["tool"],
      kind: "manufactured",
      flow: "MFG",
      produced: 40
    }),
    good({ key: "salt", name: "Salt", tags: ["mineral"], flow: "BUY", bought: 20, sold: 5 }),
    good({ key: "electronics", name: "Electronics", tags: ["advanced"], flow: "BUY", bought: 8 })
  ]);
  const bodies = { w0, w1 };
  distributeSystemEconomy({ bodies, snapshot: economy, cradleBodyId: "w0" });
  return { bodies, w0, w1 };
}

describe("distributeSystemEconomy", () => {
  it("splits produced goods over matching regions and preserves the totals", () => {
    const { w0, w1 } = fixture();
    const grain = [...w0.regionMap!.regions, ...w1.regionMap!.regions]
      .filter(entry => entry.production?.grain)
      .reduce((sum, entry) => sum + (entry.production?.grain ?? 0), 0);
    expect(grain).toBe(100);

    const grainRegions = [...w0.regionMap!.regions, ...w1.regionMap!.regions].filter(entry => entry.production?.grain);
    expect(grainRegions.length).toBeGreaterThanOrEqual(1);
    expect(grainRegions.length).toBeLessThanOrEqual(2);
    expect(grainRegions.every(entry => entry.terrain === "plain" || entry.terrain === "coast")).toBe(true);

    const deposits = [...w0.regionMap!.regions, ...w1.regionMap!.regions].reduce(
      (sum, entry) => sum + (entry.deposits?.grain ?? 0),
      0
    );
    expect(deposits).toBe(10);

    const tools = [...w0.regionMap!.regions, ...w1.regionMap!.regions]
      .filter(entry => entry.production?.tools)
      .reduce((sum, entry) => sum + (entry.production?.tools ?? 0), 0);
    expect(tools).toBe(40);
    expect(w1.regionMap!.regions.find(entry => entry.id === "r5")?.production?.tools).toBeGreaterThan(0);
  });

  it("marks ports and routes bought and sold goods through them", () => {
    const { w0, w1 } = fixture();
    const regions = [...w0.regionMap!.regions, ...w1.regionMap!.regions];
    const ports = regions.filter(entry => entry.economyRole === "port");
    expect(ports.length).toBeGreaterThanOrEqual(1);
    expect(ports.length).toBeLessThanOrEqual(2);
    expect(ports.some(entry => entry.id === "r0")).toBe(true);

    const bought = regions.reduce((sum, entry) => sum + (entry.imports?.salt ?? 0), 0);
    const sold = regions.reduce((sum, entry) => sum + (entry.exports?.salt ?? 0), 0);
    expect(bought).toBe(20);
    expect(sold).toBe(5);
    const electronics = regions.reduce((sum, entry) => sum + (entry.imports?.electronics ?? 0), 0);
    expect(electronics).toBe(8);

    const producers = regions.filter(entry => entry.production).map(entry => entry.economyRole);
    expect(producers).toContain("mfg");
    expect(producers).toContain("local");
    expect(regions.filter(entry => entry.economyRole === "rural").length).toBeGreaterThan(0);
  });

  it("sets prosperity from the role around the snapshot baseline", () => {
    const { w0, w1 } = fixture();
    const regions = [...w0.regionMap!.regions, ...w1.regionMap!.regions];
    const expected = { port: 0.6, mfg: 0.5, local: 0.46, rural: 0.4 } as const;
    for (const region of regions) {
      expect(region.prosperity).toBeCloseTo(expected[region.economyRole!], 6);
    }
    expect(new Set(regions.map(region => region.economyRole))).toEqual(new Set(["port", "mfg", "local", "rural"]));
  });

  it("clamps role prosperity and still gives a snapshotless world rural regions", () => {
    const w0 = body("w0", [region("r0", "coast")]);
    distributeSystemEconomy({
      bodies: { w0 },
      snapshot: snapshot([good({ key: "grain", produced: 5, tags: ["food"] })]),
      cradleBodyId: "w0",
      prosperity: 0.98
    });
    expect(w0.regionMap!.regions[0]!.prosperity).toBe(1);

    const w1 = body("w1", [region("r1", "plain")]);
    distributeSystemEconomy({ bodies: { w1 }, cradleBodyId: "w1", prosperity: 1 });
    expect(w1.regionMap!.regions[0]!.economyRole).toBe("rural");
    expect(w1.regionMap!.regions[0]!.prosperity).toBe(0.9);
  });

  it("writes a system economy block with the ports as its markets", () => {
    const { w0 } = fixture();
    expect(w0.regionMap!.economy).toMatchObject({
      regime: "sectorColony",
      source: "system",
      trade: [],
      measured: false
    });
    expect(w0.regionMap!.economy!.goods).toEqual(expect.arrayContaining(["grain", "salt", "tools"]));
    expect(w0.regionMap!.economy!.markets).toEqual(
      w0.regionMap!.regions.filter(entry => entry.economyRole === "port").map(entry => entry.id)
    );
  });

  it("is deterministic and clears a previous snapshot before redistributing", () => {
    const first = fixture();
    const second = fixture();
    expect(first.bodies).toEqual(second.bodies);
    distributeSystemEconomy({
      bodies: first.bodies,
      snapshot: snapshot([good({ key: "grain", produced: 5, tags: ["food"] })]),
      cradleBodyId: "w0"
    });
    const regions = [...first.w0.regionMap!.regions, ...first.w1.regionMap!.regions];
    expect(regions.reduce((sum, entry) => sum + (entry.production?.grain ?? 0), 0)).toBe(5);
    expect(regions.every(entry => !entry.production?.tools)).toBe(true);
  });

  it("keeps a single region's fractional total exact", () => {
    const w0 = body("w0", [region("r0", "plain")]);
    distributeSystemEconomy({
      bodies: { w0 },
      snapshot: snapshot([good({ key: "grain", produced: 7.5, tags: ["food"] })]),
      cradleBodyId: "w0"
    });
    expect(w0.regionMap!.regions[0]!.production).toEqual({ grain: 7.5 });
  });
});
