import { getPointsNumber } from "@/data/graph-density";
import { Coordinates } from "@/model/physical/coordinates";
import { samplerFor } from "./orogen-sampler";
import type { PlanetWorldData } from "./world-data";
import { isSkinWorld } from "./world-data";
import { orogenElevationToFmgHeight } from "./world-projection";

export const DEFAULT_WORLD_GRAPH = {
  width: 1440,
  height: 720
} as const;

let activeOrogenWorld: PlanetWorldData | null = null;

export function getActiveOrogenWorld(): PlanetWorldData | null {
  return activeOrogenWorld;
}

export function setActiveOrogenWorld(world: PlanetWorldData | null): void {
  activeOrogenWorld = world;
}

export function configureGlobeGraphOptions(
  world: PlanetWorldData,
  overrides?: { width?: number; height?: number; points?: number }
): void {
  const width = overrides?.width ?? DEFAULT_WORLD_GRAPH.width;
  // Equirectangular globe maps strictly preserve 2:1 aspect ratio so lonT === 360.
  const height = overrides?.height ?? Math.round(width / 2);
  // The # Cells slider is FMG's density request; the count is derived here.
  const points = overrides?.points ?? getPointsNumber(options.generation.graph.density);

  options.map.seed = world.spec.seed;
  options.map.graph = {
    ...options.map.graph,
    width,
    height,
    points
  };

  options.map.geography = {
    ...options.map.geography,
    archetype: isSkinWorld(world) ? world.spec.archetype : "terran",
    mapSize: 100,
    latitude: 50,
    longitude: 50
  };
  options.map.extents = "whole";
  options.generation.geography = {
    mapSize: 100,
    latitude: 50,
    longitude: 50
  };
  Coordinates.calculate();
}

/**
 * Sample Orogen V2 physical elevation, ocean/lake masks, annual temperature, and
 * annual precipitation directly onto FMG's equirectangular `grid.cells`.
 */
export function hydrateGridPhysicalFromOrogen(world: PlanetWorldData): void {
  const { cells } = grid;
  const n = cells.i.length;
  const { raster, climate } = world;
  const climateRaster = climate.raster;
  const sampler = samplerFor(world);

  cells.h = new Uint8Array(n);
  cells.temp = new Int8Array(n);
  cells.prec = new Uint8Array(n);

  const seaTempGrid = climate.Tsea.year;
  const seaGridW = climate.grid.w;
  const seaGridH = climate.grid.h;

  for (let cellId = 0; cellId < n; cellId++) {
    const sample = sampler.gridSample(cellId);
    const latDeg = sample.latDeg;

    const elevM = sampler.bilinear(raster.heightM, raster.w, raster.h, sample);
    const isOcean = sampler.nearest(raster.ocean, raster.w, raster.h, sample) >= 1;
    const waterKind = sampler.nearest(raster.water, raster.w, raster.h, sample);
    cells.h[cellId] = orogenElevationToFmgHeight(elevM, isOcean, waterKind);

    let tempC: number;
    if (isOcean || !climateRaster) {
      tempC =
        seaTempGrid.length === seaGridW * seaGridH
          ? sampler.bilinear(seaTempGrid, seaGridW, seaGridH, sample)
          : 15 - Math.abs(latDeg) * 0.45;
    } else {
      const rawT = sampler.nearest(climateRaster.tAnnual, climateRaster.w, climateRaster.h, sample);
      if (rawT <= -32000) {
        tempC =
          seaTempGrid.length === seaGridW * seaGridH
            ? sampler.bilinear(seaTempGrid, seaGridW, seaGridH, sample)
            : 15 - Math.abs(latDeg) * 0.45;
      } else {
        tempC = rawT / 100;
      }
    }
    cells.temp[cellId] = Math.max(-128, Math.min(127, Math.round(tempC)));

    let precipMm = 0;
    if (!isOcean && climateRaster) {
      precipMm = sampler.bilinear(climateRaster.pAnnual, climateRaster.w, climateRaster.h, sample);
    } else if (climate.P.year.length === seaGridW * seaGridH) {
      // climate.P is monthly mm/month on the 1° grid.
      precipMm = sampler.bilinear(climate.P.year, seaGridW, seaGridH, sample) * 12;
    }
    // Map annual mm/yr (~0..4500 mm) onto FMG's Uint8 precipitation scale (~0..250).
    cells.prec[cellId] = Math.max(0, Math.min(255, Math.round(precipMm / 18)));
  }

  activeOrogenWorld = world;
}
