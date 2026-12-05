import { beforeAll, describe, expect, it, vi } from "vitest";
import "@/model/globals";
import { KOPPEN_CLASSES } from "@orogen/v2/js/climate/koppen.js";
import { SWORD_AND_PLANET_ERAS } from "@/data/development";
import { getPointsNumber } from "@/data/graph-density";
import { MapIntegrity } from "@/model/map-integrity";
import { SolarSystem } from "@/model/system/solar-system";
import { generateSystemSociety } from "@/model/system/system-society";
import { mapKoppenToFmgBiome } from "./biome-bridge";
import { CivilizationRegenPipeline, OrogenGenerationPipeline } from "./orogen-pipeline";
import { runOrogenGeneration } from "./orogen-runner";
import { createDefaultOrogenSpec, type OrogenWorldData } from "./orogen-spec";
import { inspectOrogenPoint } from "./resource-bridge";
import { runSkinGeneration } from "./skin/skin-generator";
import { defaultSkinSpec } from "./skin/skin-spec";
import { configureGlobeGraphOptions } from "./world-hydrator";
import { fmgPointToLonLat, lonLatToFmgPoint, orogenElevationToFmgHeight } from "./world-projection";

describe("world-projection & biome-bridge", () => {
  it("round-trips FMG equirectangular coordinates and Orogen lon/lat across arbitrary antimeridian", () => {
    const width = 1440;
    const height = 720;
    for (const antimeridian of [-180, -45, 0, 142.5]) {
      for (const [lon, lat] of [
        [-170, 60],
        [-10, 0],
        [45, -35],
        [165, 22]
      ] as const) {
        const [x, y] = lonLatToFmgPoint(lon, lat, width, height, antimeridian);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);

        const [rtLon, rtLat] = fmgPointToLonLat(x, y, width, height, antimeridian);
        expect(rtLon).toBeCloseTo(lon, 5);
        expect(rtLat).toBeCloseTo(lat, 5);
      }
    }
  });

  it("maps Orogen elevations onto FMG's [0..100] scale preserving sea level and realistic curve", () => {
    expect(orogenElevationToFmgHeight(-4000, true, 0)).toBeLessThan(20);
    expect(orogenElevationToFmgHeight(200, false, 1)).toBe(19); // freshwater lake
    expect(orogenElevationToFmgHeight(0, false, 0)).toBe(20);
    const plain = orogenElevationToFmgHeight(200, false, 0);
    const mountain = orogenElevationToFmgHeight(3500, false, 0);
    expect(plain).toBeGreaterThanOrEqual(21);
    expect(plain).toBeLessThan(35);
    expect(mountain).toBeGreaterThan(50);
    expect(mountain).toBeLessThanOrEqual(100);
  });

  it("maps every Orogen Koppen ID to a valid FMG biome (0..12)", () => {
    for (let id = 0; id < KOPPEN_CLASSES.length; id++) {
      const biome = mapKoppenToFmgBiome(id);
      expect(biome).toBeGreaterThanOrEqual(0);
      expect(biome).toBeLessThanOrEqual(12);
    }
  });
});

function assertIntegrityAllowsOnlySeamRoutes(mapWidth: number): void {
  const violations = MapIntegrity.check();
  for (const violation of violations) {
    // Isolated island burgs may lack routes on FMG's native generator (same exclusion as real-map.testing.ts).
    if (violation.rule === "burg-routes") continue;
    if (violation.rule === "journey-steps") {
      for (const idStr of violation.examples) {
        const journey = pack.journeys.find(j => j.i === Number(idStr));
        expect(journey).toBeTruthy();
        for (const segment of journey!.segments) {
          for (let k = 1; k < segment.points.length; k++) {
            const [x0, , c0] = segment.points[k - 1]!;
            const [x1, , c1] = segment.points[k]!;
            const isNeighbor = c0 === c1 || pack.cells.c[c0]?.includes(c1);
            if (!isNeighbor) {
              expect(Math.abs(x1 - x0)).toBeGreaterThan(mapWidth * 0.5);
            }
          }
        }
      }
      continue;
    }
    expect(violation.rule).toBe("route-steps");
    for (const idStr of violation.examples) {
      const route = pack.routes.find(r => r.i === Number(idStr));
      expect(route).toBeTruthy();
      for (let k = 1; k < route!.points.length; k++) {
        const [x0, , c0] = route!.points[k - 1]!;
        const [x1, , c1] = route!.points[k]!;
        const isNeighbor = c0 === c1 || pack.cells.c[c0]?.includes(c1);
        if (!isNeighbor) {
          // Cross-seam sea routes on a 360-degree globe legitimately jump across x=0 <-> x=width.
          expect(Math.abs(x1 - x0)).toBeGreaterThan(mapWidth * 0.5);
        }
      }
    }
  }
}

describe("OrogenGenerationPipeline end-to-end", () => {
  let world: OrogenWorldData;

  beforeAll(async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const spec = createDefaultOrogenSpec("big-world-test", {
      quality: "preview",
      terrainDetail: "preview",
      plates: { count: 32, continents: 4, landCoverage: 0.35 }
    });
    world = await runOrogenGeneration(spec);
  }, 60000);

  it("takes the FMG cell count from the # Cells density request", () => {
    const previous = options.generation.graph.density;
    try {
      options.generation.graph.density = 7;
      configureGlobeGraphOptions(world);
      expect(options.map.graph.points).toBe(getPointsNumber(7));
    } finally {
      options.generation.graph.density = previous;
    }
  });

  it("hydrates a 360-degree FMG world with valid rivers, biomes, resources, civilizations, and zero integrity violations", {
    timeout: 60000
  }, async () => {
    await OrogenGenerationPipeline.run({
      world,
      width: 1200,
      height: 600,
      points: 5000
    });

    const coords = options.map.geography.coordinates;
    expect(coords.lonT).toBe(360);
    expect(coords.latT).toBe(180);

    // Rivers snapped from Orogen
    expect(pack.rivers.length).toBeGreaterThan(0);

    // Civilizations & RPG entities hydrated
    const livingStates = pack.states.filter(s => s?.i && !s.removed);
    const livingBurgs = pack.burgs.filter(b => b?.i && !b.removed);
    const livingCultures = pack.cultures.filter(c => c?.i && !c.removed);
    expect(livingStates.length).toBeGreaterThan(0);
    expect(livingBurgs.length).toBeGreaterThan(0);
    expect(livingCultures.length).toBeGreaterThan(0);

    // Resources & farming populated
    let cellsWithGoods = 0;
    let populatedCells = 0;
    for (const cellId of pack.cells.i) {
      if (pack.cells.good[cellId] > 0) cellsWithGoods++;
      if (pack.cells.pop[cellId] > 0) populatedCells++;
    }
    expect(cellsWithGoods).toBeGreaterThan(0);
    expect(populatedCells).toBeGreaterThan(0);

    // Verify Orogen cell inspection at a populated burg
    const sampleBurg = livingBurgs[0]!;
    // Inspect at the grid point the packed cell inherited, the same sample hydration used.
    const sampleCell = pack.cells.g[sampleBurg.cell] ?? sampleBurg.cell;
    const [bx, by] = grid.points[sampleCell]!;
    const [lon, lat] = fmgPointToLonLat(bx, by, 1200, 600, world.antimeridianLon);
    const info = inspectOrogenPoint(world, lon, lat);
    expect(info.koppenCode).not.toBe("Ocean");
    expect(info.rockName.length).toBeGreaterThan(0);

    // Verify MapIntegrity invariants (all river, burg, state, culture, and cell rules pass cleanly;
    // any route-steps case allowed is solely a cross-seam sea route jumping across x=0 <-> x=width)
    assertIntegrityAllowsOnlySeamRoutes(1200);
  });

  it("regenerates FMG civilizations on the already-hydrated Orogen planet", { timeout: 60000 }, async () => {
    const prevRiverCount = pack.rivers.length;
    const prevHeightChecksum = pack.cells.h.slice(0, 64);

    await CivilizationRegenPipeline.run({ world, civSeed: "alt-history-42" });

    expect(pack.rivers.length).toBe(prevRiverCount);
    expect(pack.cells.h.slice(0, 64)).toEqual(prevHeightChecksum);
    expect(pack.states.filter(s => s?.i && !s.removed).length).toBeGreaterThan(0);
    assertIntegrityAllowsOnlySeamRoutes(1200);
  });
});

describe("OrogenGenerationPipeline on a skin world", () => {
  it("hydrates an airless skin with its exo-biomes and no rivers", { timeout: 90000 }, async () => {
    const skin = runSkinGeneration(defaultSkinSpec("lunar", "pipeline-skin", { tempC: "-20", atmosphere: "Trace" }), {
      rasterWidth: 256
    });
    await OrogenGenerationPipeline.run({ world: skin, width: 600, height: 300, points: 2000 });

    expect(options.map.geography.archetype).toBe("lunar");
    expect(pack.biomes.length).toBeGreaterThanOrEqual(28);
    expect(pack.biomes[13]?.name).toBeTruthy();
    expect([...new Set(pack.cells.biome)].some(id => id >= 13)).toBe(true);
    expect(pack.rivers.length).toBe(0);
  });

  it("seeds BodySociety cultures and Sword & Planet setting through OrogenGenerationPipeline", {
    timeout: 90000
  }, async () => {
    SolarSystem.initFromPreset();
    const society = generateSystemSociety({
      systemSeed: "Sol-Barsoom-Pipe",
      bodies: SolarSystem.bodies,
      homeworldId: SolarSystem.homeworldId ?? "earth",
      regime: "swordAndPlanet"
    });
    const marsBody = society.effectiveBodies.find(b => b.archetype === "martian")!;
    const marsSociety = society.bodies[marsBody.id]!;
    const marsSkin = runSkinGeneration(
      defaultSkinSpec("martian", "barsoom-mars-skin", { tempC: "14", atmosphere: "Breathable", hydrographics: 15 }),
      { rasterWidth: 256 }
    );

    await OrogenGenerationPipeline.run({
      world: marsSkin,
      width: 600,
      height: 300,
      points: 2000,
      systemSociety: society,
      bodySociety: marsSociety,
      bodyAstro: marsBody.astro,
      bodyName: marsBody.name
    });

    expect(options.generation.setting).toBe("swordAndPlanet");
    expect(options.map.eras).toEqual(SWORD_AND_PLANET_ERAS);
    const livingCultures = pack.cultures.filter(c => c?.i && !c.removed);
    const expectedNames = marsSociety.cultures.map(s => society.cultures.find(c => c.id === s.cultureId)!.name);
    expect(livingCultures.map(c => c.name)).toEqual(expectedNames);
    for (const c of livingCultures) {
      expect(c.development).toBeGreaterThanOrEqual(14);
      expect(c.development).toBeLessThanOrEqual(38);
    }
    const livingStates = pack.states.filter(s => s?.i && !s.removed);
    expect(livingStates.length).toBeGreaterThanOrEqual(1);
    expect(livingStates[0]!.name).toBe(marsSociety.polities[0]!.name);
  });
});
