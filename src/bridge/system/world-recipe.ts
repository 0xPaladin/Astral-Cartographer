import { z } from "zod";
import { premiseRulesSchema } from "@/model/options/premise-schema";
import type { GridGraph } from "@/types/grid-graph";
import type { PackedGraph } from "@/types/packed-graph";
import { fnv1aHex } from "../hash";
import { OROGEN_ENGINE_VERSION } from "../orogen-spec";
import { SKIN_ENGINE_VERSION } from "../skin/skin-spec";
import type { PlanetWorldData } from "../world-data";
import { SurfaceSchema } from "../world-data";
import { AuthoredStateSchema, captureAuthored } from "./authored-state";
import { EditJournalEntrySchema } from "./edit-journal-schema";

/** Bump when the FMG generation changes in a way that rebuilds a world differently. */
export const MAP_ENGINE_VERSION = 2; // 2: the Verse culture set was revised to the local canon

/** The generation settings a parked or opened world was built with (the shell's civ fields). */
export const CivOptionsSchema = z.object({
  cultures: z.number().int().min(0),
  states: z.number().int().min(0),
  religions: z.number().int().min(0),
  cultureSet: z.string(),
  setting: z.string().default("fantasy"),
  premise: premiseRulesSchema.default({}),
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
  hash: z.string().min(1),
  /** the generation panel at save time: growth rates, limits, templates, lake limits */
  generation: z.record(z.string(), z.unknown()).optional(),
  /** map settings that feed generation: goods, population, military, lore, units, eras… */
  settings: z.record(z.string(), z.unknown()).optional(),
  /** validated model edits to replay after a recipe rebuild; absent when there are none */
  journal: z.array(EditJournalEntrySchema).optional(),
  /** hand-authored RPG sheets and notes; data, not replayable setter calls */
  authored: AuthoredStateSchema.optional(),
  /** a terrain/cell edit or a snapshot base: this world needs a full `.map`, not a recipe */
  unjournaled: z.boolean().optional()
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
    .map(burg => [
      burg.i,
      burg.name,
      burg.population,
      burg.state,
      burg.culture,
      burg.capital,
      burg.removed ? 1 : 0,
      (burg as { note?: string }).note ?? ""
    ]);
  const states = (input.pack?.states ?? [])
    .filter(state => state?.i)
    .map(state => [
      state.i,
      state.name,
      state.fullName,
      state.color,
      state.form,
      state.removed ? 1 : 0,
      (state as { note?: string }).note ?? ""
    ]);
  const cultures = (input.pack?.cultures ?? [])
    .filter(culture => culture?.i)
    .map(culture => [
      culture.i,
      culture.name,
      culture.base,
      culture.color,
      culture.removed ? 1 : 0,
      (culture as { note?: string }).note ?? ""
    ]);
  const markers = (input.pack?.markers ?? []).map(marker => [
    marker.i,
    marker.name,
    marker.type ?? "",
    marker.cell,
    (marker as { note?: string }).note ?? ""
  ]);
  const provinces = (input.pack?.provinces ?? [])
    .filter(province => province?.i)
    .map(province => [
      province.i,
      province.name,
      province.fullName,
      province.color,
      province.state,
      province.removed ? 1 : 0,
      (province as { note?: string }).note ?? ""
    ]);
  const religions = (input.pack?.religions ?? [])
    .filter(religion => religion?.i)
    .map(religion => [
      religion.i,
      religion.name,
      religion.type,
      religion.form,
      religion.color,
      religion.removed ? 1 : 0,
      (religion as { note?: string }).note ?? ""
    ]);
  const biomes = (input.pack?.biomes ?? []).map(biome => [
    biome.i,
    biome.name,
    biome.color,
    biome.habitability,
    biome.development
  ]);
  const zones = (input.pack?.zones ?? []).map(zone => [zone.i, zone.name, zone.type, zone.color, zone.hidden ? 1 : 0]);
  const routes = (input.pack?.routes ?? []).map(route => [route.i, route.name, route.group]);
  const features = (input.pack?.features ?? []).map(feature => [feature.i, feature.name, feature.group]);
  const labels = (input.pack?.addedLabels ?? []).map(label => [label.i, label.label?.text, label.x, label.y]);

  return fnv1aHex(
    JSON.stringify({
      seed: world.spec.seed,
      civSeed,
      burgs,
      states,
      cultures,
      markers,
      provinces,
      religions,
      biomes,
      zones,
      routes,
      features,
      labels,
      authored: captureAuthored(input.pack),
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
