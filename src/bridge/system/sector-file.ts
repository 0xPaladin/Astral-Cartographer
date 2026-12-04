import { z } from "zod";
import { SurfaceSchema } from "../world-data";
import { AstralSystemRecordSchema } from "../world-persistence";

/** One pinned world's full snapshot inside a sector file. */
export const SectorWorldSnapshotSchema = z.object({
  bodyId: z.string().min(1),
  name: z.string(),
  surface: SurfaceSchema,
  /** the recipe hash the snapshot was taken against, to tell an edited world on reload */
  hash: z.string().min(1),
  map: z.string().min(1)
});
export type SectorWorldSnapshot = z.infer<typeof SectorWorldSnapshotSchema>;

/** The single compressed sector file: every recipe in the manifest, snapshots for pinned worlds. */
export const SectorFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string(),
    system: AstralSystemRecordSchema,
    worlds: z.array(SectorWorldSnapshotSchema)
  })
  .refine(
    file => new Set(file.worlds.map(world => world.bodyId)).size === file.worlds.length,
    "a sector file may hold one snapshot per body"
  );
export type SectorFile = z.infer<typeof SectorFileSchema>;

/** Parse and validate a sector file's JSON text. Throws on malformed or newer data. */
export function parseSectorFile(text: string): SectorFile {
  return SectorFileSchema.parse(JSON.parse(text));
}
