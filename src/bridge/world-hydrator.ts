import { getPointsNumber } from "@/data/graph-density";
import { Coordinates } from "@/model/physical/coordinates";
import type { OrogenWorldData } from "./orogen-spec";
import {
  fmgPointToLonLat,
  orogenElevationToFmgHeight,
  sampleEquirectBilinear,
  sampleEquirectNearest
} from "./world-projection";

export const DEFAULT_WORLD_GRAPH = {
  width: 1440,
  height: 720
} as const;

let activeOrogenWorld: OrogenWorldData | null = null;

export function getActiveOrogenWorld(): OrogenWorldData | null {
  return activeOrogenWorld;
}

export function setActiveOrogenWorld(world: OrogenWorldData | null): void {
  activeOrogenWorld = world;
}

export function configureGlobeGraphOptions(
  world: OrogenWorldData,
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
    archetype: "terran",
    mapSize: 100,
    latitude: 50,
    longitude: 50
  };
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
export function hydrateGridPhysicalFromOrogen(world: OrogenWorldData): void {
  const { cells, points } = grid;
  const n = cells.i.length;
  const { width, height } = options.map.graph;
  const { raster, climate } = world;
  const climateRaster = climate.raster;

  cells.h = new Uint8Array(n);
  cells.temp = new Int8Array(n);
  cells.prec = new Uint8Array(n);

  const seaTempGrid = climate.Tsea.year;
  const seaGridW = climate.grid.w;
  const seaGridH = climate.grid.h;

  for (let cellId = 0; cellId < n; cellId++) {
    const [px, py] = points[cellId];
    const [lonDeg, latDeg] = fmgPointToLonLat(px, py, width, height, world.antimeridianLon);

    const elevM = sampleEquirectBilinear(raster.heightM, raster.w, raster.h, lonDeg, latDeg);
    const isOcean = sampleEquirectNearest(raster.ocean, raster.w, raster.h, lonDeg, latDeg) >= 1;
    const waterKind = sampleEquirectNearest(raster.water, raster.w, raster.h, lonDeg, latDeg);
    cells.h[cellId] = orogenElevationToFmgHeight(elevM, isOcean, waterKind);

    let tempC: number;
    if (isOcean || !climateRaster) {
      tempC =
        seaTempGrid.length === seaGridW * seaGridH
          ? sampleEquirectBilinear(seaTempGrid, seaGridW, seaGridH, lonDeg, latDeg)
          : 15 - Math.abs(latDeg) * 0.45;
    } else {
      const rawT = sampleEquirectNearest(climateRaster.tAnnual, climateRaster.w, climateRaster.h, lonDeg, latDeg);
      if (rawT <= -32000) {
        tempC =
          seaTempGrid.length === seaGridW * seaGridH
            ? sampleEquirectBilinear(seaTempGrid, seaGridW, seaGridH, lonDeg, latDeg)
            : 15 - Math.abs(latDeg) * 0.45;
      } else {
        tempC = rawT / 100;
      }
    }
    cells.temp[cellId] = Math.max(-128, Math.min(127, Math.round(tempC)));

    let precipMm = 0;
    if (!isOcean && climateRaster) {
      precipMm = sampleEquirectBilinear(climateRaster.pAnnual, climateRaster.w, climateRaster.h, lonDeg, latDeg);
    } else if (climate.P.year.length === seaGridW * seaGridH) {
      // climate.P is monthly mm/month on the 1° grid.
      precipMm = sampleEquirectBilinear(climate.P.year, seaGridW, seaGridH, lonDeg, latDeg) * 12;
    }
    // Map annual mm/yr (~0..4500 mm) onto FMG's Uint8 precipitation scale (~0..250).
    cells.prec[cellId] = Math.max(0, Math.min(255, Math.round(precipMm / 18)));
  }

  activeOrogenWorld = world;
}
