import { generateCoarsePlates, projectCoarsePlates } from "@orogen/js/coarse-plates.js";
import { applyPlatePhysics } from "@orogen/js/plate-physics.js";
import { smoothAndReconnectPlates } from "@orogen/js/plates.js";
import { makeRng } from "@orogen/js/rng.js";
import { buildSphere, setDelaunator } from "@orogen/js/sphere-mesh.js";
import { seedOf } from "@orogen/v2/js/core/seed.js";
import { climateTransfers } from "@orogen/v2/js/evolution/climate-fields.js";
import { FARM_KEYS, finishPlanet, finishRaster, oceanMask, STAGES } from "@orogen/v2/js/finish/finish.js";
import { FINISH } from "@orogen/v2/js/finish/finish-config.js";
import { DRIVER_FIELDS, driverWidth } from "@orogen/v2/js/finish/finish-drivers.js";
import { finishConfigOf, finishOverrides } from "@orogen/v2/js/present/knobs.js";
import { finishFrame } from "@orogen/v2/js/present/layers.js";
import { presentLayout } from "@orogen/v2/js/present/layout.js";
import { buildPresentPlates } from "@orogen/v2/js/present/plates.js";
import {
  presentGroundOf,
  presentTerrainMesh,
  presentTerrainOverrides,
  presentWorld
} from "@orogen/v2/js/present/world.js";
import { terrainConfig } from "@orogen/v2/js/terrain/terrain-config.js";
import { terrainMesh } from "@orogen/v2/js/terrain/terrain-mesh.js";
import { hillshade } from "@orogen/v2/js/view/terrain-shade.js";
import Delaunator from "delaunator";
import {
  EARTH_SOLAR_CONSTANT_WM2,
  EARTH_TILT_DEG,
  findBestAntimeridianLon,
  hashOrogenSpec,
  normalizeOrogenSpec,
  type OrogenClimateData,
  type OrogenProgress,
  type OrogenRasterData,
  type OrogenRiversData,
  type OrogenSpec,
  type OrogenWorldData,
  simulationParams,
  terrainParams
} from "./orogen-spec";

setDelaunator(Delaunator);

/** Present's positions from a mesh in Evolution's z-up frame. */
function toGenerateFrame(xyz: Float32Array): Float32Array {
  const out = new Float32Array(xyz.length);
  for (let i = 0; i < xyz.length; i += 3) {
    out[i] = xyz[i + 1]!;
    out[i + 1] = xyz[i + 2]!;
    out[i + 2] = xyz[i]!;
  }
  return out;
}

const STAGE_WEIGHTS = new Map<string, number>(STAGES);

export interface OrogenClimateOptions {
  greenhouseWm2: number;
  precipScale: number;
  solarConstantWm2: number;
  tiltDeg: number;
  rotationPeriodHours: number;
  yearLengthDays: number;
}

/** The per-run climate inputs Orogen's patched stages read, with Earth's defaults filled in. */
export function climateOptionsFor(spec: OrogenSpec): OrogenClimateOptions {
  return {
    greenhouseWm2: spec.climate.greenhouseWm2,
    precipScale: spec.climate.precipScale,
    solarConstantWm2: spec.climate.solarConstantWm2 ?? EARTH_SOLAR_CONSTANT_WM2,
    tiltDeg: spec.climate.tiltDeg ?? EARTH_TILT_DEG,
    rotationPeriodHours: spec.climate.rotationPeriodHours ?? 24,
    yearLengthDays: spec.climate.yearLengthDays ?? 365.25
  };
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Orogen generation aborted", "AbortError");
  }
}

function stageProgressOffset(stage: string): number {
  let acc = 0;
  for (const [name, share] of STAGES) {
    if (name === stage) break;
    acc += share;
  }
  return acc;
}

function emptySeasonalGrid(): OrogenClimateData["T"] {
  return { year: new Float32Array(0), jan: new Float32Array(0), jul: new Float32Array(0) };
}

function emptyOrogenClimate(): OrogenClimateData {
  return {
    grid: { w: 0, h: 0 },
    T: emptySeasonalGrid(),
    Tsea: emptySeasonalGrid(),
    P: emptySeasonalGrid(),
    slp: emptySeasonalGrid(),
    u: emptySeasonalGrid(),
    v: emptySeasonalGrid(),
    currentU: emptySeasonalGrid(),
    currentV: emptySeasonalGrid(),
    sea: new Uint8Array(0),
    sstAnom: emptySeasonalGrid(),
    ice: new Uint8Array(0),
    seaIce: emptySeasonalGrid(),
    upwelling: emptySeasonalGrid(),
    orographic: new Float32Array(0),
    orographicSeasons: { jan: new Float32Array(0), jul: new Float32Array(0) },
    iceSheet: new Float32Array(0),
    snow: emptySeasonalGrid(),
    itcz: emptySeasonalGrid(),
    raster: null
  };
}

function emptyOrogenRivers(): OrogenRiversData {
  return {
    start: new Int32Array(0),
    lat: new Float32Array(0),
    lon: new Float32Array(0),
    q: new Float32Array(0),
    season: new Float32Array(0)
  };
}

function buildPresentCrust(
  spec: OrogenSpec,
  options: {
    keepFinishSurface: boolean;
    onProgress?: (progress: OrogenProgress) => void;
    signal?: AbortSignal;
  }
) {
  const { keepFinishSurface, onProgress, signal } = options;
  const numericSeed = seedOf(spec.seed);
  const { meshCells } = simulationParams(spec.quality);
  const report = (stage: string, pct: number, label: string) => {
    onProgress?.({ stage, pct: Math.max(0, Math.min(100, Math.round(pct))), label });
  };

  checkAborted(signal);
  report("sphere", 2, "Building planetary mesh...");
  const { mesh, r_xyz } = buildSphere(meshCells, spec.plates.irregularity, makeRng(numericSeed));

  checkAborted(signal);
  report("plates", 8, "Generating tectonic plates...");
  const coarse = generateCoarsePlates(
    numericSeed,
    spec.plates.count,
    spec.plates.continents,
    spec.plates.continentSizeVariety,
    spec.plates.landCoverage
  );
  const r_plate = projectCoarsePlates(
    mesh,
    r_xyz,
    coarse.coarseMesh,
    coarse.coarse_xyz,
    coarse.coarse_r_plate,
    numericSeed,
    spec.plates.count
  );
  smoothAndReconnectPlates(mesh, r_plate, coarse.coarsePlateSeeds, 3);

  checkAborted(signal);
  report("physics", 14, "Computing plate motions...");
  const plateSeeds = coarse.coarsePlateSeeds;
  const plateIsOcean = coarse.coarsePlateIsOcean;
  const originalPlateIsOcean = new Set(plateIsOcean);
  const pieceVec = structuredClone(coarse.coarsePlateVec);
  applyPlatePhysics(
    pieceVec,
    plateSeeds,
    originalPlateIsOcean,
    coarse.coarse_r_plate,
    coarse.coarseMesh,
    coarse.coarse_xyz,
    numericSeed
  );

  const layout = presentLayout({
    seed: numericSeed,
    P: spec.plates.count,
    coarse,
    pieceOcean: plateIsOcean,
    pieceVec
  });
  const plates = buildPresentPlates(layout);
  const regionCell = new Int32Array(mesh.numRegions);
  for (let r = 0; r < mesh.numRegions; r++) {
    regionCell[r] = layout.sim.index.nearest(r_xyz[3 * r + 2], r_xyz[3 * r], r_xyz[3 * r + 1]);
  }
  const pieceIndex = new Map(layout.pieceIds.map((id, i) => [id, i]));
  const regionPlate = new Int16Array(mesh.numRegions);
  for (let r = 0; r < mesh.numRegions; r++) {
    const idx = pieceIndex.get(r_plate[r]);
    const pp = idx === undefined ? -1 : plates.piecePlate[idx];
    regionPlate[r] = pp < 0 || plates.splitPiece[idx!] ? plates.cellPlate[regionCell[r]] : pp;
  }

  checkAborted(signal);
  report("present", 20, "Synthesizing planetary crust...");
  const knobs = {
    nMag: spec.sculpt.roughness,
    terrainWarp: spec.sculpt.terrainWarp,
    smoothing: spec.sculpt.smoothing,
    hydraulicErosion: spec.sculpt.hydraulicErosion,
    thermalErosion: spec.sculpt.thermalErosion,
    ridgeSharpening: spec.sculpt.ridgeSharpening,
    glacialErosion: spec.sculpt.glacialErosion
  };
  const pieceLand = Uint8Array.from(layout.pieceIds, id => (plateIsOcean.has(id) ? 0 : 1));
  const regionLand = new Uint8Array(mesh.numRegions);
  for (let r = 0; r < regionLand.length; r++) {
    regionLand[r] = plateIsOcean.has(r_plate[r]) ? 0 : 1;
  }
  const world = presentWorld({ L: layout, P: plates, regionCell, regionPlate }, pieceLand, mesh, r_xyz, {
    seed: numericSeed,
    knobs,
    regionLand,
    regionCell,
    regionPlate,
    finish: keepFinishSurface ? finishConfigOf(knobs) : null,
    unedited: { P: plates, pieceLand: Uint8Array.from(pieceLand) }
  });

  return { numericSeed, mesh, r_xyz, layout, world, knobs, report };
}

/**
 * Fast terrain-only Orogen pass: runs tectonic plates and Present crust synthesis, then stops
 * before finishPlanet (no climate, rivers, geology, or farming) and rasterizes lo-res terrain.
 */
export async function runOrogenTerrain(
  rawSpec: OrogenSpec | unknown,
  options: {
    onProgress?: (progress: OrogenProgress) => void;
    signal?: AbortSignal;
    rasterWidth?: number;
  } = {}
): Promise<OrogenWorldData> {
  const { onProgress, signal, rasterWidth = 256 } = options;
  const spec = normalizeOrogenSpec(rawSpec);
  const cacheKey = hashOrogenSpec(spec);
  const tStart = performance.now();
  const { numericSeed, mesh, r_xyz, world, report } = buildPresentCrust(spec, {
    keepFinishSurface: false,
    onProgress,
    signal
  });

  checkAborted(signal);
  report("terrain:raster", 80, "Rasterizing terrain...");
  const tMesh = presentTerrainMesh(mesh, r_xyz);
  const ocean = oceanMask(tMesh, world.heightKm);
  const raster = finishRaster(tMesh, world.heightKm, ocean, rasterWidth) as unknown as OrogenRasterData;
  const shade = hillshade(tMesh, world.heightKm);
  const antimeridianLon =
    spec.antimeridianLon === "auto" ? findBestAntimeridianLon(raster.ocean, raster.w, raster.h) : spec.antimeridianLon;

  report("done", 100, "Terrain ready");
  return {
    kind: "orogen",
    cacheKey,
    spec,
    numericSeed,
    antimeridianLon,
    mesh: {
      numCells: tMesh.numCells,
      xyz: tMesh.xyz,
      adjOffset: tMesh.adjOffset,
      adjList: tMesh.adjList
    },
    heightKm: world.heightKm,
    shade,
    raster,
    rivers: emptyOrogenRivers(),
    climate: emptyOrogenClimate(),
    stats: { terrainOnly: true },
    timingsMs: { total: Math.round(performance.now() - tStart) }
  };
}

/**
 * Execute Orogen's fast Present-Day + Finish pipeline for a validated OrogenSpec.
 * Runs cleanly inside both Web Workers and Node/Vitest environments.
 */
export async function runOrogenGeneration(
  rawSpec: OrogenSpec | unknown,
  options: {
    onProgress?: (progress: OrogenProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<OrogenWorldData> {
  const { onProgress, signal } = options;
  const spec = normalizeOrogenSpec(rawSpec);
  const cacheKey = hashOrogenSpec(spec);
  const { terrainCells, rasterWidth } = terrainParams(spec.terrainDetail);
  const tStart = performance.now();

  const { numericSeed, layout, world, knobs, report } = buildPresentCrust(spec, {
    keepFinishSurface: true,
    onProgress,
    signal
  });

  checkAborted(signal);
  const finishMesh = terrainMesh(terrainCells);
  const finishGenMesh = {
    numRegions: finishMesh.numCells,
    adjOffset: finishMesh.adjOffset,
    adjList: finishMesh.adjList
  };
  const finishRxyz = toGenerateFrame(finishMesh.xyz);
  const finishTerrain = presentTerrainMesh(finishGenMesh, finishRxyz);
  const sim = layout.sim;
  const frame = finishFrame(world.frame, world.belts.record);
  const terrainOverrides = presentTerrainOverrides({ knobs });
  const presentCfg = terrainConfig(terrainOverrides);
  const ground = presentGroundOf(world.frame, sim, finishGenMesh, finishRxyz, {
    seed: numericSeed,
    knobs,
    frontKm: world.frontKm,
    finish: finishConfigOf(knobs)
  });
  if (!ground.surface) throw new Error("Orogen present ground did not produce a finish surface");
  const finishOpts = finishOverrides(knobs);

  let currentFinishShare = 0;
  const finishOut = await finishPlanet({
    frame,
    simMesh: sim,
    seed: numericSeed,
    cells: finishTerrain.numCells,
    mesh: finishTerrain,
    surface: () => ground.surface!,
    climateOptions: climateOptionsFor(spec),
    driversWidth: driverWidth(rasterWidth),
    cfg: presentCfg,
    F: { ...FINISH, ...finishOpts },
    onStage: (stage: string) => {
      currentFinishShare = stageProgressOffset(stage);
      const pct = 28 + currentFinishShare * 60;
      report(`finish:${stage}`, pct, `Finishing world (${stage})...`);
    }
  });

  checkAborted(signal);
  report("finish:picture", 88, "Rasterizing planetary layers...");
  const pictureWeight = STAGE_WEIGHTS.get("picture") ?? 0.09;
  const rawRaster = finishRaster(
    finishOut.mesh,
    finishOut.z,
    finishOut.ocean,
    rasterWidth,
    share => {
      const pct = 88 + share * (pictureWeight * 100);
      report("finish:picture", pct, "Rasterizing planetary layers...");
    },
    finishOut.lake,
    finishOut.lakeLevel,
    finishOut.climate.cell,
    finishOut.geology,
    finishOut.farming
  );

  checkAborted(signal);
  const climateRaster = (rawRaster.climate ?? null) as OrogenClimateData["raster"];
  delete rawRaster.climate;
  rawRaster.drivers = finishOut.drivers;

  const climate = {
    ...(finishOut.climate.page as Omit<OrogenClimateData, "raster">),
    raster: climateRaster
  } satisfies OrogenClimateData;

  const raster = rawRaster as unknown as OrogenRasterData;
  const rivers = finishOut.rivers as unknown as OrogenRiversData;
  const shade = hillshade(finishOut.mesh, finishOut.z);

  const antimeridianLon =
    spec.antimeridianLon === "auto" ? findBestAntimeridianLon(raster.ocean, raster.w, raster.h) : spec.antimeridianLon;

  const timingsMs: Record<string, number> = {
    ...finishOut.ms,
    total: Math.round(performance.now() - tStart)
  };

  report("done", 100, "World ready");

  return {
    kind: "orogen",
    cacheKey,
    spec,
    numericSeed,
    antimeridianLon,
    mesh: {
      numCells: finishOut.mesh.numCells,
      xyz: finishOut.mesh.xyz,
      adjOffset: finishOut.mesh.adjOffset,
      adjList: finishOut.mesh.adjList
    },
    heightKm: finishOut.z,
    shade,
    raster,
    rivers,
    climate,
    stats: finishOut.stats,
    timingsMs
  };
}

/** Collect every unique ArrayBuffer inside an OrogenWorldData payload for zero-copy worker transfer. */
export function collectOrogenTransfers(world: OrogenWorldData): ArrayBuffer[] {
  const buffers = new Set<ArrayBuffer>();
  const add = (view: ArrayBufferView | null | undefined) => {
    if (view?.buffer instanceof ArrayBuffer) buffers.add(view.buffer);
  };

  add(world.mesh.xyz);
  add(world.mesh.adjOffset);
  add(world.mesh.adjList);
  add(world.heightKm);
  add(world.shade);

  add(world.raster.heightM);
  add(world.raster.ocean);
  add(world.raster.water);

  if (world.raster.geology) {
    add(world.raster.geology.rock);
    add(world.raster.geology.rec);
    if (world.raster.geology.deposits) {
      add(world.raster.geology.deposits.cells);
      add(world.raster.geology.deposits.data);
      add(world.raster.geology.deposits.land);
      add(world.raster.geology.deposits.shares);
      add(world.raster.geology.deposits.metalShares);
    }
  }

  if (world.raster.farming) {
    for (const key of FARM_KEYS) {
      add((world.raster.farming as unknown as Record<string, ArrayBufferView>)[key]);
    }
    add(world.raster.farming.kind);
    if (world.raster.farming.crops) {
      for (const arr of Object.values(world.raster.farming.crops)) add(arr);
    }
  }

  if (world.raster.drivers) {
    for (const key of DRIVER_FIELDS) add(world.raster.drivers[key]);
  }

  add(world.rivers.start);
  add(world.rivers.lat);
  add(world.rivers.lon);
  add(world.rivers.q);
  add(world.rivers.season);
  add(world.rivers.regime);
  add(world.rivers.floodFrom);
  add(world.rivers.floodTo);
  add(world.rivers.farFed);

  for (const buf of climateTransfers(world.climate)) {
    if (buf instanceof ArrayBuffer) buffers.add(buf);
  }

  return [...buffers];
}
