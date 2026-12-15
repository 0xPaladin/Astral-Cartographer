// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createDefaultOrogenSpec } from "../orogen-spec";
import { parseSectorFile, type SectorFile } from "./sector-file";
import { engineVersions, worldFingerprint } from "./world-recipe";

const spec = createDefaultOrogenSpec("Sector-1");
const recipe = {
  bodyId: "planet-0",
  surface: { kind: "orogen" as const, spec },
  civSeed: "civ-1",
  civ: {
    cultures: 12,
    states: 20,
    religions: 7,
    cultureSet: "world",
    setting: "fantasy",
    premise: {},
    density: 5,
    freeBurgs: 0,
    provincesRatio: 20,
    sizeVariety: 4,
    burgs: 1000,
    realmSkyBurgs: false,
    realmUnderdarkBurgs: false,
    realmUnderwaterBurgs: false,
    realmTitanBurgs: false,
    realmHordeBurgs: false,
    wanderers: 2,
    livingWorld: false
  },
  engine: engineVersions(),
  hash: worldFingerprint({ world: { kind: "orogen", spec } as never, civSeed: "civ-1" })
};

const snapshot = {
  bodyId: "planet-0",
  name: "Home",
  surface: recipe.surface,
  hash: recipe.hash,
  map: "__ASTRAL_OROGEN_V1__:{}\n1|seed"
};

const legacy = {
  schemaVersion: 1 as const,
  exportedAt: "2026-12-03T00:00:00.000Z",
  system: {
    systemSeed: "Sector-1",
    activeBodyId: "planet-0",
    homeworld: { bodyId: "planet-0", surface: recipe.surface },
    worlds: [recipe],
    pinned: ["planet-0"]
  },
  worlds: [snapshot]
};

const current: SectorFile = {
  schemaVersion: 2,
  exportedAt: "2026-12-04T00:00:00.000Z",
  chart: { seed: "Sector-1", map: "1|chart-map" },
  systems: [
    {
      key: "Sector-1/astral/system/1",
      burgId: 1,
      name: "Gant",
      options: { starClass: "G", forceHabitable: true, planetCount: 5, activeBodyId: "planet-0" },
      homeworld: { bodyId: "planet-0", surface: recipe.surface },
      recipes: [recipe],
      pinned: ["planet-0"]
    }
  ],
  worlds: [{ ...snapshot, systemKey: "Sector-1/astral/system/1" }]
};

describe("sector files", () => {
  it("upgrades a v1 single-system file to the v2 shape", () => {
    expect(parseSectorFile(JSON.stringify(legacy))).toEqual({
      schemaVersion: 2,
      exportedAt: legacy.exportedAt,
      systems: [
        {
          key: "Sector-1",
          options: { activeBodyId: "planet-0" },
          homeworld: legacy.system.homeworld,
          recipes: [recipe],
          pinned: ["planet-0"]
        }
      ],
      worlds: [{ ...snapshot, systemKey: "Sector-1" }]
    } as unknown as SectorFile);
  });

  it("parses a v2 file with a chart and several systems", () => {
    expect(parseSectorFile(JSON.stringify(current))).toEqual(current);
  });

  it("rejects newer schemas and malformed data", () => {
    expect(() => parseSectorFile(JSON.stringify({ ...current, schemaVersion: 3 }))).toThrow();
    expect(() => parseSectorFile(JSON.stringify({ ...current, worlds: [{ bodyId: "planet-0" }] }))).toThrow();
    expect(() => parseSectorFile(JSON.stringify({ ...current, systems: [{ key: "x" }] }))).toThrow();
  });

  it("rejects two snapshots of one body", () => {
    expect(() =>
      parseSectorFile(JSON.stringify({ ...current, worlds: [current.worlds[0], current.worlds[0]] }))
    ).toThrow();
  });

  it("rejects two systems with one key", () => {
    expect(() =>
      parseSectorFile(JSON.stringify({ ...current, systems: [current.systems[0], current.systems[0]] }))
    ).toThrow();
  });

  it("round-trips cultureRegime, coreWorlds, habitabilityBoost, societySeed, and portals in v2 and v1 sector files", () => {
    const withSociety: SectorFile = {
      ...current,
      systems: [
        {
          ...current.systems[0]!,
          options: {
            ...current.systems[0]!.options,
            cultureRegime: "swordAndPlanet",
            coreWorlds: "several",
            habitabilityBoost: true,
            societySeed: "Sector-1/rev/991122",
            portals: [{ id: "portal-1", fromBodyId: "planet-0", toBodyId: "planet-2", name: "Shortcut" }]
          }
        }
      ]
    };
    expect(parseSectorFile(JSON.stringify(withSociety))).toEqual(withSociety);

    const legacyWithSociety = {
      ...legacy,
      system: {
        ...legacy.system,
        cultureRegime: "nearFuture" as const,
        coreWorlds: "one" as const,
        habitabilityBoost: false,
        societySeed: "Sector-1/rev/445566",
        portals: [{ id: "portal-9", fromBodyId: "planet-0", toBodyId: "planet-1" }]
      }
    };
    const parsedLegacy = parseSectorFile(JSON.stringify(legacyWithSociety));
    expect(parsedLegacy.systems[0]!.options.cultureRegime).toBe("nearFuture");
    expect(parsedLegacy.systems[0]!.options.coreWorlds).toBe("one");
    expect(parsedLegacy.systems[0]!.options.habitabilityBoost).toBe(false);
    expect(parsedLegacy.systems[0]!.options.societySeed).toBe("Sector-1/rev/445566");
    expect(parsedLegacy.systems[0]!.options.portals).toEqual([
      { id: "portal-9", fromBodyId: "planet-0", toBodyId: "planet-1" }
    ]);
  });

  it("round-trips beltOverrides, customBelts, structures and developments in v2 sector files", () => {
    const withStructures: SectorFile = {
      ...current,
      systems: [
        {
          ...current.systems[0]!,
          options: {
            ...current.systems[0]!.options,
            beltOverrides: {
              "belt-0": { removed: true, lock: true }
            },
            customBelts: [
              {
                id: "belt-custom-1",
                name: "Forge Belt",
                innerAU: 1.8,
                outerAU: 2.2,
                composition: "metallic",
                lock: true
              }
            ],
            structures: [
              {
                id: "struct-1",
                name: "Ringworld Alpha",
                kind: "ringworld",
                anchor: { type: "star", orbitAU: 1 },
                status: "derelict",
                widthKm: 1_600_000,
                rimWallKm: 1_600,
                shadowSquares: true,
                atmosphere: "Breathable",
                hydrographics: 55,
                HI: 1,
                mapTopology: "strip2d",
                lock: true
              }
            ],
            developments: [
              {
                id: "dev-1",
                defId: "shrine",
                anchor: { type: "region", bodyId: "planet-0", regionId: "region-0" },
                status: "active",
                lock: true
              },
              {
                id: "dev-2",
                defId: "shipyard",
                anchor: { type: "structure", structureId: "struct-1" },
                status: "construction",
                lock: true
              }
            ]
          }
        }
      ]
    };
    expect(parseSectorFile(JSON.stringify(withStructures))).toEqual(withStructures);
  });

  it("round-trips mobile sector vessels across docked, deep space, and transit locations and rejects duplicates", () => {
    const withVessels: SectorFile = {
      ...current,
      vessels: [
        {
          id: "vessel-1",
          name: "Grand Horizon",
          vesselClass: "worldship",
          subClass: "Mk IV",
          status: "active",
          location: { kind: "system", burgId: 1, anchor: { type: "body", parentId: "planet-0", zone: "high" } },
          governance: "autonomous_ai",
          commandName: "Aegis Prime",
          lengthKm: 60,
          widthKm: 20,
          bays: 24,
          speedLyPerDay: 8,
          population: 500_000_000,
          capabilities: ["habitat", "shipyard", "foundry", "trade_hub"],
          stateId: 1,
          cultureId: 1,
          notes: "Mobile capital",
          lock: true
        },
        {
          id: "vessel-2",
          name: "Long Venture",
          vesselClass: "survey_cruiser",
          status: "active",
          location: { kind: "sector", x: 420.5, y: 180.25 },
          governance: "command_crew",
          lengthKm: 4,
          widthKm: 1.5,
          bays: 4,
          speedLyPerDay: 14,
          population: 15_000,
          capabilities: ["research", "diplomatic"]
        },
        {
          id: "vessel-3",
          name: "Star Forge",
          vesselClass: "foundry",
          status: "construction",
          location: { kind: "transit", fromBurgId: 1, toBurgId: 2, progress: 0.45 },
          governance: "council",
          lengthKm: 25,
          widthKm: 10,
          bays: 16,
          speedLyPerDay: 6,
          population: 2_000_000,
          capabilities: ["shipyard", "foundry"]
        }
      ]
    };

    expect(parseSectorFile(JSON.stringify(withVessels))).toEqual(withVessels);

    expect(() =>
      parseSectorFile(
        JSON.stringify({
          ...withVessels,
          vessels: [withVessels.vessels![0], withVessels.vessels![0]]
        })
      )
    ).toThrow();

    expect(() =>
      parseSectorFile(
        JSON.stringify({
          ...withVessels,
          vessels: [
            { ...withVessels.vessels![2], location: { kind: "transit", fromBurgId: 1, toBurgId: 2, progress: 1.5 } }
          ]
        })
      )
    ).toThrow();
  });
});
