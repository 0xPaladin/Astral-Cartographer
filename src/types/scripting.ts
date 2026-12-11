import type { ZodType } from "zod";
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
