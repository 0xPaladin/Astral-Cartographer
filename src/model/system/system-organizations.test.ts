import { describe, expect, it } from "vitest";
import type { Belt } from "@/model/physical/astral-system/system";
import { computeOrganizationBreakdown } from "@/model/political/downtime-engine";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemStructure } from "@/model/system/system-structures";
import type { Faction } from "@/types/factions";
import type { SystemDowntimeState, SystemOrganization } from "@/types/pathfinder-downtime";
import {
  applySectorOrgSplit,
  computeSplitShares,
  generateSystemOrganizations,
  reconcileSectorOrgsForSystem,
  remergeSectorOrgSplit,
  removeSystemOrgSlice,
  resolveAnchorNodeId,
  resolveMainWorldAnchor,
  sectorOrgAllocationStatus,
  sectorSiteTeamTargets,
  validateSectorOrgSplit
} from "./system-organizations";

function makeTestSectorFaction(overrides: Partial<Faction> = {}): Faction {
  return {
    i: 7,
    name: "Starlight Syndicate",
    type: "trade_consortium",
    category: "commercial",
    allegiance: "chartered",
    alignment: "neutral",
    color: "#38bdf8",
    icon: "⚖",
    culture: 1,
    foundedYear: 100,
    memberIds: [],
    values: [],
    expansionism: 1,
    expansionScope: "state",
    sovereignAmbition: false,
    scale: 100,
    hq: {
      cell: 10,
      burgId: 42,
      fortified: false,
      secrecy: 20,
      teams: [{ id: "t1", teamId: "soldiers", targetCapital: "gp", count: 1 }],
      buildings: [
        {
          id: "hb1",
          name: "Trade Spire",
          rooms: [{ id: "r1", roomId: "vault", targetCapital: "gp" }]
        },
        {
          id: "hb2",
          name: "Customs Depot",
          rooms: [{ id: "r2", roomId: "storage", targetCapital: "gp" }]
        }
      ],
      managers: [{ id: "m1", managerId: "steward", active: true }]
    },
    outposts: [
      {
        cell: 25,
        burgId: 99,
        tier: 1,
        influence: 40,
        secrecy: 20,
        establishedYear: 100,
        teams: [{ id: "ot1", teamId: "guards", targetCapital: "gp", count: 1 }],
        buildings: [
          {
            id: "ob1",
            name: "Outpost Watch",
            rooms: [{ id: "or1", roomId: "guard_post", targetCapital: "gp" }]
          }
        ]
      }
    ],
    influence: 50,
    corruption: 10,
    stability: 70,
    treasury: 5000,
    stateRelations: {},
    factionRelations: {},
    agenda: null,
    seasonsActive: 0,
    ...overrides
  };
}

describe("sector-to-system organizations", () => {
  it("resolves Main World primary populated region anchor with node fallback", () => {
    const emptyAnchor = resolveMainWorldAnchor({ homeworldId: "b1" });
    expect(emptyAnchor).toEqual({ kind: "node", nodeId: "b1" });

    const society = {
      cradleBodyId: "b2",
      bodies: {
        b2: {
          regionMap: {
            regions: [
              { id: "r-low", name: "Shoals", terrain: "land", population: 120 },
              { id: "r-high", name: "Capital", terrain: "land", population: 5000 }
            ]
          }
        }
      }
    };
    expect(resolveMainWorldAnchor({ homeworldId: "b1", society })).toEqual({
      kind: "region",
      bodyId: "b2",
      regionId: "r-high"
    });
  });

  it("auto-populates HQ and active outposts onto Main World at full Sector scale and removes departed ones", () => {
    const faction = makeTestSectorFaction();
    const pillagedOutpost: Faction = makeTestSectorFaction({
      i: 8,
      name: "Burned Guild",
      hq: { ...faction.hq, burgId: 100 },
      outposts: [
        {
          cell: 12,
          burgId: 42,
          tier: 1,
          influence: 20,
          secrecy: 20,
          establishedYear: 100,
          pillaged: true,
          teams: [],
          buildings: []
        }
      ]
    });

    const base: SystemDowntimeState = { organizations: [], buildings: [] };
    const mainWorldAnchor = { kind: "region" as const, bodyId: "planet-1", regionId: "reg-1" };

    // HQ burg 42 receives full-scale (100x) mirror on Main World; pillaged outpost at 42 is skipped
    const atHq = reconcileSectorOrgsForSystem(base, {
      burgId: 42,
      sectorFactions: [faction, pillagedOutpost],
      mainWorldAnchor,
      patronPolityId: "pol-1"
    });
    expect(atHq.organizations).toHaveLength(1);
    const hqOrg = atHq.organizations[0]!;
    expect(hqOrg.sectorFactionId).toBe(7);
    expect(hqOrg.scale).toBe(100);
    expect(hqOrg.sectorShare).toBe(100);
    expect(hqOrg.anchor).toEqual(mainWorldAnchor);
    expect(hqOrg.buildingIds).toHaveLength(2);
    expect(hqOrg.lock).toBe(false);

    // Outpost burg 99 also auto-populates on its Main World
    const atOutpost = reconcileSectorOrgsForSystem(base, {
      burgId: 99,
      sectorFactions: [faction],
      mainWorldAnchor
    });
    expect(atOutpost.organizations).toHaveLength(1);
    expect(atOutpost.organizations[0]!.buildingIds).toHaveLength(1);
    expect(atOutpost.organizations[0]!.teams).toHaveLength(1);

    // Sector updates propagate cleanly while unlocked; departed Sector Orgs disappear
    const updatedFaction = makeTestSectorFaction({ name: "Starlight Directorate", scale: 1000 });
    const synced = reconcileSectorOrgsForSystem(atHq, {
      burgId: 42,
      sectorFactions: [updatedFaction],
      mainWorldAnchor
    });
    expect(synced.organizations[0]!.name).toBe("Starlight Directorate");
    expect(synced.organizations[0]!.scale).toBe(1000);

    const departed = reconcileSectorOrgsForSystem(synced, {
      burgId: 42,
      sectorFactions: [],
      mainWorldAnchor
    });
    expect(departed.organizations).toHaveLength(0);
    expect(departed.buildings).toHaveLength(0);
  });

  it("computes Split % purely from manpower & buildings summing strictly to 100%", () => {
    expect(
      computeSplitShares([
        { staff: 300, buildingCount: 1 },
        { staff: 200, buildingCount: 1 }
      ])
    ).toEqual([55, 45]); // 0.5*(0.6) + 0.5*(0.5) = 0.55; 0.5*(0.4) + 0.5*(0.5) = 0.45

    expect(
      computeSplitShares([
        { staff: 100, buildingCount: 0 },
        { staff: 100, buildingCount: 0 },
        { staff: 100, buildingCount: 0 }
      ])
    ).toEqual([33.4, 33.3, 33.3]);
  });

  it("validates manpower & building totals strictly, applies split across locations, scales gp yields, and merges back on slice delete", () => {
    const faction = makeTestSectorFaction();
    const scale = 100;
    const targets = sectorSiteTeamTargets(faction.hq, scale);
    const reqStaff = targets[0]!.totalStaff; // Soldiers sizePeople (5) * 100 = 500
    expect(reqStaff).toBe(500);
    const secBlds = [
      { id: "sec-bld-7-1", name: "Trade Spire" },
      { id: "sec-bld-7-2", name: "Customs Depot" }
    ];
    const mainAnchor = { kind: "region" as const, bodyId: "planet-1", regionId: "reg-1" };
    const beltAnchor = { kind: "node" as const, nodeId: "belt-1" };

    // Rejects under-allocated manpower and duplicate/missing buildings
    const bad = validateSectorOrgSplit(targets, secBlds, [
      { anchor: mainAnchor, teamStaff: { t1: 200 }, buildingIds: ["sec-bld-7-1"] },
      { anchor: beltAnchor, teamStaff: { t1: 100 }, buildingIds: ["sec-bld-7-1"] }
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.errors.some(e => e.includes("unallocated"))).toBe(true);
    expect(bad.errors.some(e => e.includes("Duplicate"))).toBe(true);
    expect(bad.errors.some(e => e.includes("Unassigned"))).toBe(true);

    // Valid split: 300 staff + 1 bld on Main World, 200 staff + 1 bld on Asteroid Belt -> 55% / 45%
    const rows = [
      { anchor: mainAnchor, teamStaff: { t1: 300 }, buildingIds: ["sec-bld-7-1"] },
      { anchor: beltAnchor, teamStaff: { t1: 200 }, buildingIds: ["sec-bld-7-2"] }
    ];
    const good = validateSectorOrgSplit(targets, secBlds, rows);
    expect(good.valid).toBe(true);
    expect(good.computedShares).toEqual([55, 45]);

    const initial = reconcileSectorOrgsForSystem(
      { organizations: [], buildings: [] },
      { burgId: 42, sectorFactions: [faction], mainWorldAnchor: mainAnchor }
    );
    const baseBreak = computeOrganizationBreakdown(
      initial.organizations,
      initial.buildings,
      initial.organizations[0]!.id,
      scale
    );

    const splitState = applySectorOrgSplit(initial, {
      faction,
      node: faction.hq,
      scale,
      rows,
      patronPolityId: "pol-1"
    });
    expect(splitState.organizations).toHaveLength(2);
    expect(splitState.organizations[0]!.sectorShare).toBe(55);
    expect(splitState.organizations[1]!.sectorShare).toBe(45);
    expect(splitState.organizations[1]!.parentOrgId).toBe(splitState.organizations[0]!.id);
    expect(sectorOrgAllocationStatus(splitState, faction, faction.hq).valid).toBe(true);

    // gp earnings of each slice and daily wages scale by computed sectorShare
    const unscaledSlice: SystemOrganization = { ...splitState.organizations[0]!, sectorShare: 100 };
    const b0Unscaled = computeOrganizationBreakdown(
      [unscaledSlice],
      splitState.buildings,
      splitState.organizations[0]!.id,
      scale
    );
    const b0 = computeOrganizationBreakdown(
      splitState.organizations,
      splitState.buildings,
      splitState.organizations[0]!.id,
      scale
    );
    const b1 = computeOrganizationBreakdown(
      splitState.organizations,
      splitState.buildings,
      splitState.organizations[1]!.id,
      scale
    );
    expect(b0.take10GpPerDay).toBeCloseTo(b0Unscaled.take10GpPerDay * 0.55, 5);
    expect(b0.dailyManagerWageGp).toBeCloseTo(baseBreak.dailyManagerWageGp * 0.55, 5);
    expect(b0.headcount + b1.headcount).toBe(500);

    // Removing the Belt slice automatically returns its staff, building, and 100% Share back to Main World
    const mergedBack = removeSystemOrgSlice(splitState, splitState.organizations[1]!.id, mainAnchor);
    expect(mergedBack.organizations).toHaveLength(1);
    const restored = mergedBack.organizations[0]!;
    expect(restored.sectorShare).toBe(100);
    expect(restored.buildingIds).toHaveLength(2);
    expect(mergedBack.buildings.every(b => b.anchor.kind === "region")).toBe(true);
    expect(sectorOrgAllocationStatus(mergedBack, faction, faction.hq)).toEqual({
      valid: true,
      allocatedStaff: 500,
      requiredStaff: 500,
      allocatedBuildings: 2,
      requiredBuildings: 2
    });

    // Explicit re-merge works as well
    const remerged = remergeSectorOrgSplit(splitState, { faction, node: faction.hq, mainWorldAnchor: mainAnchor });
    expect(remerged.organizations).toHaveLength(1);
    expect(remerged.organizations[0]!.sectorShare).toBe(100);
    expect(remerged.organizations[0]!.lock).toBe(false);
  });
});

function makeOrgTestSociety(settingId = "verse", habitableRegions = true): SystemSociety {
  return {
    settingId,
    cradleBodyId: "planet-1",
    cultures: [{ id: "c1", name: "Solar", color: "#38bdf8" }],
    effectiveBodies: [
      {
        id: "planet-1",
        name: "Prime",
        colonizable: habitableRegions,
        archetype: habitableRegions ? "terran" : "barren"
      },
      {
        id: "planet-2",
        name: "Reach",
        colonizable: habitableRegions,
        archetype: habitableRegions ? "terran" : "barren"
      }
    ],
    bodies: habitableRegions
      ? {
          "planet-1": {
            cultures: [{ cultureId: "c1", share: 1 }],
            polities: [{ id: "p1", cultureId: "c1" }],
            regionMap: { regions: [{ id: "reg-1", name: "Core", population: 500, stateId: "p1", cultureId: "c1" }] }
          },
          "planet-2": {
            cultures: [{ cultureId: "c1", share: 1 }],
            polities: [{ id: "p2", cultureId: "c1" }],
            regionMap: { regions: [{ id: "reg-2", name: "Outpost", population: 120, stateId: "p2", cultureId: "c1" }] }
          }
        }
      : {
          "planet-1": { cultures: [], polities: [] },
          "planet-2": { cultures: [], polities: [] }
        },
    belts: { "belt-1": { cultures: [], polities: [{ id: "p1", cultureId: "c1" }], population: 40 } },
    structures: { "hook-struct-1": { cultures: [], polities: [{ id: "p1", cultureId: "c1" }], population: 25 } }
  } as unknown as SystemSociety;
}

describe("hook- and tag-driven system organizations", () => {
  const belts = [{ id: "belt-1", name: "Outer Belt" }] as unknown as Belt[];
  const structures = [
    { id: "hook-struct-1", name: "Freeport Belt Station", kind: "station", anchor: { type: "belt", beltId: "belt-1" } }
  ] as unknown as SystemStructure[];

  it("seeds pirate-port + relic-cultists orgs with distinct anchors and source-keyed ids", () => {
    const state = generateSystemOrganizations({
      systemSeed: "pirate-seed",
      society: makeOrgTestSociety("verse"),
      belts,
      structures,
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"]
    });

    expect(state.organizations.map(o => o.id)).toEqual(["sys-org-hook-1", "sys-org-tag-relic-cultists-1"]);
    expect(state.organizations.every(o => o.lock === false)).toBe(true);
    const pirate = state.organizations[0]!;
    const cult = state.organizations[1]!;
    expect(pirate.templateId).toBe("ship_crew");
    expect(cult.templateId).toBe("cult");
    expect(pirate.managers?.[0]?.managerId).toBe("captain");
    expect(cult.managers?.[0]?.managerId).toBe("abbot");
    expect(state.buildings.filter(b => pirate.buildingIds.includes(b.id)).map(b => b.templateId)).toEqual([
      "black_market",
      "warship"
    ]);
    // Hook org favors station/belt offworld node while tag org spreads to secondary region
    expect(resolveAnchorNodeId(pirate.anchor)).not.toBe(resolveAnchorNodeId(cult.anchor));
  });

  it("reskins packages and facility names according to settingId and falls back cleanly on void systems", () => {
    const fantasy = generateSystemOrganizations({
      systemSeed: "void-org",
      society: makeOrgTestSociety("fantasy", false),
      belts,
      structures,
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"]
    });
    const verse = generateSystemOrganizations({
      systemSeed: "void-org",
      society: makeOrgTestSociety("verse", false),
      belts,
      structures,
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"]
    });

    expect(fantasy.organizations).toHaveLength(2);
    expect(verse.organizations).toHaveLength(2);
    const fantasyFacility = fantasy.buildings.find(b => b.id === "sys-org-hook-1-bld-1")?.name;
    const verseFacility = verse.buildings.find(b => b.id === "sys-org-hook-1-bld-1")?.name;
    expect(fantasyFacility).not.toBe(verseFacility);
    const validNodes = new Set(["planet-1", "planet-2", "belt-1", "hook-struct-1"]);
    expect(verse.organizations.every(o => validNodes.has(resolveAnchorNodeId(o.anchor)))).toBe(true);
  });

  it("preserves legacy recipe for standalone (no hook/tags) and Sol systems", () => {
    const legacy = generateSystemOrganizations({
      systemSeed: "legacy-sys",
      society: makeOrgTestSociety("fantasy"),
      belts,
      structures
    });
    expect(legacy.organizations.map(o => o.templateId)).toContain("artisans_guild");

    const sol = generateSystemOrganizations({
      systemSeed: "sol-sys",
      society: makeOrgTestSociety("verse"),
      belts,
      structures,
      systemHook: "pirate-port",
      worldTags: ["relic-cultists"],
      isSolPreset: true
    });
    expect(sol.organizations.map(o => o.templateId)).toContain("artisans_guild");
    expect(sol.organizations.some(o => o.id.startsWith("sys-org-hook-"))).toBe(false);
  });
});
