import { z } from "zod";
import { ACTIONS, DICE } from "@/types/character-actions";
import {
  type LocationRef,
  type PlaySave,
  STORY_ENTITY_KINDS,
  type StoryBundle,
  type StoryEntityRef
} from "@/types/story";

const ID_PATTERN = /^[a-zA-Z0-9_]+$/;

const ScalarSchema = z.union([z.boolean(), z.number(), z.string()]);
const EntityKindSchema = z.enum(STORY_ENTITY_KINDS);
const TransitionSchema = z.enum(["none", "pan", "jump", "descent"]);

export const StoryEntityRefSchema: z.ZodType<StoryEntityRef> = z.object({
  kind: EntityKindSchema,
  id: z.union([z.number().int(), z.string().min(1)])
});

const CoordPairSchema = z.tuple([z.number(), z.number()]);

export const LocationRefSchema: z.ZodType<LocationRef> = z.discriminatedUnion("scale", [
  z.object({
    scale: z.literal("sector"),
    target: z.union([StoryEntityRefSchema, CoordPairSchema]).optional(),
    zoom: z.number().positive().optional(),
    layers: z.array(z.string()).optional(),
    transition: TransitionSchema.optional()
  }),
  z.object({
    scale: z.literal("system"),
    systemBurgId: z.number().int().positive(),
    bodyId: z.string().min(1).optional(),
    focusBodyId: z.string().min(1).optional(),
    layers: z.array(z.string()).optional(),
    transition: TransitionSchema.optional()
  }),
  z.object({
    scale: z.literal("world2d"),
    systemBurgId: z.number().int().positive().optional(),
    bodyId: z.string().min(1).optional(),
    target: z
      .union([StoryEntityRefSchema, z.object({ cell: z.number().int().nonnegative() }), CoordPairSchema])
      .optional(),
    zoom: z.number().positive().optional(),
    layers: z.array(z.string()).optional(),
    transition: TransitionSchema.optional()
  }),
  z.object({
    scale: z.literal("globe3d"),
    systemBurgId: z.number().int().positive().optional(),
    bodyId: z.string().min(1).optional(),
    target: z.union([StoryEntityRefSchema, z.object({ lat: z.number(), lon: z.number() })]).optional(),
    layers: z.array(z.string()).optional(),
    transition: TransitionSchema.optional()
  }),
  z.object({
    scale: z.literal("pointmap"),
    systemBurgId: z.number().int().positive().optional(),
    bodyId: z.string().min(1).optional(),
    markerId: z.number().int().positive(),
    nodeId: z.number().int().positive().optional(),
    transition: TransitionSchema.optional()
  })
]);

export const StoryClockConfigSchema = z.object({
  unitSingular: z.string().min(1),
  unitPlural: z.string().min(1),
  startTick: z.number().int(),
  ticksPerCycle: z.number().int().positive().optional(),
  phases: z.array(z.string().min(1)).optional(),
  displayTemplate: z.string().optional(),
  travelCosts: z
    .object({
      sectorJump: z.number().int().nonnegative().optional(),
      systemBodyHop: z.number().int().nonnegative().optional(),
      journeyPerHour: z.number().nonnegative().optional()
    })
    .optional()
});

const StoryVarDeclSchema = z.object({
  type: z.enum(["boolean", "number", "string"]),
  initial: ScalarSchema,
  label: z.string().optional()
});

const StoryClockDeclSchema = z.object({
  label: z.string().min(1),
  max: z.number().int().positive(),
  initial: z.number().int().nonnegative(),
  visible: z.boolean()
});

const StoryCastConfigSchema = z.object({
  playablePovIds: z.array(z.number().int().positive()),
  allowPlayerPovSwitch: z.boolean(),
  perPovKnowledge: z.boolean(),
  initialLocations: z.record(z.string(), LocationRefSchema).optional()
});

const StoryCodexEntrySchema = z.object({
  title: z.string().min(1),
  category: z.string().optional(),
  body: z.string(),
  linkedEntity: StoryEntityRefSchema.optional()
});

const StorySpoilerPolicySchema = z.object({
  hideRawEntityNotes: z.boolean(),
  hiddenMarkers: z.array(z.number().int().positive()),
  hiddenPointmapNodes: z.record(z.string(), z.array(z.number().int().positive())).optional()
});

export const StoryDeclarationsSchema = z.object({
  vars: z.record(z.string(), StoryVarDeclSchema),
  clocks: z.record(z.string(), StoryClockDeclSchema),
  cast: StoryCastConfigSchema,
  codex: z.record(z.string(), StoryCodexEntrySchema).optional(),
  spoilerPolicy: StorySpoilerPolicySchema
});

const StoryMetaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  author: z.string().optional(),
  version: z.string().min(1),
  blurb: z.string().optional(),
  entryScene: z.string().min(1),
  coverStage: LocationRefSchema.optional(),
  playOnly: z.boolean(),
  compiledOnly: z.boolean(),
  contentHash: z.string().min(1)
});

const ChapterAstSchema = z.object({
  id: z.string().regex(ID_PATTERN),
  title: z.string().optional(),
  defaultPov: StoryEntityRefSchema.optional(),
  tags: z.array(z.string()),
  scenes: z.array(z.record(z.string(), z.unknown())),
  diagnostics: z.array(z.record(z.string(), z.unknown()))
});

const StoryChapterSchema = z
  .object({
    id: z.string().regex(ID_PATTERN),
    title: z.string().optional(),
    defaultPov: z.number().int().positive().optional(),
    tags: z.array(z.string()).optional(),
    source: z.string().optional(),
    ast: ChapterAstSchema.optional()
  })
  .refine(ch => ch.source !== undefined || ch.ast !== undefined, "Chapter must include source or compiled ast");

export const StoryBundleSchema = z
  .object({
    schemaVersion: z.literal(1),
    meta: StoryMetaSchema,
    clock: StoryClockConfigSchema,
    declarations: StoryDeclarationsSchema,
    chapters: z.array(StoryChapterSchema).min(1)
  })
  .refine(
    bundle => new Set(bundle.chapters.map(c => c.id)).size === bundle.chapters.length,
    "Chapter ids must be unique within a story bundle"
  )
  .refine(
    bundle => !bundle.meta.compiledOnly || bundle.chapters.every(c => c.ast !== undefined),
    "Compiled-only bundles require compiled ASTs for every chapter"
  ) as unknown as z.ZodType<StoryBundle>;

const JournalArgSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

const WorldDeltaOpSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("journal"),
    entry: z.object({
      model: z.string().min(1),
      method: z.string().min(1),
      args: z.array(JournalArgSchema).max(8)
    })
  }),
  z.object({
    kind: z.literal("storyOp"),
    domain: z.enum(["Characters", "Factions", "Journeys", "Military", "Pointmap"]),
    method: z.string().min(1),
    args: z.array(JournalArgSchema).max(8)
  })
]);

const FactionRelationSchema = z.enum(["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"]);

const PovRuntimeStateSchema = z.object({
  location: LocationRefSchema,
  heroOverlay: z
    .object({
      xp: z.number().optional(),
      inventory: z.array(z.string()).optional(),
      abilities: z.array(z.string()).optional(),
      condition: z
        .object({
          resolve: z.number().optional(),
          stamina: z.number().optional(),
          maxResolve: z.number().optional(),
          maxStamina: z.number().optional(),
          injuries: z
            .array(z.object({ kind: z.enum(["wounded", "shaken", "lost"]), untilTick: z.number().optional() }))
            .optional(),
          downUntilTick: z.number().optional(),
          push: z.boolean().optional()
        })
        .optional(),
      attributes: z.record(z.string(), z.number()).optional(),
      actions: z.partialRecord(z.enum(ACTIONS), z.enum(DICE)).optional()
    })
    .optional(),
  relationsOverlay: z
    .object({
      characters: z.record(z.string(), FactionRelationSchema).optional(),
      factions: z.record(z.string(), FactionRelationSchema).optional(),
      states: z.record(z.string(), FactionRelationSchema).optional()
    })
    .optional(),
  revealedForPov: z
    .object({
      markers: z.array(z.number().int()),
      pointmapNodes: z.record(z.string(), z.array(z.number().int())),
      codex: z.array(z.string())
    })
    .optional()
});

export const PlaySaveSchema: z.ZodType<PlaySave> = z.object({
  schemaVersion: z.literal(1),
  savedAt: z.string().min(1),
  slotName: z.string().optional(),
  storyMeta: z.object({
    storyId: z.string().min(1),
    storyVersion: z.string().min(1),
    contentHash: z.string().min(1),
    mapId: z.string().min(1)
  }),
  cursor: z.object({
    mode: z.enum(["scene", "roam", "ended"]),
    currentScene: z.string().min(1),
    activePov: z.number().int().positive(),
    activeStage: LocationRefSchema,
    endingTitle: z.string().nullable().optional()
  }),
  state: z.object({
    tick: z.number().int(),
    clocks: z.record(z.string(), z.number().int()),
    vars: z.record(z.string(), ScalarSchema),
    visitedScenes: z.record(z.string(), z.number().int().nonnegative()),
    visitedChoices: z.array(z.string()),
    unlockedCodex: z.array(z.string()),
    revealedGlobal: z.object({
      markers: z.array(z.number().int()),
      pointmapNodes: z.record(z.string(), z.array(z.number().int())),
      pointmapRoutes: z.record(z.string(), z.array(z.number().int())),
      journeys: z.array(z.number().int())
    })
  }),
  povStates: z.record(z.string(), PovRuntimeStateSchema) as unknown as z.ZodType<PlaySave["povStates"]>,
  worldDeltas: z.record(z.string(), z.array(WorldDeltaOpSchema)),
  transcript: z.array(
    z.object({
      sceneId: z.string().min(1),
      povId: z.number().int().positive(),
      tick: z.number().int(),
      choiceLabel: z.string().optional()
    })
  )
});

export function parseStoryBundle(text: string): StoryBundle {
  return StoryBundleSchema.parse(JSON.parse(text));
}

export function parsePlaySave(text: string): PlaySave {
  return PlaySaveSchema.parse(JSON.parse(text));
}

/** Deterministic 32-bit FNV-1a digest over story declarations, clock, and chapters. */
export function computeStoryContentHash(bundle: Pick<StoryBundle, "clock" | "declarations" | "chapters">): string {
  const payload = JSON.stringify({
    clock: bundle.clock,
    declarations: bundle.declarations,
    chapters: bundle.chapters.map(ch => ({
      id: ch.id,
      defaultPov: ch.defaultPov,
      source: ch.source ?? null,
      ast: ch.ast ?? null
    }))
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
