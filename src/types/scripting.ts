import type { ZodType } from "zod";
import type { ChapterAst, LocationRef, StoryClockConfig, StoryDeclarations, StoryScalar } from "./story";
import { STORY_ENTITY_KINDS } from "./story";

/** Entity kinds the script runtime can address: story kinds plus the Astral scales. */
export const SCRIPT_ENTITY_KINDS = [
  ...STORY_ENTITY_KINDS,
  "vessel",
  "body",
  "moon",
  "belt",
  "structure",
  "systemPolity",
  "systemCulture",
  "systemRoute",
  "portal",
  "scheme"
] as const;

export type ScriptEntityKind = (typeof SCRIPT_ENTITY_KINDS)[number];

export interface ScriptEntityRef {
  kind: ScriptEntityKind;
  id: number | string;
}

export type ScriptScale = "sector" | "system" | "world2d" | "globe3d" | "pointmap";

/** How a capability run handles the world: apply now, queue a plan row, or record a replayable op. */
export type MutationMode = "commit" | "plan" | "sandbox";

export interface ScriptScope {
  scale: ScriptScale;
  systemKey?: string;
  bodyId?: string;
  markerId?: number;
}

export interface CapabilityContext<THost = unknown> {
  mode: MutationMode;
  scope: ScriptScope;
  host?: THost;
}

export interface CapabilityOp {
  verb: string;
  args: Record<string, unknown>;
  scope: ScriptScope;
}

export interface CapabilityResult {
  verb: string;
  mode: MutationMode;
  applied: boolean;
  label: string;
  op: CapabilityOp;
  value?: unknown;
}

export interface QueryDef<TItem = unknown> {
  id: string;
  scopes: readonly ScriptScale[];
  entityKind: ScriptEntityKind;
  description: string;
  list(ctx: CapabilityContext, scopeRef?: ScriptEntityRef): readonly TItem[];
  readField(item: TItem, segments: readonly string[], ctx: CapabilityContext): unknown;
}

export interface VerbDef<TArgs extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  scopes: readonly ScriptScale[];
  description: string;
  mutates: boolean;
  argsSchema: ZodType;
  validate?(args: TArgs, ctx: CapabilityContext): { ok: boolean; reason?: string };
  label?(args: TArgs, ctx: CapabilityContext): string;
  apply(args: TArgs, ctx: CapabilityContext): unknown;
}

export interface ScriptRunOptions {
  mode?: MutationMode;
  scope?: ScriptScope;
  host?: unknown;
}

export type ScriptKind = "action" | "simulation" | "story" | "pipeline";

export type ScriptValueType = "boolean" | "number" | "string" | "entity";

export interface ScriptInputDecl {
  type: ScriptValueType;
  required?: boolean;
  default?: StoryScalar;
  label?: string;
  min?: number;
  max?: number;
  choices?: readonly StoryScalar[];
}

export interface ScriptOutputDecl {
  type: ScriptValueType;
  label?: string;
}

export interface ScriptStoreDecl {
  type: ScriptValueType;
  initial?: StoryScalar;
  label?: string;
}

export type ScriptBinding = { fromInput: string } | { fromOutput: string } | { fromStore: string };

export type ScriptArgValue =
  | StoryScalar
  | ScriptBinding
  | ScriptEntityRef
  | ScriptArgValue[]
  | { [key: string]: ScriptArgValue };

export type ScriptStep =
  | { kind: "verb"; id: string; verb: string; args: Record<string, ScriptArgValue> }
  | { kind: "call"; id: string; scriptId: string; inputs?: Record<string, ScriptArgValue>; output?: string }
  | { kind: "set"; id: string; output: string; value: ScriptArgValue }
  | {
      kind: "if";
      id: string;
      when: { left: ScriptArgValue; op: "==" | "!=" | "<" | "<=" | ">" | ">="; right: ScriptArgValue };
      thenSteps: ScriptStep[];
      elseSteps?: ScriptStep[];
    };

export interface ScriptProgram {
  steps: ScriptStep[];
}

export interface ScriptModuleRecord {
  id: string;
  title?: string;
  defaultPov?: number;
  tags?: string[];
  source?: string;
  ast?: ChapterAst;
  program?: ScriptProgram;
}

export interface PipelineStepRef {
  id: string;
  scriptId: string;
  enabled: boolean;
  inputs?: Record<string, ScriptArgValue>;
}

export interface PipelinePhase {
  id: string;
  label: string;
  mode: "direct" | "plan";
  budgetVar?: string;
  standbyLimit?: number;
  steps: PipelineStepRef[];
}

export interface ScriptPipelineConfig {
  mode: "sequential" | "phased";
  steps?: PipelineStepRef[];
  phases?: PipelinePhase[];
  defaults?: Record<string, StoryScalar>;
}

export interface ScriptMeta {
  id: string;
  title: string;
  author?: string;
  version: string;
  description?: string;
  kind: ScriptKind;
  scopes: readonly ScriptScale[];
  portable: boolean;
  tags: readonly string[];
  builtin?: boolean;
  contentHash: string;
}

export interface ScriptStoryConfig {
  entryScene: string;
  coverStage?: LocationRef;
  playOnly: boolean;
  compiledOnly: boolean;
}

export interface ScriptPackage {
  schemaVersion: 1;
  meta: ScriptMeta;
  clock?: StoryClockConfig;
  declarations?: StoryDeclarations;
  modules: ScriptModuleRecord[];
  inputs?: Record<string, ScriptInputDecl>;
  outputs?: Record<string, ScriptOutputDecl>;
  stores?: Record<string, ScriptStoreDecl>;
  pipeline?: ScriptPipelineConfig;
  story?: ScriptStoryConfig;
}

export interface ScriptWorkspaceBundle {
  schemaVersion: 1;
  packages: ScriptPackage[];
  activePackageId?: string;
  stores?: Record<string, Record<string, Record<string, StoryScalar>>>;
}

export type ScriptRunValue = StoryScalar | readonly ScriptRunValue[] | { readonly [key: string]: ScriptRunValue };

export type ScriptScalar = StoryScalar;

export interface ScriptRunResult {
  scriptId: string;
  mode: MutationMode;
  ok: boolean;
  outputs: Record<string, ScriptRunValue>;
  ops: readonly CapabilityOp[];
  labels: readonly string[];
  calls: readonly ScriptRunResult[];
  error?: string;
  durationMs: number;
}

export interface ScriptPreviewRow {
  verb: string;
  label: string;
  args: Record<string, unknown>;
}
