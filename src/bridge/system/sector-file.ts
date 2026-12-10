import { z } from "zod";
import { StoryBundleSchema } from "@/model/story/if-schema";
import { SurfaceSchema } from "../world-data";
import { AstralSystemRecordSchema } from "../world-persistence";
import { WorldRecipeSchema } from "./world-recipe";

/** One pinned world's full snapshot inside a sector file. */
export const SectorWorldSnapshotSchema = z.object({
  systemKey: z.string().min(1),
  bodyId: z.string().min(1),
  name: z.string(),
  surface: SurfaceSchema,
  /** the recipe hash the snapshot was taken against, to tell an edited world on reload */
  hash: z.string().min(1),
  map: z.string().min(1)
});
export type SectorWorldSnapshot = z.infer<typeof SectorWorldSnapshotSchema>;

/** The sector chart itself: the GM's main workspace, saved as a plain `.map`. */
export const SectorChartSchema = z.object({
  seed: z.string().min(1),
  map: z.string().min(1)
});
export type SectorChart = z.infer<typeof SectorChartSchema>;

const SystemOptionsSchema = AstralSystemRecordSchema.pick({
  systemPoints: true,
  sectorProfile: true,
  sectorPolicy: true,
  starClass: true,
  forceHabitable: true,
  planetCount: true,
  orbitScale: true,
  orbitOverrides: true,
  bodyArchetypes: true,
  bodyOverrides: true,
  customBodies: true,
  beltOverrides: true,
  customBelts: true,
  structures: true,
  cultureRegime: true,
  cultureSet: true,
  coreWorlds: true,
  habitabilityBoost: true,
  localCultures: true,
  societySeed: true,
  societyOverride: true,
  originEconomy: true,
  routesOverride: true,
  portals: true
});

/** One star system of the chart: its generation options, opened-world recipes and pinned worlds. */
export const SectorSystemSchema = z.object({
  /** the system seed (`<sector seed>/astral/system/<burg id>`), unique on the chart */
  key: z.string().min(1),
  /** where the system sits on the chart, when the session knew it */
  burgId: z.number().int().positive().optional(),
  name: z.string().optional(),
  options: SystemOptionsSchema.extend({ activeBodyId: z.string().optional() }),
  /** the surface the system first opened with, when the active body was not the homeworld */
  homeworld: z.object({ bodyId: z.string().min(1), surface: SurfaceSchema }).optional(),
  recipes: z.array(WorldRecipeSchema),
  pinned: z.array(z.string())
});
export type SectorSystem = z.infer<typeof SectorSystemSchema>;

/** v2: the chart plus every visited system. The file grows with what the GM authored. */
export const SectorFileSchema = z
  .object({
    schemaVersion: z.literal(2),
    exportedAt: z.string(),
    chart: SectorChartSchema.optional(),
    systems: z.array(SectorSystemSchema),
    worlds: z.array(SectorWorldSnapshotSchema),
    story: StoryBundleSchema.optional()
  })
  .refine(
    file => new Set(file.systems.map(system => system.key)).size === file.systems.length,
    "a sector file may hold one entry per system"
  )
  .refine(
    file => new Set(file.worlds.map(world => `${world.systemKey}|${world.bodyId}`)).size === file.worlds.length,
    "a sector file may hold one snapshot per body"
  );
export type SectorFile = z.infer<typeof SectorFileSchema>;

/** v1 held a single system and no chart; kept so older `.sector.gz` files still open. */
const SectorFileV1Schema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  system: AstralSystemRecordSchema,
  worlds: z.array(
    z.object({
      bodyId: z.string().min(1),
      name: z.string(),
      surface: SurfaceSchema,
      hash: z.string().min(1),
      map: z.string().min(1)
    })
  )
});

/** Parse and validate a sector file, upgrading a v1 single-system file to the v2 shape. */
export function parseSectorFile(text: string): SectorFile {
  const raw: unknown = JSON.parse(text);
  const version = (raw as { schemaVersion?: unknown })?.schemaVersion;

  if (version === 2) return SectorFileSchema.parse(raw);

  const legacy = SectorFileV1Schema.parse(raw);
  const record = legacy.system;
  const key = record.systemSeed;
  return SectorFileSchema.parse({
    schemaVersion: 2,
    exportedAt: legacy.exportedAt,
    systems: [
      {
        key,
        ...(record.name ? { name: record.name } : {}),
        options: {
          ...(record.starClass !== undefined ? { starClass: record.starClass } : {}),
          ...(record.forceHabitable !== undefined ? { forceHabitable: record.forceHabitable } : {}),
          ...(record.planetCount !== undefined ? { planetCount: record.planetCount } : {}),
          ...(record.orbitScale !== undefined ? { orbitScale: record.orbitScale } : {}),
          ...(record.orbitOverrides ? { orbitOverrides: record.orbitOverrides } : {}),
          ...(record.bodyArchetypes ? { bodyArchetypes: record.bodyArchetypes } : {}),
          ...(record.bodyOverrides ? { bodyOverrides: record.bodyOverrides } : {}),
          ...(record.customBodies ? { customBodies: record.customBodies } : {}),
          ...(record.beltOverrides ? { beltOverrides: record.beltOverrides } : {}),
          ...(record.customBelts ? { customBelts: record.customBelts } : {}),
          ...(record.structures ? { structures: record.structures } : {}),
          ...(record.cultureRegime !== undefined ? { cultureRegime: record.cultureRegime } : {}),
          ...(record.cultureSet !== undefined ? { cultureSet: record.cultureSet } : {}),
          ...(record.coreWorlds !== undefined ? { coreWorlds: record.coreWorlds } : {}),
          ...(record.habitabilityBoost !== undefined ? { habitabilityBoost: record.habitabilityBoost } : {}),
          ...(record.localCultures !== undefined ? { localCultures: record.localCultures } : {}),
          ...(record.societySeed !== undefined ? { societySeed: record.societySeed } : {}),
          ...(record.societyOverride !== undefined ? { societyOverride: record.societyOverride } : {}),
          ...(record.routesOverride !== undefined ? { routesOverride: record.routesOverride } : {}),
          ...(record.portals !== undefined ? { portals: record.portals } : {}),
          activeBodyId: record.activeBodyId
        },
        ...(record.homeworld ? { homeworld: record.homeworld } : {}),
        recipes: record.worlds ?? [],
        pinned: record.pinned ?? []
      }
    ],
    worlds: legacy.worlds.map(world => ({ ...world, systemKey: key }))
  });
}
