// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createDefaultOrogenSpec, hashOrogenSpec, type OrogenSpec, type OrogenWorldData } from "@/bridge/orogen-spec";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import { AstralShellController } from "@/shell/shell-state";
import {
  ASTRAL_PERSISTENCE_VERSION,
  ASTRAL_RECORD_PREFIX,
  AstralSystemRecordSchema,
  buildEnvelopeFromSpec,
  extractAstralEnvelopeFromMapLines,
  notifyLoadedAstralEnvelope,
  parseAstralRecord,
  registerAstralPersistenceProvider,
  sanitizeMapCloneForSave,
  serializeAstralEnvelope,
  serializeCurrentAstralRecord,
  withEnvelopeOverride
} from "./world-persistence";

function makeStubWorld(seed = "PersistTest", antimeridianLon = 142.5): OrogenWorldData {
  const spec = createDefaultOrogenSpec(seed, {
    quality: "fast",
    plates: { count: 72, continents: 5, landCoverage: 0.32 },
    climate: { greenhouseWm2: 2.5, precipScale: 1.1 },
    antimeridianLon
  });
  return {
    kind: "orogen",
    cacheKey: hashOrogenSpec(spec),
    spec,
    numericSeed: 987654,
    antimeridianLon,
    mesh: {
      numCells: 4,
      xyz: new Float32Array(12),
      adjOffset: new Int32Array(5),
      adjList: new Int32Array(0)
    },
    heightKm: new Float32Array(4),
    shade: new Float32Array(4),
    raster: {
      w: 16,
      h: 8,
      heightM: new Int16Array(128),
      ocean: new Uint8Array(128),
      water: new Uint8Array(128),
      geology: null,
      farming: null
    },
    rivers: {
      start: new Int32Array([0]),
      lat: new Float32Array(0),
      lon: new Float32Array(0),
      q: new Float32Array(0),
      season: new Float32Array(0)
    },
    climate: {} as OrogenWorldData["climate"],
    stats: {},
    timingsMs: {}
  };
}

describe("world-persistence", () => {
  it("serializes and parses an Orogen envelope with under 2 KB overhead", () => {
    const world = makeStubWorld("compact-seed", 118.25);
    const envelope = buildEnvelopeFromSpec(world.spec, {
      painter: { layer: "koppen", palette: "etopo", season: "jul", shaded: false },
      mode: "globe3d",
      cloudsEnabled: false,
      overlayOpacity: 0.65,
      civCultures: 14,
      civStates: 24,
      civReligions: 9,
      civPremise: { oneCulturePerEmpire: true, atWar: { share: 0.5 } },
      livingWorld: true
    });

    const record = serializeAstralEnvelope(envelope);
    expect(record.startsWith(ASTRAL_RECORD_PREFIX)).toBe(true);
    expect(new Blob([record]).size).toBeLessThan(2048);

    const parsed = parseAstralRecord(record);
    expect(parsed).not.toBeNull();
    expect(parsed!.schemaVersion).toBe(ASTRAL_PERSISTENCE_VERSION);
    expect(parsed!.orogenSpec).toEqual(world.spec);
    expect(hashOrogenSpec(parsed!.orogenSpec!)).toBe(hashOrogenSpec(world.spec));
    expect(parsed!.painter?.layer).toBe("koppen");
    expect(parsed!.cloudsEnabled).toBe(false);
    expect(parsed!.overlayOpacity).toBe(0.65);
    expect(parsed!.civPremise).toEqual({ oneCulturePerEmpire: true, atWar: { share: 0.5 } });
    expect(parsed!.livingWorld).toBe(true);
  });

  it("keeps character power tiers when a system record is parsed", () => {
    const parsed = AstralSystemRecordSchema.parse({
      systemSeed: "tier-seed",
      activeBodyId: "body-1",
      charactersOverride: [
        {
          id: "sys-char-1",
          name: "Vex",
          birth: 990,
          roles: [],
          factionIds: [],
          powerTier: 5
        }
      ]
    });
    expect(parsed.charactersOverride?.[0].powerTier).toBe(5);
    expect(AstralSystemRecordSchema.parse({ systemSeed: "s", activeBodyId: "b" }).charactersOverride).toBeUndefined();
  });

  it("extracts Astral metadata cleanly without disturbing FMG records", () => {
    const world = makeStubWorld("map-lines", -44);
    const record = serializeAstralEnvelope(buildEnvelopeFromSpec(world.spec));
    const lines = ["1.158.0|license|2026-12-02", '{"seed":"1"}', "...", "snapshot-0", record];

    const { cleanLines, astral } = extractAstralEnvelopeFromMapLines(lines);
    expect(cleanLines).toEqual(["1.158.0|license|2026-12-02", '{"seed":"1"}', "...", "snapshot-0"]);
    expect(astral?.orogenSpec?.seed).toBe("map-lines");
    expect(astral?.orogenSpec?.antimeridianLon).toBe(-44);

    // Vanilla FMG files remain untouched with astral: null
    const vanilla = extractAstralEnvelopeFromMapLines(["1.158.0|license", "{}", "snapshot-0"]);
    expect(vanilla.astral).toBeNull();
    expect(vanilla.cleanLines).toHaveLength(3);

    // Corrupted Astral record never breaks map lines
    const corrupted = extractAstralEnvelopeFromMapLines(["line0", `${ASTRAL_RECORD_PREFIX}{not-json`]);
    expect(corrupted.astral).toBeNull();
    expect(corrupted.cleanLines).toEqual(["line0"]);
  });

  it("removes temporary #orogenBackdrop from cloned SVG during save", () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.innerHTML = `<g id="viewbox"><g id="orogenBackdrop"><image href="data:image/png;base64,AAA"/></g><g id="states"/></g>`;
    const clone = svg.cloneNode(true) as SVGSVGElement;

    sanitizeMapCloneForSave(clone);
    expect(clone.querySelector("#orogenBackdrop")).toBeNull();
    expect(clone.querySelector("#states")).not.toBeNull();
    expect(svg.querySelector("#orogenBackdrop")).not.toBeNull();
  });

  it("round-trips through AstralShellController without re-running civilization generation", async () => {
    const world = makeStubWorld("shell-roundtrip", 15.5);
    const generatePlanet = vi.fn(async (_spec: OrogenSpec) => world);
    const runFullPipeline = vi.fn(async () => {});

    const controllerA = new AstralShellController({ generatePlanet, runFullPipeline });
    const unregA = controllerA.registerPersistence();
    await controllerA.generateWorld("shell-roundtrip");
    controllerA.updateCivilizationOptions({ premise: { dominantPower: { share: 0.4 } } });
    controllerA.setPhysicalLayer({ layer: "geoDeposits", palette: "topographic" });
    controllerA.setOverlayOpacity(0.55);

    const savedLine = serializeCurrentAstralRecord();
    unregA();

    expect(savedLine).not.toBeNull();
    expect(runFullPipeline).toHaveBeenCalledTimes(1);

    const controllerB = new AstralShellController({ generatePlanet, runFullPipeline });
    const unregB = controllerB.registerPersistence();

    const { astral } = extractAstralEnvelopeFromMapLines(["header", savedLine!]);
    await notifyLoadedAstralEnvelope(astral);

    expect(generatePlanet).toHaveBeenCalledTimes(2);
    expect(generatePlanet.mock.calls[1]![0]).toEqual(world.spec);
    // Loading must preserve restored FMG pack/grid data instead of regenerating civilization
    expect(runFullPipeline).toHaveBeenCalledTimes(1);
    expect(controllerB.getState().world).toBe(world);
    expect(controllerB.getState().painter.layer).toBe("geoDeposits");
    expect(controllerB.getState().painter.palette).toBe("topographic");
    expect(controllerB.getState().overlayOpacity).toBe(0.55);
    expect(controllerB.getState().civPremise).toEqual({ dominantPower: { share: 0.4 } });

    // Loading a vanilla FMG map clears the active Orogen world cleanly
    await notifyLoadedAstralEnvelope(null);
    expect(controllerB.getState().world).toBeNull();
    expect(controllerB.getState().mode).toBe("map2d");
    unregB();
  });

  it("serializes a parked world under an explicit envelope", () => {
    const envelope = buildEnvelopeFromSpec(createDefaultOrogenSpec("parked-body"), {
      system: { systemSeed: "sys", activeBodyId: "planet-0" }
    });
    const record = withEnvelopeOverride(envelope, () => serializeCurrentAstralRecord());
    expect(record).not.toBeNull();
    const parsed = parseAstralRecord(record!);
    expect(parsed?.orogenSpec?.seed).toBe("parked-body");
    expect(parsed?.system?.systemSeed).toBe("sys");
  });

  it("carries the system record and rebuilds the system on load", async () => {
    const world = makeStubWorld("sys-load", 12.5);
    const generatePlanet = vi.fn(async () => world);
    const controller = new AstralShellController({ generatePlanet, runFullPipeline: vi.fn(async () => {}) });
    const unregister = controller.registerPersistence();
    const envelope = buildEnvelopeFromSpec(world.spec, {
      system: {
        systemSeed: "sys-load",
        starClass: "G",
        activeBodyId: "planet-0",
        homeworld: { bodyId: "planet-0", surface: { kind: "orogen", spec: world.spec } }
      }
    });
    const record = serializeAstralEnvelope(envelope);
    expect(new Blob([record]).size).toBeLessThan(3072);

    const parsed = parseAstralRecord(record)!;
    expect(parsed.system?.systemSeed).toBe("sys-load");
    expect(parsed.system?.homeworld?.surface.kind).toBe("orogen");

    await notifyLoadedAstralEnvelope(parsed);
    expect(controller.getState().system?.systemSeed).toBe("sys-load");
    expect(controller.getState().activeBodyId).toBe("planet-0");

    // Every opened world carries a recipe, and pins survive the round trip.
    const withRecipes = controller.getPersistenceEnvelope()!;
    const recipe = withRecipes.system!.worlds![0]!;
    expect(withRecipes.system!.worlds).toHaveLength(1);
    expect(recipe.bodyId).toBe("planet-0");
    expect(recipe.engine.map).toBeGreaterThanOrEqual(1);
    expect(recipe.hash).toMatch(/^[0-9a-f]+$/);
    controller.togglePin("planet-0");
    expect(controller.isPinned("planet-0")).toBe(true);

    const pinnedParsed = parseAstralRecord(serializeAstralEnvelope(controller.getPersistenceEnvelope()!))!;
    expect(pinnedParsed.system?.pinned).toEqual(["planet-0"]);
    await notifyLoadedAstralEnvelope(pinnedParsed);
    expect(controller.getState().pinned).toEqual(["planet-0"]);
    unregister();
  });

  it("round-trips custom system generation options, orbit overrides, and body archetypes", async () => {
    const world = makeStubWorld("sys-custom", 0);
    const envelope = buildEnvelopeFromSpec(world.spec, {
      system: {
        systemSeed: "sys-custom",
        starClass: "K",
        forceHabitable: false,
        planetCount: 4,
        orbitScale: 1.6,
        orbitOverrides: { "planet-0": 2.25 },
        bodyArchetypes: { "planet-0": "martian" },
        activeBodyId: "planet-0"
      }
    });
    const parsed = parseAstralRecord(serializeAstralEnvelope(envelope))!;
    expect(parsed.system?.forceHabitable).toBe(false);
    expect(parsed.system?.planetCount).toBe(4);
    expect(parsed.system?.orbitScale).toBe(1.6);
    expect(parsed.system?.orbitOverrides).toEqual({ "planet-0": 2.25 });
    expect(parsed.system?.bodyArchetypes).toEqual({ "planet-0": "martian" });
  });

  it("round-trips sector stat profiles and accepts old records without them", () => {
    const profile: StatProfile = {
      people: 1000,
      development: 60,
      stability: 0.7,
      prosperity: 0.6,
      product: 10_000,
      productPerPerson: 10,
      taxBurden: 0.1,
      corruption: 5,
      stabilityParts: {
        base: 0.5,
        prosperity: 0.2,
        court: 0,
        army: 0,
        remoteness: 0,
        diversity: 0,
        corruption: 0,
        burden: 0,
        overhead: 0,
        unrest: 0,
        adjustments: 0
      },
      living: {
        urban: null,
        rural: { people: 1000, needs: 0.9, comfort: 1.2, variety: 3, infrastructure: 0.4, prosperity: 0.6 }
      },
      authority: "sector",
      measured: true
    };
    const policy: PolityPolicy = {
      form: "Republic",
      salesTax: 0.1,
      pollTax: 2,
      marketFee: 5,
      budget: { court: 10, administration: 20, infrastructure: 30, military: 40, corruption: 5 },
      corruption: 5,
      stabilityAdjustments: [{ name: "Festival", value: 5 }],
      tariffs: [{ states: "all", goods: [1], rate: 0.1 }],
      treasury: 500
    };
    const world = makeStubWorld("sys-stats");
    const envelope = buildEnvelopeFromSpec(world.spec, {
      system: {
        systemSeed: "sys-stats",
        activeBodyId: "planet-0",
        sectorProfile: profile,
        sectorPolicy: policy
      }
    });
    const parsed = parseAstralRecord(serializeAstralEnvelope(envelope))!;
    expect(parsed.system?.sectorProfile).toEqual(profile);
    expect(parsed.system?.sectorPolicy).toEqual(policy);

    const old = parseAstralRecord(
      serializeAstralEnvelope(
        buildEnvelopeFromSpec(world.spec, { system: { systemSeed: "sys-stats", activeBodyId: "planet-0" } })
      )
    )!;
    expect(old.system?.sectorProfile).toBeUndefined();
    expect(old.system?.sectorPolicy).toBeUndefined();
  });

  it("persists an authored RegionMap inside a body override", () => {
    const bodyId = "planet-0";
    const regionMap = {
      bodyId,
      seed: "authored",
      detail: "authored" as const,
      regions: [
        {
          id: "region-0",
          x: 0,
          y: 0,
          areaKm2: 100,
          suitability: 80,
          terrain: "plain" as const,
          resource: "grainEngineered",
          produces: ["grainEngineered"],
          needs: ["electronics"],
          exportGoods: ["grainEngineered"],
          importGoods: ["electronics"],
          marketId: "region-0",
          production: { grainEngineered: 12 },
          demand: { electronics: 4 },
          stock: { grainEngineered: 3 },
          prosperity: 0.6,
          corruption: 0.22,
          offworldLinks: ["planet-1"],
          product: 24,
          neighbours: [],
          population: 10
        }
      ],
      burgs: [],
      cultures: ["culture-0"],
      states: [],
      routes: [],
      economy: {
        regime: "sectorColony" as const,
        source: "wildland" as const,
        goods: ["grainEngineered", "electronics"],
        markets: ["region-0"],
        trade: [{ fromRegionId: "region-0", toRegionId: "region-0", goodId: "grainEngineered", units: 2, cost: 0.5 }],
        measured: false
      },
      measured: false
    };
    const parsed = AstralSystemRecordSchema.parse({
      systemSeed: "authored-system",
      activeBodyId: bodyId,
      originEconomy: {
        burgId: 5,
        burgName: "New Earth",
        goods: [
          {
            key: "grain",
            name: "Grain",
            unit: "ton",
            kind: "raw",
            tags: ["food"],
            value: 2,
            icon: "goods-grain",
            color: "#aa8844",
            flow: "LOCAL",
            produced: 10,
            bought: 0,
            sold: 0,
            price: 2,
            stock: 3,
            demand: { food: 1 },
            deposits: 2,
            depositBiomes: { 4: 2 }
          }
        ]
      },
      societyOverride: {
        cradleBodyId: bodyId,
        cores: [bodyId],
        cultures: [],
        bodies: {
          [bodyId]: {
            bodyId,
            role: "cradle",
            effectiveArchetype: "terran",
            effectiveHI: 1,
            cultures: [],
            polities: [],
            targetStates: 0,
            targetBurgs: 1,
            population: 10,
            landAreaKm2: 100,
            detail: "authored",
            requestedBurgs: 1,
            producedBurgs: 0,
            requestedStates: 0,
            producedStates: 0,
            regionMap,
            regionMapAuthored: true,
            summary: ""
          }
        },
        belts: {},
        offworld: {
          gateways: {
            [bodyId]: {
              nodeId: bodyId,
              kind: "body",
              name: "Terra",
              orbitAU: 1,
              gravityCost: 1,
              offworldCapable: true,
              gateReason: "settled world",
              gatewayRegionIds: ["region-0"],
              exports: ["electronics"],
              imports: ["medicineAdvanced"],
              measured: true
            }
          },
          routes: [{ fromId: "planet-1", toId: bodyId, goodId: "medicineAdvanced", cost: 1.5 }]
        }
      }
    });
    expect(parsed.societyOverride?.bodies[bodyId]?.regionMap?.regions[0]?.id).toBe("region-0");
    expect(parsed.societyOverride?.bodies[bodyId]?.regionMapAuthored).toBe(true);
    const parsedRegionMap = parsed.societyOverride?.bodies[bodyId]?.regionMap;
    expect(parsedRegionMap?.regions[0]?.production?.grainEngineered).toBe(12);
    expect(parsedRegionMap?.regions[0]?.produces).toEqual(["grainEngineered"]);
    expect(parsedRegionMap?.regions[0]?.needs).toEqual(["electronics"]);
    expect(parsedRegionMap?.regions[0]?.prosperity).toBe(0.6);
    expect(parsedRegionMap?.regions[0]?.corruption).toBe(0.22);
    expect(parsedRegionMap?.regions[0]?.offworldLinks).toEqual(["planet-1"]);
    expect(parsedRegionMap?.economy?.regime).toBe("sectorColony");
    expect(parsedRegionMap?.economy?.source).toBe("wildland");
    expect(parsedRegionMap?.economy?.trade[0]?.goodId).toBe("grainEngineered");
    expect(parsed.societyOverride?.offworld?.gateways[bodyId]?.measured).toBe(true);
    expect(parsed.societyOverride?.offworld?.routes[0]?.goodId).toBe("medicineAdvanced");
    expect(parsed.originEconomy?.goods[0]).toMatchObject({
      key: "grain",
      flow: "LOCAL",
      produced: 10,
      deposits: 2,
      depositBiomes: { 4: 2 }
    });
  });

  it("persists authored bodies and body removals", () => {
    const astro = {
      kind: "planet" as const,
      parentSeed: null,
      seed: "custom/planet-0",
      i: 3,
      orbit: 9,
      eccentricity: 0.01,
      minorAxis: 9,
      insolation: 0.1,
      rmin: 0.9,
      rmax: 1.1,
      type: "rocky",
      radius: 6371,
      density: 5.5,
      hydrographics: 40,
      atmosphere: "Breathable",
      color: ["#345"],
      orbits: [],
      moons: [],
      moonHI: [[], [], [], [], []],
      periodDays: 1200,
      HI: 2,
      description: "cold",
      g: "1.00",
      albedo: 0.2,
      tempC: "-20.0",
      temp: "cold"
    };
    const parsed = AstralSystemRecordSchema.parse({
      systemSeed: "custom-bodies",
      activeBodyId: "custom-planet-1",
      customBodies: [
        {
          id: "custom-planet-1",
          name: "New Planet",
          kind: "planet",
          parentId: null,
          archetype: "terran",
          astro,
          orbit: { semiMajorAxisAU: 9, eccentricity: 0.01, angleRad: 0, periodDays: 1200 },
          colonizable: true,
          materialized: false
        }
      ],
      bodyOverrides: { "planet-1": { removed: true, lock: true } }
    });
    expect(parsed.customBodies?.[0]?.id).toBe("custom-planet-1");
    expect(parsed.bodyOverrides?.["planet-1"]?.removed).toBe(true);
  });

  it("round-trips beltOverrides, customBelts, non-planetoid structures and developments", () => {
    const world = makeStubWorld("sys-non-planetoids", 0);
    const envelope = buildEnvelopeFromSpec(world.spec, {
      system: {
        systemSeed: "sys-non-planetoids",
        activeBodyId: "planet-0",
        beltOverrides: {
          "belt-0": { name: "Kuiper Inner", composition: "icy", density: "sparse", lock: true }
        },
        customBelts: [
          { id: "belt-custom-1", name: "Debris Arc", innerAU: 2.1, outerAU: 2.4, composition: "debris", lock: true }
        ],
        structures: [
          {
            id: "struct-1",
            name: "Highport",
            kind: "station",
            anchor: { type: "body", parentId: "planet-0", zone: "high" },
            status: "active",
            role: "shipyard",
            tier: "citadel",
            gravity: "spin",
            lock: true
          },
          {
            id: "struct-2",
            name: "Masaq",
            kind: "orbital",
            anchor: { type: "star", orbitAU: 1.05 },
            status: "active",
            diameterKm: 3_000_000,
            widthKm: 2_000,
            gravityG: 1,
            atmosphere: "Breathable",
            hydrographics: 70,
            HI: 1,
            mapTopology: "strip2d",
            lock: true
          },
          {
            id: "struct-3",
            name: "Sol Swarm",
            kind: "dyson",
            anchor: { type: "star", orbitAU: 0.35 },
            status: "construction",
            variant: "swarm",
            completionPct: 40,
            lock: true
          }
        ],
        developments: [
          {
            id: "dev-1",
            defId: "spaceport",
            anchor: { type: "region", bodyId: "planet-0", regionId: "region-0" },
            status: "active",
            lock: true
          },
          {
            id: "dev-2",
            defId: "mine",
            anchor: { type: "belt", beltId: "belt-custom-1" },
            status: "construction",
            lock: true
          },
          {
            id: "dev-3",
            defId: "shipyard",
            anchor: { type: "structure", structureId: "struct-1" },
            status: "active",
            lock: true
          },
          {
            id: "dev-4",
            defId: "shrine",
            anchor: { type: "body", bodyId: "planet-0", zone: "high" },
            status: "active",
            lock: true
          },
          {
            id: "dev-5",
            defId: "temple",
            anchor: { type: "star", orbitAU: 1.2 },
            status: "planned",
            lock: true
          }
        ]
      }
    });
    const parsed = parseAstralRecord(serializeAstralEnvelope(envelope))!;
    expect(parsed.system?.beltOverrides).toEqual(envelope.system!.beltOverrides);
    expect(parsed.system?.customBelts).toEqual(envelope.system!.customBelts);
    expect(parsed.system?.structures).toEqual(envelope.system!.structures);
    expect(parsed.system?.developments).toEqual(envelope.system!.developments);
  });

  it("preserves sectorFactionId, sectorShare, and fractional team counts in system organizations schema", () => {
    const envelope = buildEnvelopeFromSpec(makeStubWorld("SplitOrgPersist").spec, {
      system: {
        systemSeed: "SplitOrgPersist/astral",
        activeBodyId: "planet-0",
        organizationsOverride: {
          organizations: [
            {
              id: "sec-org-9",
              name: "Orbital Guild",
              scale: 100,
              anchor: { kind: "node", nodeId: "planet-0" },
              sectorFactionId: 9,
              sectorShare: 55,
              color: "#38bdf8",
              icon: "★",
              allegiance: "chartered",
              teams: [{ id: "t1", teamId: "soldiers", targetCapital: "gp", count: 0.6 }],
              buildingIds: ["sec-bld-9-1"],
              lock: true
            }
          ],
          buildings: [
            {
              id: "sec-bld-9-1",
              name: "Foundry",
              anchor: { kind: "node", nodeId: "planet-0" },
              rooms: []
            }
          ]
        }
      }
    });
    const parsed = parseAstralRecord(serializeAstralEnvelope(envelope))!;
    const savedOrg = parsed.system?.organizationsOverride?.organizations[0];
    expect(savedOrg?.sectorFactionId).toBe(9);
    expect(savedOrg?.sectorShare).toBe(55);
    expect(savedOrg?.teams[0]?.count).toBe(0.6);
  });

  it("supports custom provider registration cleanup", () => {
    const unregister = registerAstralPersistenceProvider({
      getEnvelope: () => null,
      applyLoadedEnvelope: () => {}
    });
    unregister();
    expect(typeof unregister).toBe("function");
  });
});
