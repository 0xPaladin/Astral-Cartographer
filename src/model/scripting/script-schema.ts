import { z } from "zod";
import { LocationRefSchema, StoryClockConfigSchema, StoryDeclarationsSchema } from "@/model/story/if-schema";
import {
  SCRIPT_ENTITY_KINDS,
  type ScriptArgValue,
  type ScriptEntityRef,
  type ScriptInputDecl,
  type ScriptKind,
  type ScriptMeta,
  type ScriptModuleRecord,
  type ScriptPackage,
  type ScriptPipelineConfig,
  type ScriptProgram,
  type ScriptStep,
  type ScriptWorkspaceBundle
} from "@/types/scripting";
import type { ChapterAst, StoryBundle } from "@/types/story";

const ScalarSchema = z.union([z.boolean(), z.number(), z.string()]);
const ID_PATTERN = /^[a-zA-Z0-9_./-]+$/;

const ScriptEntityRefSchema: z.ZodType<ScriptEntityRef> = z.object({
  kind: z.enum(SCRIPT_ENTITY_KINDS),
  id: z.union([z.number().int(), z.string().min(1)])
});

const ScriptBindingSchema = z.union([
  z.object({ fromInput: z.string().min(1) }),
  z.object({ fromOutput: z.string().min(1) }),
  z.object({ fromStore: z.string().min(1) })
]);

export const ScriptArgValueSchema: z.ZodType<ScriptArgValue> = z.lazy(() =>
  z.union([
    ScalarSchema,
    ScriptEntityRefSchema,
    ScriptBindingSchema,
    z.array(ScriptArgValueSchema),
    z.record(z.string(), ScriptArgValueSchema)
  ])
);

const ScriptConditionSchema = z.object({
  left: ScriptArgValueSchema,
  op: z.enum(["==", "!=", "<", "<=", ">", ">="]),
  right: ScriptArgValueSchema
});

export const ScriptStepSchema: z.ZodType<ScriptStep> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("verb"),
      id: z.string().min(1),
      verb: z.string().min(1),
      args: z.record(z.string(), ScriptArgValueSchema)
    }),
    z.object({
      kind: z.literal("call"),
      id: z.string().min(1),
      scriptId: z.string().min(1),
      inputs: z.record(z.string(), ScriptArgValueSchema).optional(),
      output: z.string().min(1).optional()
    }),
    z.object({
      kind: z.literal("set"),
      id: z.string().min(1),
      output: z.string().min(1),
      value: ScriptArgValueSchema
    }),
    z.object({
      kind: z.literal("if"),
      id: z.string().min(1),
      when: ScriptConditionSchema,
      thenSteps: z.array(ScriptStepSchema),
      elseSteps: z.array(ScriptStepSchema).optional()
    })
  ])
);

export const ScriptProgramSchema: z.ZodType<ScriptProgram> = z.object({
  steps: z.array(ScriptStepSchema)
});

const ScriptInputDeclSchema: z.ZodType<ScriptInputDecl> = z.object({
  type: z.enum(["boolean", "number", "string", "entity"]),
  required: z.boolean().optional(),
  default: ScalarSchema.optional(),
  label: z.string().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  choices: z.array(ScalarSchema).optional()
});

const ScriptOutputDeclSchema = z.object({
  type: z.enum(["boolean", "number", "string", "entity"]),
  label: z.string().optional()
});

const ScriptStoreDeclSchema = z.object({
  type: z.enum(["boolean", "number", "string", "entity"]),
  initial: ScalarSchema.optional(),
  label: z.string().optional()
});

const ScriptModuleRecordSchema: z.ZodType<ScriptModuleRecord> = z.object({
  id: z.string().regex(ID_PATTERN),
  title: z.string().optional(),
  defaultPov: z.number().int().positive().optional(),
  tags: z.array(z.string()).optional(),
  source: z.string().optional(),
  ast: z.custom<ChapterAst>(value => typeof value === "object" && value !== null).optional(),
  program: ScriptProgramSchema.optional()
});

const PipelineStepRefSchema = z.object({
  id: z.string().min(1),
  scriptId: z.string().min(1),
  enabled: z.boolean(),
  inputs: z.record(z.string(), ScriptArgValueSchema).optional()
});

const PipelinePhaseSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  mode: z.enum(["direct", "plan"]),
  budgetVar: z.string().optional(),
  standbyLimit: z.number().int().nonnegative().optional(),
  steps: z.array(PipelineStepRefSchema)
});

const ScriptPipelineConfigSchema: z.ZodType<ScriptPipelineConfig> = z.object({
  mode: z.enum(["sequential", "phased"]),
  steps: z.array(PipelineStepRefSchema).optional(),
  phases: z.array(PipelinePhaseSchema).optional(),
  defaults: z.record(z.string(), ScalarSchema).optional()
});

const ScriptStoryConfigSchema = z.object({
  entryScene: z.string().min(1),
  coverStage: LocationRefSchema.optional(),
  playOnly: z.boolean(),
  compiledOnly: z.boolean()
});

const ScriptMetaSchema: z.ZodType<ScriptMeta> = z.object({
  id: z.string().regex(ID_PATTERN),
  title: z.string().min(1),
  author: z.string().optional(),
  version: z.string().min(1),
  description: z.string().optional(),
  kind: z.enum(["action", "simulation", "story", "pipeline"]),
  scopes: z.array(z.enum(["sector", "system", "world2d", "globe3d", "pointmap"])).min(1),
  portable: z.boolean(),
  tags: z.array(z.string()),
  builtin: z.boolean().optional(),
  contentHash: z.string().min(1)
});

export const ScriptPackageSchema = z
  .object({
    schemaVersion: z.literal(1),
    meta: ScriptMetaSchema,
    clock: StoryClockConfigSchema.optional(),
    declarations: StoryDeclarationsSchema.optional(),
    modules: z.array(ScriptModuleRecordSchema).min(1),
    inputs: z.record(z.string(), ScriptInputDeclSchema).optional(),
    outputs: z.record(z.string(), ScriptOutputDeclSchema).optional(),
    stores: z.record(z.string(), ScriptStoreDeclSchema).optional(),
    pipeline: ScriptPipelineConfigSchema.optional(),
    story: ScriptStoryConfigSchema.optional()
  })
  .refine(pkg => new Set(pkg.modules.map(module => module.id)).size === pkg.modules.length, "Module ids must be unique")
  .refine(
    pkg =>
      pkg.meta.kind === "pipeline" ||
      pkg.modules.every(module => module.source !== undefined || module.ast !== undefined || module.program),
    "Every module needs source, ast or program"
  )
  .refine(pkg => pkg.meta.kind !== "story" || Boolean(pkg.story && pkg.clock && pkg.declarations), {
    message: "A story package needs story, clock and declarations"
  })
  .refine(
    pkg => pkg.meta.kind !== "pipeline" || Boolean(pkg.pipeline),
    "A pipeline package needs a pipeline"
  ) as unknown as z.ZodType<ScriptPackage>;

export const ScriptWorkspaceBundleSchema = z
  .object({
    schemaVersion: z.literal(1),
    packages: z.array(ScriptPackageSchema),
    activePackageId: z.string().optional(),
    stores: z.record(z.string(), z.record(z.string(), z.record(z.string(), ScalarSchema))).optional()
  })
  .refine(
    workspace => new Set(workspace.packages.map(pkg => pkg.meta.id)).size === workspace.packages.length,
    "Package ids must be unique within a workspace"
  ) as unknown as z.ZodType<ScriptWorkspaceBundle>;

export const ScriptPackFileSchema = z.object({
  format: z.literal("astral-script-pack"),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  entryId: z.string().min(1),
  packages: z.array(ScriptPackageSchema).min(1)
});
export type ScriptPackFile = z.infer<typeof ScriptPackFileSchema>;

export function computeScriptContentHash(
  pkg: Pick<
    ScriptPackage,
    "meta" | "modules" | "inputs" | "outputs" | "stores" | "pipeline" | "clock" | "declarations" | "story"
  >
): string {
  const { contentHash: _contentHash, ...meta } = pkg.meta;
  const payload = JSON.stringify({
    meta,
    modules: pkg.modules.map(module => ({
      id: module.id,
      title: module.title ?? null,
      defaultPov: module.defaultPov ?? null,
      tags: module.tags ?? null,
      source: module.source ?? null,
      ast: module.ast ?? null,
      program: module.program ?? null
    })),
    inputs: pkg.inputs ?? null,
    outputs: pkg.outputs ?? null,
    stores: pkg.stores ?? null,
    pipeline: pkg.pipeline ?? null,
    clock: pkg.clock ?? null,
    declarations: pkg.declarations ?? null,
    story: pkg.story ?? null
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Fill in the content hash and validate a draft package. */
export function sealScriptPackage(
  pkg: Omit<ScriptPackage, "schemaVersion" | "meta"> & { meta: Omit<ScriptMeta, "contentHash"> }
): ScriptPackage {
  const draft = { ...pkg, schemaVersion: 1 as const, meta: { ...pkg.meta, contentHash: "" } };
  draft.meta.contentHash = computeScriptContentHash(draft);
  return ScriptPackageSchema.parse(draft);
}

const ALL_SCOPES = ["sector", "system", "world2d", "globe3d", "pointmap"] as const;

/** Wrap an authored story as a package without changing its hash or payload. */
export function scriptPackageFromStory(bundle: StoryBundle): ScriptPackage {
  return {
    schemaVersion: 1,
    meta: {
      id: bundle.meta.id,
      title: bundle.meta.title,
      ...(bundle.meta.author ? { author: bundle.meta.author } : {}),
      version: bundle.meta.version,
      ...(bundle.meta.blurb ? { description: bundle.meta.blurb } : {}),
      kind: "story",
      scopes: ALL_SCOPES,
      portable: false,
      tags: ["story"],
      contentHash: bundle.meta.contentHash
    },
    clock: bundle.clock,
    declarations: bundle.declarations,
    modules: bundle.chapters.map(ch => ({
      id: ch.id,
      ...(ch.title ? { title: ch.title } : {}),
      ...(ch.defaultPov ? { defaultPov: ch.defaultPov } : {}),
      ...(ch.tags ? { tags: ch.tags } : {}),
      ...(ch.source !== undefined ? { source: ch.source } : {}),
      ...(ch.ast !== undefined ? { ast: ch.ast } : {})
    })),
    story: {
      entryScene: bundle.meta.entryScene,
      ...(bundle.meta.coverStage ? { coverStage: bundle.meta.coverStage } : {}),
      playOnly: bundle.meta.playOnly,
      compiledOnly: bundle.meta.compiledOnly
    }
  };
}

/** Project a story package back to the legacy bundle shape used by the story runtime. */
export function storyBundleFromScript(pkg: ScriptPackage): StoryBundle {
  if (pkg.meta.kind !== "story" || !pkg.story || !pkg.clock || !pkg.declarations) {
    throw new Error(`Package '${pkg.meta.id}' is not a complete story package`);
  }
  return {
    schemaVersion: 1,
    meta: {
      id: pkg.meta.id,
      title: pkg.meta.title,
      ...(pkg.meta.author ? { author: pkg.meta.author } : {}),
      version: pkg.meta.version,
      ...(pkg.meta.description ? { blurb: pkg.meta.description } : {}),
      entryScene: pkg.story.entryScene,
      ...(pkg.story.coverStage ? { coverStage: pkg.story.coverStage } : {}),
      playOnly: pkg.story.playOnly,
      compiledOnly: pkg.story.compiledOnly,
      contentHash: pkg.meta.contentHash
    },
    clock: pkg.clock,
    declarations: pkg.declarations,
    chapters: pkg.modules.map(module => ({
      id: module.id,
      ...(module.title ? { title: module.title } : {}),
      ...(module.defaultPov ? { defaultPov: module.defaultPov } : {}),
      ...(module.tags ? { tags: module.tags } : {}),
      ...(module.source !== undefined ? { source: module.source } : {}),
      ...(module.ast !== undefined ? { ast: module.ast as ChapterAst } : {})
    }))
  };
}

export function parseScriptPackage(text: string): ScriptPackage {
  return ScriptPackageSchema.parse(JSON.parse(text));
}

/** A story hash can be carried unchanged; new packages use the scripting hash. */
export function refreshScriptContentHash(pkg: ScriptPackage): ScriptPackage {
  const next = { ...pkg, meta: { ...pkg.meta, contentHash: "" } };
  next.meta.contentHash = computeScriptContentHash(next);
  return next;
}

export const SCRIPT_KINDS: readonly ScriptKind[] = ["action", "simulation", "story", "pipeline"];
