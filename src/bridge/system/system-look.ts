import { PLANETARY_BIOMES } from "@/data/planetary-biomes";
import { starTypeData } from "@/model/physical/astral-system/astrophysics";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype } from "@/types/planetary";
import type { OrogenPaletteId } from "../orogen-layer-painter";
import { paintOrogenPhysicalCanvas } from "../orogen-layer-painter";
import type { SkinArchetype } from "../skin/skin-spec";
import type { PlanetWorldData } from "../world-data";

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
