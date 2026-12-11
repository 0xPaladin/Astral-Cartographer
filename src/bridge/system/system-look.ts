import { KOPPEN_CLASSES } from "@orogen/v2/js/climate/koppen.js";
import { type GeoRawProjection, geoNaturalEarth1, geoNaturalEarth1Raw } from "d3";
import { PLANETARY_BIOMES } from "@/data/planetary-biomes";
import { starTypeData } from "@/model/physical/astral-system/astrophysics";
import type { CelestialBody } from "@/model/system/solar-system";
import type { OrogenRegionRaster } from "@/model/system/world-regions";
import type { PlanetaryArchetype } from "@/types/planetary";
import type { OrogenPaletteId } from "../orogen-layer-painter";
import { paintOrogenPhysicalCanvas } from "../orogen-layer-painter";
import type { SkinArchetype } from "../skin/skin-spec";
import type { PlanetWorldData } from "../world-data";
import { type GasGiantVariant, paintGasGiantDisc, paintGasGiantEquirect } from "./gas-giant-material";

const naturalEarthRaw = geoNaturalEarth1Raw as unknown as GeoRawProjection;

const SKIN_PALETTES: Record<SkinArchetype, OrogenPaletteId> = {
  lunar: "grey",
  martian: "arid",
  icy_moon: "frozen",
  titan: "alien",
  volcanic: "volcanic"
};

const ARCHETYPE_LABELS: Record<PlanetaryArchetype | "gas_giant" | "ice_giant", string> = {
  terran: "Terran",
  lunar: "Lunar",
  martian: "Martian",
  icy_moon: "Icy moon",
  titan: "Titan",
  volcanic: "Volcanic",
  gas_giant: "Gas giant",
  ice_giant: "Ice giant"
};

const SKIN_COLORS: Record<SkinArchetype, string> = {
  lunar: "#8c8b90",
  martian: "#b5623c",
  icy_moon: "#c9dbe6",
  titan: "#b08a4f",
  volcanic: "#46302b"
};

/** The painter palette a skin reads best with. */
export function skinPalette(archetype: SkinArchetype): OrogenPaletteId {
  return SKIN_PALETTES[archetype];
}

/** The painter palette a world's preview is painted with. */
export function worldPalette(world: PlanetWorldData): OrogenPaletteId {
  return world.kind === "skin" ? skinPalette(world.spec.archetype) : "satellite";
}

/** A 2:1 canvas of the world's surface, for a sibling's globe. */
export function paintWorldCanvas(world: PlanetWorldData, width = 512): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width >> 1;
  paintOrogenPhysicalCanvas(world, canvas, {
    layer: "terrain",
    palette: worldPalette(world),
    shaded: true,
    water: true
  });
  return canvas;
}

/** Canonical facing longitude for a world's orthographic disc (continent side for Orogen). */
export function worldCenterLonDeg(world: PlanetWorldData): number {
  if (world.kind === "orogen") {
    return ((((world.antimeridianLon + 360) % 360) + 360) % 360) - 180;
  }
  return (((world.numericSeed % 360) + 360) % 360) - 180;
}

function writeBilinearPixel(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  u: number,
  v: number,
  out: Uint8ClampedArray,
  offset: number,
  alpha: number
): void {
  const fx = u * srcW - 0.5;
  const fy = v * srcH - 0.5;
  const x0 = ((Math.floor(fx) % srcW) + srcW) % srcW;
  const x1 = (x0 + 1) % srcW;
  const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(fy)));
  const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);

  const i00 = 4 * (y0 * srcW + x0);
  const i10 = 4 * (y0 * srcW + x1);
  const i01 = 4 * (y1 * srcW + x0);
  const i11 = 4 * (y1 * srcW + x1);
  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  out[offset] = Math.round(srcData[i00]! * w00 + srcData[i10]! * w10 + srcData[i01]! * w01 + srcData[i11]! * w11);
  out[offset + 1] = Math.round(
    srcData[i00 + 1]! * w00 + srcData[i10 + 1]! * w10 + srcData[i01 + 1]! * w01 + srcData[i11 + 1]! * w11
  );
  out[offset + 2] = Math.round(
    srcData[i00 + 2]! * w00 + srcData[i10 + 2]! * w10 + srcData[i01 + 2]! * w01 + srcData[i11 + 2]! * w11
  );
  out[offset + 3] = Math.round(255 * alpha);
}

/** Project a 2:1 equirectangular canvas onto a square orthographic hemisphere disc. */
export function projectEquirectToOrthographic(
  src: HTMLCanvasElement,
  size = 128,
  options: { centerLonDeg?: number; tiltDeg?: number } = {}
): HTMLCanvasElement {
  const dst = document.createElement("canvas");
  dst.width = size;
  dst.height = size;
  const srcCtx = src.getContext("2d");
  const dstCtx = dst.getContext("2d");
  if (!srcCtx || !dstCtx || !src.width || !src.height) return dst;

  const srcW = src.width;
  const srcH = src.height;
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
  const dstImage = dstCtx.createImageData(size, size);
  const out = dstImage.data;

  const lon0 = ((options.centerLonDeg ?? 0) * Math.PI) / 180;
  const lat0 = ((options.tiltDeg ?? 12) * Math.PI) / 180;
  const cosB = Math.cos(lat0);
  const sinB = Math.sin(lat0);

  for (let py = 0; py < size; py++) {
    const ny = 1 - ((py + 0.5) / size) * 2;
    for (let px = 0; px < size; px++) {
      const nx = ((px + 0.5) / size) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      const alpha = Math.max(0, Math.min(1, (1 - dist) * (size * 0.5) + 0.5));
      if (alpha <= 0) continue;

      const sx = dist > 1 ? nx / dist : nx;
      const sy = dist > 1 ? ny / dist : ny;
      const sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));

      const vx = sz * cosB - sy * sinB;
      const vy = sx;
      const vz = sz * sinB + sy * cosB;

      const lat = Math.asin(Math.max(-1, Math.min(1, vz)));
      const lon = lon0 + Math.atan2(vy, vx);
      const u = (((lon / (2 * Math.PI) + 0.5) % 1) + 1) % 1;
      const v = Math.max(0, Math.min(1, 0.5 - lat / Math.PI));
      writeBilinearPixel(srcData, srcW, srcH, u, v, out, 4 * (py * size + px), alpha);
    }
  }
  dstCtx.putImageData(dstImage, 0, 0);
  return dst;
}

/** Project a canonical [-180..+180) 2:1 equirectangular canvas onto a Natural Earth 1 globe oval. */
export function projectEquirectToNaturalEarth1(
  src: HTMLCanvasElement,
  width = 620,
  height = 320,
  options: { centerLonDeg?: number; padding?: number } = {}
): HTMLCanvasElement {
  const dst = document.createElement("canvas");
  dst.width = width;
  dst.height = height;
  const srcCtx = src.getContext("2d");
  const dstCtx = dst.getContext("2d");
  if (!srcCtx || !dstCtx || !src.width || !src.height) return dst;

  const srcW = src.width;
  const srcH = src.height;
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
  const dstImage = dstCtx.createImageData(width, height);
  const out = dstImage.data;

  const centerLonDeg = options.centerLonDeg ?? 0;
  const pad = options.padding ?? 8;
  const proj = geoNaturalEarth1()
    .rotate([-centerLonDeg, 0])
    .fitExtent(
      [
        [pad, pad],
        [width - pad, height - pad]
      ],
      { type: "Sphere" }
    );
  const scale = proj.scale();
  const [tx, ty] = proj.translate();
  const centerLonRad = (centerLonDeg * Math.PI) / 180;
  const halfPi = Math.PI / 2;

  for (let py = 0; py < height; py++) {
    const yNorm = (ty - (py + 0.5)) / scale;
    const raw = naturalEarthRaw.invert?.(0, yNorm);
    if (!raw) continue;
    const phi = raw[1];
    if (Math.abs(phi) > halfPi + 1e-4) continue;
    const clampedPhi = Math.max(-halfPi, Math.min(halfPi, phi));
    const [xEdge] = naturalEarthRaw(Math.PI, clampedPhi);
    if (xEdge <= 0) continue;
    const v = Math.max(0, Math.min(1, 0.5 - clampedPhi / Math.PI));

    for (let px = 0; px < width; px++) {
      const xNorm = (px + 0.5 - tx) / scale;
      const edgeDist = (xEdge - Math.abs(xNorm)) * scale + 0.5;
      const alpha = Math.max(0, Math.min(1, edgeDist));
      if (alpha <= 0) continue;

      const lambda = Math.max(-Math.PI, Math.min(Math.PI, (xNorm / xEdge) * Math.PI));
      const lon = lambda + centerLonRad;
      const u = (((lon / (2 * Math.PI) + 0.5) % 1) + 1) % 1;
      writeBilinearPixel(srcData, srcW, srcH, u, v, out, 4 * (py * width + px), alpha);
    }
  }
  dstCtx.putImageData(dstImage, 0, 0);
  return dst;
}

function koppenToTerrainCode(koppenId: number): number {
  const code = KOPPEN_CLASSES[koppenId]?.code;
  if (!code || code === "Ocean") return 0;
  if (code === "EF" || code === "ET") return 1;
  if (code === "BWh" || code === "BWk" || code === "BSh") return 2;
  if (
    code === "Aw" ||
    code === "BSk" ||
    code === "Csa" ||
    code === "Csb" ||
    code === "Csc" ||
    code === "Dsa" ||
    code === "Dsb" ||
    code === "Dwa" ||
    code === "Dwb"
  ) {
    return 4;
  }
  return 3;
}

/** Extract a pure terrain-sampling raster from an Orogen or Skin world for region generation. */
export function extractRegionTerrainRaster(world: PlanetWorldData): OrogenRegionRaster {
  const { w, h, heightM, ocean, water } = world.raster;
  let climateTerrain: Uint8Array | undefined;
  const climateRaster = world.kind === "orogen" ? world.climate?.raster : null;
  if (climateRaster?.koppen?.length && climateRaster.w === w && climateRaster.h === h) {
    climateTerrain = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      climateTerrain[i] = koppenToTerrainCode(climateRaster.koppen[i] ?? 0);
    }
  }
  return {
    w,
    h,
    antimeridianLon: world.antimeridianLon,
    heightM,
    ocean,
    water,
    ...(climateTerrain ? { climateTerrain } : {})
  };
}

/** Paint a world directly as an orthographic hemisphere disc for the 2D chart. */
export function paintWorldDiscCanvas(world: PlanetWorldData, size = 128): HTMLCanvasElement {
  const equirect = paintWorldCanvas(world, Math.max(256, size * 2));
  return projectEquirectToOrthographic(equirect, size, { centerLonDeg: worldCenterLonDeg(world), tiltDeg: 12 });
}

/** Encode a painted canvas as a PNG data URL when a 2D canvas context is available. */
export function canvasToPngDataUrl(canvas: HTMLCanvasElement): string | null {
  try {
    if (!canvas.getContext("2d")) return null;
    const url = canvas.toDataURL("image/png");
    return url.startsWith("data:image/png") ? url : null;
  } catch {
    return null;
  }
}

export function isGiantBody(body: CelestialBody): boolean {
  return body.archetype === "gas_giant" || (body.astro.kind === "planet" && body.astro.subtype === "Neptune-like");
}

export function gasGiantVariantFor(body: CelestialBody): GasGiantVariant {
  return body.astro.kind === "planet" && body.astro.subtype === "Neptune-like" ? "ice" : "giant";
}

export { paintGasGiantDisc, paintGasGiantEquirect };
/** Mix a #hex colour toward white (amount > 0) or black (amount < 0), for disc shading. */
export function shadeColor(hex: string, amount: number): string {
  const raw = hex.trim().replace("#", "");
  const full = raw.length === 3 ? [...raw].map(ch => ch + ch).join("") : raw;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value) || full.length !== 6) return hex;
  const target = amount >= 0 ? 255 : 0;
  const scaled = Math.min(1, Math.abs(amount));
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return `#${channels
    .map(ch =>
      Math.round(ch + (target - ch) * scaled)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;
}

/** Blend two #hex colours; t = 0 returns a, t = 1 returns b. */
export function mixColor(a: string, b: string, t: number): string {
  const parse = (hex: string): [number, number, number] | null => {
    const raw = hex.trim().replace("#", "");
    const full = raw.length === 3 ? [...raw].map(ch => ch + ch).join("") : raw;
    const value = Number.parseInt(full, 16);
    return Number.isFinite(value) && full.length === 6 ? [(value >> 16) & 255, (value >> 8) & 255, value & 255] : null;
  };
  const ca = parse(a);
  const cb = parse(b);
  if (!ca || !cb) return a;
  const mixed = ca.map((ch, i) => Math.round(ch + (cb[i]! - ch) * Math.min(1, Math.max(0, t))));
  return `#${mixed.map(ch => ch.toString(16).padStart(2, "0")).join("")}`;
}

/** A body's radius in Earth radii, from the astro record (megameters or kilometers). */
export function bodyRadiusEarth(body: CelestialBody): number {
  const radius = body.astro.radius;
  if (typeof radius !== "number" || radius <= 0) return 1;
  return (radius < 500 ? radius * 1000 : radius) / 6371;
}

/** The colour a body shows before its surface preview arrives. */
export function bodySwatchColor(body: CelestialBody): string {
  if (body.archetype === "gas_giant" || (body.astro.kind === "planet" && body.astro.subtype === "Neptune-like")) {
    return "#7f9fc4";
  }
  if (body.archetype === "terran") {
    const color = body.astro.color;
    return typeof color === "string" ? color : "#3a75a4";
  }
  return SKIN_COLORS[body.archetype as SkinArchetype] ?? "#8c8b90";
}

/** Gas giants and every second planet wear rings, as the legacy orrery does. */
export function hasRings(body: CelestialBody): boolean {
  if (body.id === "saturn") return true;
  if (body.kind !== "planet") return false;
  const index = Number.parseInt(body.id.split("-")[1] ?? "0", 10);
  return Number.isInteger(index) && index % 2 === 1;
}

export function archetypeLabel(body: CelestialBody): string {
  if (body.astro.kind === "planet" && body.astro.subtype === "Neptune-like") return ARCHETYPE_LABELS.ice_giant;
  return ARCHETYPE_LABELS[body.archetype] ?? "Rocky";
}

export function starColor(spectral: string | undefined): string {
  return starTypeData[spectral?.charAt(0) ?? "G"]?.color ?? "#fff3c4";
}

/** FMG biome colour family for a planetary archetype, used by badges and swatches. */
export function archetypeColor(archetype: string): string {
  return PLANETARY_BIOMES.find(biome => biome.archetype === archetype)?.color ?? "#9aa2b5";
}

/** A soft radial glow, for the star sprite. */
export function createGlowTexture(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.18, "rgba(255,255,255,0.55)");
  gradient.addColorStop(0.45, "rgba(255,255,255,0.12)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Concentric bands with gaps, for a giant's ring plane (planar UVs). */
export function createRingTexture(bodyId: string): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const seed = [...bodyId].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  for (let band = 0; band < 22; band++) {
    const t = band / 22;
    const alpha = 0.08 + ((seed >>> band) & 7) * 0.035;
    const radius = (0.98 - t * 0.46) * (size / 2);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(226,214,190,${alpha.toFixed(3)})`;
    ctx.lineWidth = (size / 2) * 0.028;
    ctx.stroke();
  }
  return canvas;
}
