import { describe, expect, it } from "vitest";
import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import { isGeneratedStructureId, seedSystemStructures } from "@/model/system/system-structures";

function body(id: string, name: string, archetype: string): CelestialBody {
  return { id, name, archetype, kind: "planet", orbit: { aAU: 1 } } as unknown as CelestialBody;
}

function belt(id: string, name: string): Belt {
  return { id, name, innerAU: 2.2, outerAU: 2.8, composition: "silicate", density: "moderate" } as Belt;
}

describe("seedSystemStructures", () => {
  it("skips seeding for standalone systems (no hook/tags) and Sol presets", () => {
    const bodies = [body("earth", "Terra", "terran")];
    expect(seedSystemStructures({ systemSeed: "s1", bodies, belts: [], homeworldId: "earth" })).toEqual([]);
    expect(
      seedSystemStructures({
        systemSeed: "s1",
        systemHook: "fleet-anchorage",
        worldTags: ["major-spaceyard"],
        bodies,
        belts: [],
        homeworldId: "earth",
        isSolPreset: true
      })
    ).toEqual([]);
  });

  it("merges fleet-anchorage + major-spaceyard into one upgraded shipyard without duplicating role+status", () => {
    const bodies = [body("p1", "Haven", "terran"), body("p2", "Boreas", "ice_world")];
    const stations = seedSystemStructures({
      systemSeed: "anchorage-seed",
      systemHook: "fleet-anchorage",
      worldTags: ["major-spaceyard"],
      bodies,
      belts: [],
      homeworldId: "p1"
    });

    const shipyards = stations.filter(s => s.role === "shipyard");
    const citadels = stations.filter(s => s.role === "citadel");
    expect(citadels).toHaveLength(1);
    expect(shipyards).toHaveLength(1);
    expect(shipyards[0]!.tier).toBe("citadel");
    expect(citadels[0]!.id).toBe("hook-struct-1");
    expect(shipyards[0]!.id).toBe("hook-struct-2");
    expect(stations.every(s => s.lock === false && isGeneratedStructureId(s.id))).toBe(true);
  });

  it("adds tag-keyed stations such as abandoned-colony derelict habitat alongside hook stations", () => {
    const bodies = [body("p1", "Reach", "terran")];
    const stations = seedSystemStructures({
      systemSeed: "colony-seed",
      systemHook: "mining-concern",
      worldTags: ["abandoned-colony"],
      bodies,
      belts: [belt("b1", "Reach Belt")],
      homeworldId: "p1"
    });

    expect(stations).toHaveLength(2);
    const mining = stations.find(s => s.role === "mining")!;
    const derelict = stations.find(s => s.role === "habitat")!;
    expect(mining.id).toBe("hook-struct-1");
    expect(mining.anchor).toEqual({ type: "belt", beltId: "b1" });
    expect(derelict.id).toBe("tag-struct-abandoned-colony-1");
    expect(derelict.status).toBe("derelict");
  });

  it("falls back cleanly to body or star orbits on beltless and bodyless void systems", () => {
    const singleBody = [body("p1", "Airless Rock", "barren")];
    const onBodyFallback = seedSystemStructures({
      systemSeed: "void-rock",
      systemHook: "mining-concern",
      bodies: singleBody,
      belts: [],
      homeworldId: "p1"
    });
    expect(onBodyFallback).toHaveLength(1);
    expect(onBodyFallback[0]!.anchor).toEqual({ type: "body", parentId: "p1", zone: "high" });

    const pureVoid = seedSystemStructures({
      systemSeed: "void-empty",
      systemHook: "way-station",
      worldTags: ["pirate-port"],
      bodies: [],
      belts: [],
      homeworldId: ""
    });
    expect(pureVoid).toHaveLength(1);
    expect(pureVoid[0]!.anchor.type).toBe("star");
  });
});
