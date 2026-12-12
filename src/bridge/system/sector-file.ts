import { z } from "zod";
import { VESSEL_CAPABILITIES, VESSEL_CLASSES, VESSEL_GOVERNANCES } from "@/model/astral/sector-vessels";
import { ScriptWorkspaceBundleSchema } from "@/model/scripting/script-schema";
import { StoryBundleSchema } from "@/model/story/if-schema";
import { STRUCTURE_STATUSES } from "@/model/system/system-structures";
import { SurfaceSchema } from "../world-data";
import { AstralSystemRecordSchema, StructureAnchorSchema } from "../world-persistence";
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
  developments: true,
  cultureRegime: true,
  cultureSet: true,
  coreWorlds: true,
  habitabilityBoost: true,
  localCultures: true,
  societySeed: true,
  societyOverride: true,
  originEconomy: true,
  routesOverride: true,
  organizationsOverride: true,
  factionsOverride: true,
  charactersOverride: true,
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

const VesselLocationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("system"),
    burgId: z.number().int().positive(),
    anchor: StructureAnchorSchema
  }),
  z.object({
    kind: z.literal("sector"),
    x: z.number().finite(),
    y: z.number().finite()
  }),
  z.object({
    kind: z.literal("transit"),
    fromBurgId: z.number().int().positive(),
    toBurgId: z.number().int().positive(),
    progress: z.number().min(0).max(1)
  })
]);

/** One mobile mega-capital vessel tracked at sector scale. */
export const SectorVesselSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  vesselClass: z.enum(VESSEL_CLASSES),
  subClass: z.string().optional(),
  status: z.enum(STRUCTURE_STATUSES),
  location: VesselLocationSchema,
  governance: z.enum(VESSEL_GOVERNANCES),
  commandName: z.string().optional(),
  lengthKm: z.number().positive(),
  widthKm: z.number().positive(),
  bays: z.number().int().nonnegative(),
  speedLyPerDay: z.number().nonnegative(),
  population: z.number().int().nonnegative(),
  capabilities: z.array(z.enum(VESSEL_CAPABILITIES)),
  stateId: z.number().int().nonnegative().optional(),
  cultureId: z.number().int().nonnegative().optional(),
  notes: z.string().optional(),
  lock: z.boolean().optional()
});

/** v2: the chart plus every visited system. The file grows with what the GM authored. */
export const SectorFileSchema = z
  .object({
    schemaVersion: z.literal(2),
    exportedAt: z.string(),
    chart: SectorChartSchema.optional(),
    systems: z.array(SectorSystemSchema),
    worlds: z.array(SectorWorldSnapshotSchema),
    vessels: z.array(SectorVesselSchema).optional(),
    story: StoryBundleSchema.optional(),
    scripts: ScriptWorkspaceBundleSchema.optional()
  })
  .refine(
    file => new Set(file.systems.map(system => system.key)).size === file.systems.length,
    "a sector file may hold one entry per system"
  )
  .refine(
    file => new Set(file.worlds.map(world => `${world.systemKey}|${world.bodyId}`)).size === file.worlds.length,
    "a sector file may hold one snapshot per body"
  )
  .refine(
    file => !file.vessels || new Set(file.vessels.map(vessel => vessel.id)).size === file.vessels.length,
    "a sector file may hold one entry per vessel"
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
          ...(record.developments ? { developments: record.developments } : {}),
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
