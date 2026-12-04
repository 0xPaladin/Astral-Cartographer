import { z } from "zod";
import type { OrogenClimateData, OrogenRasterData, OrogenRiversData, OrogenSpec, OrogenWorldData } from "./orogen-spec";
import { OrogenSpecSchema } from "./orogen-spec";
import { type SkinSpec, SkinSpecSchema } from "./skin/skin-spec";

/** A cratered, airless or cryogenic body's surface: no tectonics, no hydrology, just the look and its biomes. */
export interface SkinWorldData {
  kind: "skin";
  cacheKey: string;
  spec: SkinSpec;
  numericSeed: number;
  antimeridianLon: number;
  raster: OrogenRasterData;
  rivers: OrogenRiversData;
  climate: OrogenClimateData;
  stats: Record<string, unknown>;
  timingsMs: Record<string, number>;
}

export type PlanetWorldData = OrogenWorldData | SkinWorldData;

/** The recipe a body's surface is built from: an Orogen spec or a skin spec. */
export type Surface = { kind: "orogen"; spec: OrogenSpec } | { kind: "skin"; spec: SkinSpec };

export const SurfaceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("orogen"), spec: OrogenSpecSchema }),
  z.object({ kind: z.literal("skin"), spec: SkinSpecSchema })
]);

export function isSkinWorld(world: PlanetWorldData): world is SkinWorldData {
  return world.kind === "skin";
}

export function isOrogenWorld(world: PlanetWorldData): world is OrogenWorldData {
  return world.kind === "orogen";
}
