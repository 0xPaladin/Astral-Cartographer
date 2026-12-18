import { describe, expect, it } from "vitest";
import type { SystemModel } from "@/bridge/system/system-model";
import { DEVELOPMENTS, DEVELOPMENTS_BY_ID } from "@/data/developments";
import { STRUCTURES_BY_ID } from "@/data/kingmaker-structures";
import { DEVELOPMENT_ANCHOR_TYPES } from "@/types/development";
import {
  addDevelopment,
  adoptLegacyInstallations,
  defaultSeededDevelopments,
  developmentAnchorKey,
  developmentsForAnchor,
  developmentsWithTag,
  removeDevelopment,
  resolveDevelopments,
  resolveInstallationSummary,
  seedSystemDevelopments,
  updateDevelopment,
  validateDevelopmentAnchor
} from "./system-developments";

function host(): SystemModel {
  return {
    bodies: [{ id: "planet-1" }, { id: "planet-2" }],
    belts: [{ id: "belt-1" }],
    structures: [{ id: "struct-1" }],
    society: {
      bodies: {
        "planet-1": { regionMap: { regions: [{ id: "region-1" }] } }
      }
    },
    developments: []
  } as unknown as SystemModel;
}

describe("default seeded developments for unopened systems", () => {
  it("adds a spaceport with the burg's tier and mirrors legacy flags", () => {
    expect(defaultSeededDevelopments({ population: 0 })).toEqual([]);
    const major = defaultSeededDevelopments({ population: 250, capital: 1 });
    expect(major.map(entry => [entry.defId, entry.tier])).toEqual([["spaceport", "major"]]);

    const flagged = defaultSeededDevelopments({
      population: 2,
      port: 1,
      citadel: 1,
      walls: 1,
      plaza: 1,
      temple: 1,
      shanty: 1
    });
    expect(flagged.map(entry => entry.defId)).toEqual([
      "spaceport",
      "bastion",
      "shielding",
      "civicCore",
      "shrine",
      "drift"
    ]);
    expect(flagged.every(entry => entry.status === "active")).toBe(true);
    expect(flagged[0]!.tier).toBe("outpost");
  });
});

describe("system development catalog", () => {
  it("has unique ids, valid anchors and real kingdom links", () => {
    expect(new Set(DEVELOPMENTS.map(development => development.id)).size).toBe(DEVELOPMENTS.length);
    for (const development of DEVELOPMENTS) {
      expect(development.allowedAnchors.length).toBeGreaterThan(0);
      for (const anchor of development.allowedAnchors) expect(DEVELOPMENT_ANCHOR_TYPES).toContain(anchor);
      if (development.kingdomStructureId) expect(STRUCTURES_BY_ID[development.kingdomStructureId]).toBeDefined();
    }
    expect(Object.keys(DEVELOPMENTS_BY_ID)).toHaveLength(DEVELOPMENTS.length);
    expect(DEVELOPMENTS_BY_ID.hospital?.icon).toBe("icon-hospital");
    expect(DEVELOPMENTS_BY_ID.habitatCluster?.icon).toBe("icon-home");
    expect(DEVELOPMENTS_BY_ID.refinery?.icon).toBe("icon-cog");
    expect(DEVELOPMENTS_BY_ID.shipyard?.icon).toBe("icon-ship");
  });
});

describe("system development anchors", () => {
  it("keys every anchor stably", () => {
    expect(developmentAnchorKey({ type: "region", bodyId: "planet-1", regionId: "region-1" })).toBe(
      "region:planet-1/region-1"
    );
    expect(developmentAnchorKey({ type: "belt", beltId: "belt-1" })).toBe("belt:belt-1");
    expect(developmentAnchorKey({ type: "structure", structureId: "struct-1" })).toBe("structure:struct-1");
    expect(developmentAnchorKey({ type: "body", bodyId: "planet-1", zone: "high" })).toBe("body:planet-1/high");
    expect(developmentAnchorKey({ type: "star", orbitAU: 1.2 })).toBe("star:1.2");
  });

  it("validates every anchor type against the live model", () => {
    const model = host();
    expect(validateDevelopmentAnchor({ type: "region", bodyId: "planet-1", regionId: "region-1" }, model)).toBeNull();
    expect(validateDevelopmentAnchor({ type: "region", bodyId: "planet-1", regionId: "nope" }, model)).toBe(
      "Unknown region"
    );
    expect(validateDevelopmentAnchor({ type: "region", bodyId: "nope", regionId: "region-1" }, model)).toBe(
      "Unknown body"
    );
    expect(validateDevelopmentAnchor({ type: "belt", beltId: "belt-1" }, model)).toBeNull();
    expect(validateDevelopmentAnchor({ type: "belt", beltId: "nope" }, model)).toBe("Unknown belt");
    expect(validateDevelopmentAnchor({ type: "structure", structureId: "struct-1" }, model)).toBeNull();
    expect(validateDevelopmentAnchor({ type: "structure", structureId: "nope" }, model)).toBe("Unknown structure");
    expect(validateDevelopmentAnchor({ type: "body", bodyId: "planet-1", zone: "low" }, model)).toBeNull();
    expect(validateDevelopmentAnchor({ type: "body", bodyId: "nope", zone: "low" }, model)).toBe("Unknown body");
    expect(validateDevelopmentAnchor({ type: "star", orbitAU: 1.2 }, model)).toBeNull();
    expect(validateDevelopmentAnchor({ type: "star", orbitAU: 0 }, model)).toBe("Orbit must be positive");
  });
});

describe("system development operations", () => {
  it("adds a development with a stable id and manual lock by default", () => {
    const model = addDevelopment(host(), {
      defId: "spaceport",
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" }
    });
    expect(model.developments).toHaveLength(1);
    expect(model.developments[0]).toMatchObject({
      id: "dev-1",
      defId: "spaceport",
      status: "active",
      lock: true,
      source: "manual"
    });
  });

  it("rejects an invalid host, a disallowed anchor and a duplicate template", () => {
    const base = host();
    expect(
      addDevelopment(base, { defId: "spaceport", anchor: { type: "structure", structureId: "nope" } }).developments
    ).toHaveLength(0);
    expect(
      addDevelopment(base, { defId: "landingPier", anchor: { type: "star", orbitAU: 1 } }).developments
    ).toHaveLength(0);

    const withPort = addDevelopment(base, {
      defId: "spaceport",
      anchor: { type: "belt", beltId: "belt-1" }
    });
    expect(
      addDevelopment(withPort, { defId: "spaceport", anchor: { type: "belt", beltId: "belt-1" } }).developments
    ).toHaveLength(1);
  });

  it("allows multiple copies for templates that opt in", () => {
    let model = addDevelopment(host(), { defId: "drift", anchor: { type: "belt", beltId: "belt-1" } });
    model = addDevelopment(model, { defId: "drift", anchor: { type: "belt", beltId: "belt-1" } });
    expect(model.developments).toHaveLength(2);
  });

  it("updates and removes developments, tombstoning generated records", () => {
    const model = addDevelopment(host(), {
      defId: "shrine",
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" }
    });
    const updated = updateDevelopment(model, "dev-1", { name: "Relay Shrine", status: "construction" });
    expect(updated.developments[0]).toMatchObject({ name: "Relay Shrine", status: "construction" });

    const invalid = updateDevelopment(updated, "dev-1", { anchor: { type: "belt", beltId: "nope" } });
    expect(invalid.developments[0]!.anchor).toEqual({ type: "region", bodyId: "planet-1", regionId: "region-1" });

    expect(removeDevelopment(updated, "dev-1").developments).toHaveLength(0);
    const generated = { ...updated, developments: [{ ...updated.developments[0]!, source: "generated" as const }] };
    expect(removeDevelopment(generated, "dev-1").developments[0]!.removed).toBe(true);
  });

  it("filters by anchor and tag", () => {
    const model = addDevelopment(host(), { defId: "spaceport", anchor: { type: "belt", beltId: "belt-1" } });
    expect(developmentsForAnchor(model, { type: "belt", beltId: "belt-1" })).toHaveLength(1);
    expect(developmentsWithTag(model, "port")).toHaveLength(1);
    expect(developmentsWithTag(model, "faith")).toHaveLength(0);
  });

  it("resolves installation icons from developments with a legacy fallback", () => {
    const base = host();
    const legacy = resolveInstallationSummary(base, { capital: 1, port: 1, citadel: 1 });
    expect(legacy.capital).toMatchObject({ active: true, legacy: true, count: 0 });
    expect(legacy.port).toMatchObject({ active: true, legacy: true, count: 0 });
    expect(legacy.temple.active).toBe(false);

    let model = addDevelopment(base, {
      defId: "shrine",
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" },
      status: "active"
    });
    model = addDevelopment(model, {
      defId: "temple",
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" },
      status: "active"
    });
    const summary = resolveInstallationSummary(model, {});
    expect(summary.temple).toMatchObject({ active: true, legacy: false, count: 2 });
    expect(summary.temple.names).toEqual(["Shrine", "Temple"]);

    const construction = addDevelopment(base, {
      defId: "shrine",
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" },
      status: "construction"
    });
    expect(resolveInstallationSummary(construction, {}).temple.active).toBe(false);
  });

  it("reskins installation summary names from the active setting and keeps authored names", () => {
    const previous = globalThis.options;
    try {
      globalThis.options = { generation: { setting: "astralTrek" } } as typeof options;
      let model = addDevelopment(host(), {
        defId: "shrine",
        anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" },
        status: "active"
      });
      expect(resolveInstallationSummary(model, {}).temple.names).toEqual(["Memorial Beacon"]);

      model = addDevelopment(host(), {
        defId: "spaceport",
        anchor: { type: "belt", beltId: "belt-1" },
        status: "active"
      });
      expect(resolveInstallationSummary(model, {}).port.names).toEqual(["Spaceport"]);

      const custom = addDevelopment(host(), {
        defId: "shrine",
        name: "Our Beacon",
        anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" },
        status: "active"
      });
      expect(resolveInstallationSummary(custom, {}).temple.names).toEqual(["Our Beacon"]);
    } finally {
      if (previous === undefined) Reflect.deleteProperty(globalThis, "options");
      else globalThis.options = previous;
    }
  });

  it("adopts legacy FMG flags once and leaves the capital as a status", () => {
    const burg = { capital: 1, port: 1, citadel: 1, walls: 1, plaza: 1, temple: 1, shanty: 1 };
    const adopted = adoptLegacyInstallations(host(), burg);
    expect(adopted.developments).toHaveLength(6);
    expect(adopted.developments.every(development => development.source === "legacy")).toBe(true);
    expect(adopted.developments.every(development => development.lock)).toBe(true);
    expect(adopted.developments.map(development => development.defId)).toEqual([
      "spaceport",
      "bastion",
      "shielding",
      "civicCore",
      "shrine",
      "drift"
    ]);
    expect(adoptLegacyInstallations(adopted, burg).developments).toHaveLength(6);
  });

  it("normalizes saved records and drops removed, duplicate and unknown templates", () => {
    const input = [
      {
        id: "dev-1",
        defId: "spaceport",
        name: "  Port  ",
        anchor: { type: "belt" as const, beltId: "belt-1" },
        status: "active" as const
      },
      { id: "dev-1", defId: "shrine", anchor: { type: "belt" as const, beltId: "belt-1" }, status: "active" as const },
      { id: "dev-2", defId: "nope", anchor: { type: "belt" as const, beltId: "belt-1" }, status: "active" as const },
      {
        id: "dev-3",
        defId: "shrine",
        anchor: { type: "belt" as const, beltId: "belt-1" },
        status: "active" as const,
        removed: true
      }
    ];
    const resolved = resolveDevelopments(input);
    expect(resolved).toHaveLength(1);
    expect(resolved[0]!.name).toBe("Port");
  });

  it("seeds initial developments when anything besides the star is present", () => {
    const bareStar = { ...host(), bodies: [], belts: [], structures: [] };
    expect(seedSystemDevelopments(bareStar, { port: 1 }).developments).toHaveLength(0);

    const withBodyNoFlags = seedSystemDevelopments(host(), {});
    expect(withBodyNoFlags.developments).toHaveLength(1);
    expect(withBodyNoFlags.developments[0]!.source).toBe("generated");
    expect(withBodyNoFlags.developments[0]!.lock).toBe(false);

    const withBeltOnly = { ...host(), bodies: [], structures: [] };
    expect(seedSystemDevelopments(withBeltOnly, {}).developments.map(d => d.defId)).toEqual(["mine"]);

    const withFlags = seedSystemDevelopments(host(), { port: 1, temple: 1 });
    expect(withFlags.developments.map(d => d.defId)).toEqual(["spaceport", "shrine"]);
    expect(withFlags.developments.every(d => d.source === "generated" && !d.lock)).toBe(true);
  });

  it("seeds a tiered spaceport in every inhabited system", () => {
    const station = seedSystemDevelopments(host(), { population: 5, spaceportTier: "station" });
    expect(station.developments).toHaveLength(1);
    expect(station.developments[0]).toMatchObject({
      defId: "spaceport",
      tier: "station",
      source: "generated",
      lock: false,
      anchor: { type: "region", bodyId: "planet-1", regionId: "region-1" }
    });

    const city = seedSystemDevelopments(host(), { population: 6, group: "city" });
    expect(city.developments[0]).toMatchObject({ defId: "spaceport", tier: "major" });

    const town = seedSystemDevelopments(host(), { population: 3, group: "town" });
    expect(town.developments[0]).toMatchObject({ defId: "spaceport", tier: "station" });

    const uninhabited = seedSystemDevelopments(host(), { population: 0 });
    expect(uninhabited.developments).toHaveLength(1);
    expect(uninhabited.developments[0]!.defId).not.toBe("spaceport");

    const flagged = seedSystemDevelopments(host(), {
      port: 1,
      population: 5,
      spaceportTier: "major",
      temple: 1
    });
    expect(flagged.developments.map(d => d.defId)).toEqual(["spaceport", "shrine"]);
    expect(flagged.developments[0]!.tier).toBe("major");

    const beltOnly = { ...host(), bodies: [], structures: [] };
    expect(seedSystemDevelopments(beltOnly, { population: 2, spaceportTier: "outpost" }).developments).toEqual([
      expect.objectContaining({ defId: "spaceport", tier: "outpost", anchor: { type: "belt", beltId: "belt-1" } })
    ]);
  });

  it("shows an inhabited system's spaceport before its model is seeded", () => {
    const summary = resolveInstallationSummary(host(), { spaceport: true });
    expect(summary.port).toMatchObject({ active: true, legacy: true, count: 0 });
  });

  it("seeds hook and tag developments, spreads tag regions to secondary regions, and merges with legacy flags", () => {
    const model = {
      ...host(),
      homeworldId: "planet-1",
      systemHook: "holy-world",
      worldTags: ["alien-ruins"],
      society: {
        bodies: {
          "planet-1": {
            regionMap: {
              regions: [
                { id: "region-1", population: 100 },
                { id: "region-2", population: 40 }
              ]
            }
          },
          "planet-2": { regionMap: { regions: [{ id: "region-3", population: 20 }] } }
        }
      }
    } as unknown as SystemModel;

    const seeded = seedSystemDevelopments(model, { port: 1 });
    expect(seeded.developments.map(d => d.id)).toEqual([
      "legacy-dev-port",
      "hook-dev-1",
      "hook-dev-2",
      "tag-dev-alien-ruins-1",
      "tag-dev-alien-ruins-2"
    ]);
    expect(seeded.developments.map(d => d.defId)).toEqual([
      "spaceport",
      "temple",
      "shrine",
      "ruinSite",
      "researchOutpost"
    ]);
    expect(seeded.developments.every(d => d.source === "generated" && d.lock === false)).toBe(true);
    // Tag region developments spread to secondary regions rather than clustering onto region-1
    const ruin = seeded.developments.find(d => d.id === "tag-dev-alien-ruins-1")!;
    expect(ruin.anchor).toEqual({ type: "region", bodyId: "planet-2", regionId: "region-3" });
  });

  it("falls back to stations, body orbits, and belts on uninhabitable void systems and skips tombstones", () => {
    const voidModel = {
      ...host(),
      homeworldId: "planet-1",
      habitable: false,
      systemHook: "holy-world",
      worldTags: ["alien-ruins"],
      society: { bodies: {} },
      developmentTombstones: [
        {
          id: "hook-dev-2",
          defId: "shrine",
          anchor: { type: "structure", structureId: "struct-1" },
          status: "active",
          removed: true
        }
      ]
    } as unknown as SystemModel;

    const seeded = seedSystemDevelopments(voidModel);
    expect(seeded.developments.some(d => d.id === "hook-dev-2")).toBe(false);
    // temple falls back from region to structure on void system; ruinSite falls back from region to body high orbit
    expect(seeded.developments.find(d => d.id === "hook-dev-1")?.anchor).toEqual({
      type: "structure",
      structureId: "struct-1"
    });
    expect(seeded.developments.find(d => d.id === "tag-dev-alien-ruins-1")?.anchor).toEqual({
      type: "body",
      bodyId: "planet-1",
      zone: "high"
    });
  });

  it("skips hook/tag seeding on Sol presets while preserving existing developments", () => {
    const sol = {
      ...host(),
      isSolPreset: true,
      systemHook: "holy-world",
      worldTags: ["alien-ruins"]
    } as unknown as SystemModel;
    const seeded = seedSystemDevelopments(sol);
    expect(seeded.developments.map(d => d.id)).toEqual(["seed-dev-fallback"]);
  });
});
