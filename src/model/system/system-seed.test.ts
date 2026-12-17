import { describe, expect, it } from "vitest";
import { HOOK_SEED_PROFILES } from "@/data/hook-profiles";
import { SYSTEM_HOOK_IDS } from "@/data/system-hooks";
import { TAG_SEED_PROFILES } from "@/data/tag-profiles";
import { WORLD_TAG_IDS } from "@/data/world-tags";
import type { ChartFactPack } from "@/model/astral/chart-facts";
import { extractSystemOriginContext } from "@/model/system/planetary-polity";
import { composeSystemSeed } from "@/model/system/system-seed";
import type { PackedGraph } from "@/types/packed-graph";

describe("composeSystemSeed", () => {
  it("returns empty arrays when neither hook nor tags are provided", () => {
    expect(composeSystemSeed()).toEqual({ structures: [], developments: [], orgs: [] });
    expect(composeSystemSeed("unknown-hook", ["unknown-tag"])).toEqual({
      structures: [],
      developments: [],
      orgs: []
    });
  });

  it("upgrades matching structure minTier when hook and tag agree on role and status", () => {
    // garden-world provides habitat/outpost; urbanized-surface provides habitat/arcology
    const composed = composeSystemSeed("garden-world", ["urbanized-surface"]);
    const habitats = composed.structures.filter(s => s.role === "habitat");
    expect(habitats).toHaveLength(1);
    expect(habitats[0].minTier).toBe("arcology");
    expect(habitats[0].sources).toEqual(["hook:garden-world", "tag:urbanized-surface"]);
  });

  it("keeps higher existing tier when a later tag specifies a lower tier", () => {
    // utopian-commune provides habitat/arcology; bubble-cities provides habitat/outpost
    const composed = composeSystemSeed("utopian-commune", ["bubble-cities"]);
    const habitats = composed.structures.filter(s => s.role === "habitat");
    expect(habitats).toHaveLength(1);
    expect(habitats[0].minTier).toBe("arcology");
  });

  it("deduplicates developments by (defId, anchor) and tracks contributing sources", () => {
    // fortress-world has bastion@region, citadel@region, defensePlatform@body
    // imperial-remnant tag has citadel@region, defensePlatform@body
    const composed = composeSystemSeed("fortress-world", ["imperial-remnant"]);
    const citadels = composed.developments.filter(d => d.defId === "citadel" && d.anchor === "region");
    expect(citadels).toHaveLength(1);
    expect(citadels[0].sources).toEqual(["hook:fortress-world", "tag:imperial-remnant"]);
  });

  it("promotes branch orgs to primary when a later profile specifies primary for the same archetype", () => {
    // forge-world has megacorp (branch); company-town has megacorp (primary) - let's test agriworld + megacorps
    // agriworld: colonial_company (primary), trade_league (branch)
    // trade-hub tag: trade_league (primary)
    const composed = composeSystemSeed("agriworld", ["trade-hub"]);
    const tradeLeagues = composed.orgs.filter(o => o.archetypeId === "trade_league");
    expect(tradeLeagues).toHaveLength(1);
    expect(tradeLeagues[0].role).toBe("primary");
    expect(tradeLeagues[0].sources).toEqual(["hook:agriworld", "tag:trade-hub"]);
  });

  it("enforces caps of 3 structures, 5 developments, and 4 primary orgs across any combination", () => {
    const sampleTags: Array<[string, string]> = [];
    for (let i = 0; i < WORLD_TAG_IDS.length; i += 2) {
      sampleTags.push([WORLD_TAG_IDS[i], WORLD_TAG_IDS[(i + 7) % WORLD_TAG_IDS.length]]);
    }

    for (const hookId of SYSTEM_HOOK_IDS) {
      const pair = sampleTags[SYSTEM_HOOK_IDS.indexOf(hookId) % sampleTags.length];
      const composed = composeSystemSeed(hookId, pair);
      expect(composed.structures.length, hookId).toBeLessThanOrEqual(3);
      expect(composed.developments.length, hookId).toBeLessThanOrEqual(5);
      const primaries = composed.orgs.filter(o => o.role === "primary");
      expect(primaries.length, hookId).toBeLessThanOrEqual(4);
      expect(HOOK_SEED_PROFILES[hookId]).toBeDefined();
      expect(TAG_SEED_PROFILES[pair[0]]).toBeDefined();
      expect(TAG_SEED_PROFILES[pair[1]]).toBeDefined();
    }
  });
});

describe("extractSystemOriginContext hook and tag plumbing", () => {
  it("extracts explicit or rolled systemHook and worldTags from the supplied pack without global pack", () => {
    const pack = {
      cells: {
        c: [[1], [0]],
        state: [1, 1],
        development: [60, 60],
        province: [0, 0],
        religion: [0, 0],
        routes: {}
      },
      cultures: [undefined, { i: 1, name: "Terran", origins: [0], base: 0, shield: "round" }],
      states: [undefined, { i: 1, name: "Hegemony", culture: 1, capital: 1, diplomacy: [] }],
      provinces: [],
      religions: [],
      markers: [],
      markets: [],
      burgs: [
        undefined,
        {
          i: 1,
          name: "Haven",
          cell: 0,
          x: 100,
          y: 100,
          population: 50,
          capital: 1,
          port: 1,
          state: 1,
          culture: 1,
          habitable: true,
          systemHook: "trade-junction",
          worldTags: ["trade-hub", "utopia"]
        }
      ]
    } as unknown as PackedGraph & ChartFactPack;

    const origin = extractSystemOriginContext(pack, 1);
    expect(origin?.systemHook).toBe("trade-junction");
    expect(origin?.worldTags).toEqual(["trade-hub", "utopia"]);
  });

  it("rolls deterministic hook and tags when none are stored on the burg", () => {
    const pack = {
      cells: {
        c: [[]],
        state: [1],
        development: [50],
        province: [0],
        religion: [0],
        routes: {}
      },
      cultures: [undefined, { i: 1, name: "Frontier", origins: [0], base: 0, shield: "round" }],
      states: [undefined, { i: 1, name: "League", culture: 1, capital: 1, diplomacy: [] }],
      provinces: [],
      religions: [],
      markers: [],
      markets: [],
      burgs: [
        undefined,
        {
          i: 1,
          name: "Outpost Alpha",
          cell: 0,
          x: 50,
          y: 50,
          population: 10,
          state: 1,
          culture: 1
        }
      ]
    } as unknown as PackedGraph;

    const origin = extractSystemOriginContext(pack, 1);
    expect(origin?.systemHook).toBeDefined();
    expect(SYSTEM_HOOK_IDS).toContain(origin?.systemHook);
    expect(origin?.worldTags).toHaveLength(2);
    expect(WORLD_TAG_IDS).toContain(origin?.worldTags?.[0]);
    expect(WORLD_TAG_IDS).toContain(origin?.worldTags?.[1]);
  });
});
