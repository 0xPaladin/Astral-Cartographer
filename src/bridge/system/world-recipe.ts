import { z } from "zod";
import type { GridGraph } from "@/types/grid-graph";
import type { PackedGraph } from "@/types/packed-graph";
import { fnv1aHex } from "../hash";
import { OROGEN_ENGINE_VERSION } from "../orogen-spec";
import { SKIN_ENGINE_VERSION } from "../skin/skin-spec";
import type { PlanetWorldData } from "../world-data";
import { SurfaceSchema } from "../world-data";

/** Bump when the FMG generation changes in a way that rebuilds a world differently. */
export const MAP_ENGINE_VERSION = 1;

/** The generation settings a parked or opened world was built with (the shell's civ fields). */
export const CivOptionsSchema = z.object({
  cultures: z.number().int().min(0),
  states: z.number().int().min(0),
  religions: z.number().int().min(0),
  cultureSet: z.string(),
  density: z.number(),
  freeBurgs: z.number(),
  provincesRatio: z.number(),
  sizeVariety: z.number(),
  burgs: z.number(),
  realmSkyBurgs: z.boolean(),
  realmUnderdarkBurgs: z.boolean(),
  realmUnderwaterBurgs: z.boolean(),
  realmTitanBurgs: z.boolean(),
  realmHordeBurgs: z.boolean(),
  wanderers: z.number().int().min(0),
  livingWorld: z.boolean()
});
export type CivOptions = z.infer<typeof CivOptionsSchema>;

/**
 * A world's recipe: everything needed to rebuild it deterministically — the surface, the civ
 * seed, the generation settings, the engine versions and a fingerprint to prove the rebuild.
 * The world data itself is never in the recipe.
 */
export const WorldRecipeSchema = z.object({
  bodyId: z.string().min(1),
  surface: SurfaceSchema,
  civSeed: z.string().min(1),
  civ: CivOptionsSchema,
  engine: z.object({
    map: z.number().int(),
    orogen: z.number().int(),
    skin: z.number().int()
  }),
  hash: z.string().min(1)
});
export type WorldRecipe = z.infer<typeof WorldRecipeSchema>;

export function engineVersions(): WorldRecipe["engine"] {
  return { map: MAP_ENGINE_VERSION, orogen: OROGEN_ENGINE_VERSION, skin: SKIN_ENGINE_VERSION };
}

interface CellsLike {
  pop?: ArrayLike<number>;
  state?: ArrayLike<number>;
  culture?: ArrayLike<number>;
  province?: ArrayLike<number>;
  religion?: ArrayLike<number>;
  h?: ArrayLike<number>;
  temp?: ArrayLike<number>;
  prec?: ArrayLike<number>;
}

const sample = (arr: ArrayLike<number> | undefined, max = 256): string => {
  if (!arr) return "";
  const step = Math.max(1, Math.floor(arr.length / max));
  let out = "";
  for (let i = 0; i < arr.length; i += step) out += `${arr[i]},`;
  return out;
};

/**
 * A cheap, stable fingerprint of a world's authored state: entity names/owners plus a sampled
 * slice of the cell arrays. It is a guard for a recipe rebuild, not a byte-exact digest.
 */
export function worldFingerprint(input: {
  world: PlanetWorldData;
  grid?: GridGraph;
  pack?: PackedGraph;
  civSeed: string;
}): string {
  const { world, civSeed } = input;
  const pack = input.pack as
    | (Omit<PackedGraph, "cells"> & { cells?: CellsLike; burgs?: PackedGraph["burgs"] })
    | undefined;
  const cells = pack?.cells;
  const gridCells = (input.grid as { cells?: CellsLike } | undefined)?.cells;

  const burgs = (pack?.burgs ?? [])
    .filter(burg => burg?.i)
    .map(burg => [burg.i, burg.name, burg.population, burg.state, burg.culture, burg.capital, burg.removed ? 1 : 0]);
  const states = (input.pack?.states ?? [])
    .filter(state => state?.i)
    .map(state => [state.i, state.name, state.fullName, state.color, state.form, state.removed ? 1 : 0]);
  const cultures = (input.pack?.cultures ?? [])
    .filter(culture => culture?.i)
    .map(culture => [culture.i, culture.name, culture.base, culture.color, culture.removed ? 1 : 0]);
  const markers = (input.pack?.markers ?? []).map(marker => [marker.i, marker.name, marker.type ?? "", marker.cell]);

  return fnv1aHex(
    JSON.stringify({
      seed: world.spec.seed,
      civSeed,
      burgs,
      states,
      cultures,
      markers,
      cells: [
        sample(cells?.pop),
        sample(cells?.state),
        sample(cells?.culture),
        sample(cells?.province),
        sample(cells?.religion),
        sample(gridCells?.h),
        sample(gridCells?.temp),
        sample(gridCells?.prec)
      ].join("|")
    })
  );
}
