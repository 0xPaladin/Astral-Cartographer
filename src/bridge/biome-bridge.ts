import { KOPPEN_CLASSES } from "@orogen/v2/js/climate/koppen.js";
import { Biomes } from "@/model/physical/biomes-generator";
import { Ice } from "@/model/physical/ice-generator";
import { isWater } from "@/utils/height-utils";
import type { OrogenWorldData } from "./orogen-spec";
import {
  clampLatDeg,
  fmgPointToLonLat,
  sampleEquirectBilinear,
  sampleEquirectNearest,
  wrapLonDeg
} from "./world-projection";

// Avoid unused import warning if sampleEquirectNearest is replaced by sampleLandKoppen
void sampleEquirectNearest;

// FMG biome IDs:
// 0 Marine, 1 Hot desert, 2 Cold desert, 3 Savanna, 4 Grassland,
// 5 Tropical seasonal forest, 6 Temperate deciduous forest, 7 Tropical rainforest,
// 8 Temperate rainforest, 9 Taiga, 10 Tundra, 11 Glacier, 12 Wetland
const KOPPEN_TO_FMG_BIOME: Record<string, number> = {
  Ocean: 0,
  Af: 7,
  Am: 5,
  Aw: 3,
  BWh: 1,
  BWk: 2,
  BSh: 3,
  BSk: 4,
  Cfa: 6,
  Cfb: 6,
  Cfc: 8,
  Csa: 6,
  Csb: 6,
  Csc: 8,
  Cwa: 5,
  Cwb: 8,
  Cwc: 8,
  Dfa: 6,
  Dfb: 6,
  Dfc: 9,
  Dfd: 9,
  Dsa: 6,
  Dsb: 6,
  Dsc: 9,
  Dsd: 9,
  Dwa: 6,
  Dwb: 6,
  Dwc: 9,
  Dwd: 9,
  ET: 10,
  EF: 11
};

export function mapKoppenToFmgBiome(koppenId: number, annualPrecipMm = 600, wetlandScore = 0, iceSheet = 0): number {
  if (iceSheet >= 0.5) return 11;
  const code = KOPPEN_CLASSES[koppenId]?.code ?? "Cfb";
  if (code === "EF") return 11;
  if (code === "ET") return 10;

  // High wetland score from Orogen's farming/hydrology indicates flooded plains/marshes outside deserts/tundra.
  if (wetlandScore >= 165 && code !== "BWh" && code !== "BWk") {
    return 12;
  }

  // Wet temperate/subtropical zones become temperate rainforest; drier temperate zones open into grassland.
  if ((code === "Cfa" || code === "Cfb") && annualPrecipMm >= 1600) return 8;
  if ((code === "Cfa" || code === "Cfb" || code === "Dfa" || code === "Dfb") && annualPrecipMm < 420) return 4;

  return KOPPEN_TO_FMG_BIOME[code] ?? 6;
}

function sampleLandKoppen(koppen: Uint8Array, w: number, h: number, lonDeg: number, latDeg: number): number {
  const direct = sampleEquirectNearest(koppen, w, h, lonDeg, latDeg);
  if (direct > 0) return direct;

  // Coastal land centroids can fall onto an adjacent ocean raster pixel: probe a 3x3 pixel ring.
  const cx = ((Math.floor(((wrapLonDeg(lonDeg) + 180) / 360) * w) % w) + w) % w;
  const cy = Math.max(0, Math.min(h - 1, Math.floor(((90 - clampLatDeg(latDeg)) / 180) * h)));
  for (let dy = -1; dy <= 1; dy++) {
    const ny = Math.max(0, Math.min(h - 1, cy + dy));
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = (((cx + dx) % w) + w) % w;
      const candidate = koppen[ny * w + nx] ?? 0;
      if (candidate > 0) return candidate;
    }
  }
  return 0;
}

function fallbackLandBiomeFromClimate(tempC: number, precipScale: number): number {
  if (tempC <= -10) return 11;
  if (tempC <= -2) return 10;
  if (tempC <= 4) return 9;
  if (precipScale < 12) return tempC >= 16 ? 1 : 2;
  if (precipScale < 24) return tempC >= 16 ? 3 : 4;
  return tempC >= 20 ? 5 : 6;
}

/** Populate pack.biomes, pack.cells.biome, and pack.ice directly from Orogen V2 climate/cover data. */
export function applyOrogenBiomesAndIce(world: OrogenWorldData): void {
  pack.biomes = Biomes.getDefault();

  const { cells } = pack;
  const n = cells.i.length;
  cells.biome = new Uint8Array(n);

  const { width, height } = options.map.graph;
  const climateRaster = world.climate.raster;
  const farmingRaster = world.raster.farming;
  const iceGrid = world.climate.iceSheet;
  const iceGridW = world.climate.grid.w;
  const iceGridH = world.climate.grid.h;

  for (let cellId = 0; cellId < n; cellId++) {
    if (isWater(cellId, pack)) {
      cells.biome[cellId] = 0;
      continue;
    }

    const [px, py] = cells.p[cellId];
    const [lonDeg, latDeg] = fmgPointToLonLat(px, py, width, height, world.antimeridianLon);

    const koppenId = climateRaster
      ? sampleLandKoppen(climateRaster.koppen, climateRaster.w, climateRaster.h, lonDeg, latDeg)
      : 0;
    const precipMm = climateRaster
      ? sampleEquirectBilinear(climateRaster.pAnnual, climateRaster.w, climateRaster.h, lonDeg, latDeg)
      : 600;
    const wetland = farmingRaster
      ? sampleEquirectBilinear(farmingRaster.wetland, farmingRaster.w, farmingRaster.h, lonDeg, latDeg)
      : 0;
    const iceSheet =
      iceGrid.length === iceGridW * iceGridH ? sampleEquirectBilinear(iceGrid, iceGridW, iceGridH, lonDeg, latDeg) : 0;

    let biome =
      koppenId > 0
        ? mapKoppenToFmgBiome(koppenId, precipMm, wetland, iceSheet)
        : fallbackLandBiomeFromClimate(grid.cells.temp[cells.g[cellId]] ?? 12, grid.cells.prec[cells.g[cellId]] ?? 40);

    // Preserve wetland along very wet river mouths/deltas in temperate/tropical zones.
    if (
      biome !== 11 &&
      biome !== 10 &&
      biome !== 1 &&
      biome !== 2 &&
      cells.r[cellId] &&
      cells.t[cellId] === 1 &&
      cells.fl[cellId] >= 250
    ) {
      biome = 12;
    }

    cells.biome[cellId] = biome;
  }

  Ice.generate();
}
