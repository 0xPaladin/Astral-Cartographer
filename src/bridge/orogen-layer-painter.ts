import { drawGraticule } from "@orogen/v2/js/app/overlays.js";
import {
  ARROW_LAYERS,
  CLIMATE_LAYERS,
  drawArrows,
  drawItcz,
  finishedClimateColor
} from "@orogen/v2/js/evolution/climate-view.js";
import { FARMING_LAYERS, finishedFarmingColor } from "@orogen/v2/js/evolution/farming-view.js";
import { drawRivers, paintFinished, riverPaths } from "@orogen/v2/js/evolution/finish-view.js";
import { finishedGeologyColor, GEOLOGY_LAYERS } from "@orogen/v2/js/evolution/geology-view.js";
import { heightLutOf } from "@orogen/v2/js/evolution/looks.js";
import { prepareSatellite, satelliteReady } from "@orogen/v2/js/evolution/sat-style.js";
import type { PlanetWorldData } from "./world-data";

export type OrogenPhysicalLayer =
  | "terrain"
  | "satellite"
  | "heightmap"
  | "koppen"
  | "temperature"
  | "rain"
  | "wind"
  | "currents"
  | "pressure"
  | "geoRocks"
  | "geoDeposits"
  | "geoAges"
  | "farmLand"
  | "farmSoil"
  | "farmStaple"
  | "farmLife"
  | "farmPeople"
  | "farmSeason";

export type OrogenPaletteId =
  | "relief"
  | "natural"
  | "topographic"
  | "swiss"
  | "satellite"
  | "school"
  | "etopo"
  | "dem"
  | "scientific"
  | "grey"
  | "arid"
  | "frozen"
  | "lush"
  | "alien"
  | "volcanic"
  | "antique";

export type OrogenSeason = "year" | "jan" | "jul";

export interface OrogenPainterOptions {
  layer: OrogenPhysicalLayer;
  palette: OrogenPaletteId;
  season: OrogenSeason;
  shaded: boolean;
  water: boolean;
  byRegime: boolean;
  riverQ: number;
  grid: boolean;
  gridStep: number;
  depositPick: string;
  age: string;
  ageRes: string;
}

export const DEFAULT_PAINTER_OPTIONS: OrogenPainterOptions = {
  layer: "terrain",
  palette: "relief",
  season: "year",
  shaded: true,
  water: true,
  byRegime: false,
  riverQ: 40,
  grid: false,
  gridStep: 15,
  depositPick: "all",
  age: "bronze",
  ageRes: "all"
};

/**
 * Compute horizontal shift fraction [0..1) needed to rotate an equirectangular FMG canvas
 * (whose left edge x=0 sits at `antimeridianLon`) into Orogen's canonical [-180..+180) frame.
 */
export function fmgToOrogenShiftFraction(antimeridianLon: number): number {
  const f = (((-180 - antimeridianLon) % 360) + 360) % 360;
  return f / 360;
}

/** Inverse shift fraction [0..1) to rotate Orogen's [-180..+180) raster into FMG's x=0 frame. */
export function orogenToFmgShiftFraction(antimeridianLon: number): number {
  const f = (((antimeridianLon + 180) % 360) + 360) % 360;
  return f / 360;
}

/**
 * Copy `src` onto `dst` with horizontal equirectangular wrap-around.
 * `shiftFrac` is the source X fraction [0..1) that lands at `dst` X = 0.
 */
export function blitEquirectRotated(
  src: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstCtx: CanvasRenderingContext2D,
  dstW: number,
  dstH: number,
  shiftFrac: number
): void {
  const norm = ((shiftFrac % 1) + 1) % 1;
  dstCtx.clearRect(0, 0, dstW, dstH);

  if (norm < 1e-6 || Math.abs(norm - 1) < 1e-6) {
    dstCtx.drawImage(src, 0, 0, srcW, srcH, 0, 0, dstW, dstH);
    return;
  }

  const splitSrcX = Math.round(norm * srcW);
  const rightSrcW = srcW - splitSrcX;
  const splitDstW = (rightSrcW / srcW) * dstW;
  const leftDstW = dstW - splitDstW;

  if (rightSrcW > 0 && splitDstW > 0) {
    dstCtx.drawImage(src, splitSrcX, 0, rightSrcW, srcH, 0, 0, splitDstW, dstH);
  }
  if (splitSrcX > 0 && leftDstW > 0) {
    dstCtx.drawImage(src, 0, 0, splitSrcX, srcH, splitDstW, 0, leftDstW, dstH);
  }
}

/** Adapt a world into the `fin` shape expected by Orogen's evolution view painters. */
function asFinishViewPayload(world: PlanetWorldData) {
  return {
    cells: "mesh" in world ? world.mesh.numCells : world.raster.w * world.raster.h,
    raster: world.raster,
    rivers: world.rivers,
    climate: world.climate,
    stats: world.stats
  };
}

function ensureSatellitePrepared(world: PlanetWorldData, season: OrogenSeason): void {
  const climateRaster = world.climate.raster;
  if (!climateRaster?.sat || !world.raster.heightM) return;
  if (satelliteReady(climateRaster, season)) return;
  prepareSatellite(
    climateRaster,
    season,
    world.raster.heightM,
    world.raster.w,
    world.rivers,
    world.raster.water,
    world.raster,
    Number.POSITIVE_INFINITY
  );
}

/**
 * Paint any Orogen V2 physical layer onto a 2:1 equirectangular canvas in canonical [-180..+180) coordinates.
 * Optionally populates `seaMaskCanvas` for 3D ocean specular glint on `terrain` / `satellite`.
 */
export function paintOrogenPhysicalCanvas(
  world: PlanetWorldData,
  targetCanvas: HTMLCanvasElement,
  partialOpts: Partial<OrogenPainterOptions> = {},
  seaMaskCanvas?: HTMLCanvasElement | null
): { glinting: boolean } {
  const opts: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS, ...partialOpts };
  const width = targetCanvas.width || Math.min(2048, world.raster.w);
  const height = width >> 1;
  if (targetCanvas.width !== width || targetCanvas.height !== height) {
    targetCanvas.width = width;
    targetCanvas.height = height;
  }

  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return { glinting: false };

  const fin = asFinishViewPayload(world);
  const lut = heightLutOf(opts.layer === "heightmap" ? "heightmap" : opts.palette);
  // A skin world has no climate, geology or farming raster: those layers fall back to shaded relief.
  const isClimate = CLIMATE_LAYERS.has(opts.layer) && Boolean(world.climate.raster);
  const isGeo = GEOLOGY_LAYERS.has(opts.layer) && Boolean(world.raster.geology);
  const isFarm = FARMING_LAYERS.has(opts.layer) && Boolean(world.raster.farming);
  const isWaterView = opts.water && (opts.layer === "terrain" || opts.layer === "satellite");
  const glinting = opts.shaded && (opts.layer === "terrain" || opts.layer === "satellite");

  if (opts.layer === "satellite") {
    ensureSatellitePrepared(world, opts.season);
  }

  let seaMaskData: Uint8ClampedArray | null = null;
  let seaMaskCtx: CanvasRenderingContext2D | null = null;
  let seaImage: ImageData | null = null;
  if (glinting && seaMaskCanvas) {
    if (seaMaskCanvas.width !== width || seaMaskCanvas.height !== height) {
      seaMaskCanvas.width = width;
      seaMaskCanvas.height = height;
    }
    seaMaskCtx = seaMaskCanvas.getContext("2d");
    if (seaMaskCtx) {
      seaImage = seaMaskCtx.createImageData(width, height);
      seaMaskData = seaImage.data;
    }
  }

  const colorAt = isGeo
    ? finishedGeologyColor(opts.layer, width, fin, opts.depositPick, opts.age, opts.ageRes)
    : isFarm
      ? finishedFarmingColor(opts.layer, fin, width)
      : isClimate
        ? finishedClimateColor(opts.layer, opts.season, world.climate, width, lut, fin)
        : null;

  const image = ctx.createImageData(width, height);
  paintFinished(world.raster, { width, image }, lut, {
    seaImage: seaMaskData,
    seaWidth: width,
    exaggeration: 20 * (opts.layer === "satellite" ? 1.25 : 1),
    lakes: isWaterView || opts.layer === "satellite" || isGeo || isFarm,
    shaded: opts.shaded,
    keep: true,
    colorAt
  });

  if (seaMaskCtx && seaImage) {
    seaMaskCtx.putImageData(seaImage, 0, 0);
  }
  ctx.putImageData(image, 0, 0);

  if (opts.water && (opts.layer === "terrain" || opts.layer === "farmLand") && world.rivers?.lat?.length) {
    const scale = width / 2048;
    ctx.save();
    ctx.scale(scale, scale);
    drawRivers(ctx, riverPaths(fin, opts.riverQ), opts.byRegime && opts.layer === "terrain");
    ctx.restore();
  }

  if (isClimate && (ARROW_LAYERS[opts.layer] || opts.layer === "pressure")) {
    if (opts.layer === "pressure") drawItcz(ctx, width, opts.season, world.climate);
    if (ARROW_LAYERS[opts.layer]) drawArrows(ctx, width, opts.layer, opts.season, world.climate);
  }

  if (opts.grid) {
    drawGraticule(ctx, width, height, opts.gridStep);
  }

  return { glinting };
}
