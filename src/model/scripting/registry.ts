import { z } from "zod";
import type {
  CapabilityContext,
  CapabilityOp,
  CapabilityResult,
  MutationMode,
  QueryDef,
  ScriptEntityKind,
  ScriptEntityRef,
  ScriptRunOptions,
  ScriptScope,
  VerbDef
} from "@/types/scripting";
import { SCRIPT_ENTITY_KINDS } from "@/types/scripting";

const ENTITY_KIND_SET = new Set<string>(SCRIPT_ENTITY_KINDS);

export const EntityInputSchema = z.union([
  z.number().int(),
  z.string().min(1),
  z.object({ kind: z.string().min(1), id: z.union([z.number(), z.string().min(1)]) })
]);
export type EntityInput = z.infer<typeof EntityInputSchema>;

function coerceId(raw: string): number | string {
  return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : raw;
}

/** Accept `12`, `"burg:12"` or `{ kind, id }` and pin it to the expected kind. */
export function toEntityRef(input: EntityInput, expected?: ScriptEntityKind): ScriptEntityRef {
  let ref: ScriptEntityRef;
  if (typeof input === "number") {
    if (!expected) throw new Error("A numeric entity id needs an expected kind");
    ref = { kind: expected, id: input };
  } else if (typeof input === "string") {
    const colon = input.indexOf(":");
    if (colon > 0) ref = { kind: input.slice(0, colon) as ScriptEntityKind, id: coerceId(input.slice(colon + 1)) };
    else if (expected) ref = { kind: expected, id: coerceId(input) };
    else throw new Error(`Entity reference '${input}' needs a kind`);
  } else {
    ref = { kind: input.kind as ScriptEntityKind, id: input.id };
  }
  // a star system is a burg: the sector reads the same record under both names
  const kind =
    (expected === "burg" && ref.kind === "system") || (expected === "system" && ref.kind === "burg")
      ? expected
      : ref.kind;
  if (!ENTITY_KIND_SET.has(kind)) throw new Error(`Unknown entity kind '${kind}'`);
  if (expected && kind !== expected) throw new Error(`Expected ${expected}, got ${kind}`);
  return { kind, id: ref.id };
}

export function entityId(ref: { id: number | string }): number {
  const id = Number(ref.id);
  if (!Number.isInteger(id)) throw new Error(`Entity '${ref.id}' is not numeric`);
  return id;
}

export function matchesEntity(a: ScriptEntityRef, b: ScriptEntityRef): boolean {
  return a.kind === b.kind && String(a.id) === String(b.id);
}

function toSerializable(args: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(args)) as Record<string, unknown>;
}

function formatIssues(error: z.ZodError): string {
  return error.issues.map(issue => `${issue.path.join(".") || "args"}: ${issue.message}`).join("; ");
}

/** One registry for every query and verb; scale adapters register into it. */
export class CapabilityRegistry {
  private readonly queries = new Map<string, QueryDef>();
  private readonly verbs = new Map<string, VerbDef>();

  registerQuery<TItem>(def: QueryDef<TItem>): this {
    if (this.queries.has(def.id)) throw new Error(`Query '${def.id}' is already registered`);
    this.queries.set(def.id, def as unknown as QueryDef);
    return this;
  }

  registerVerb<TArgs extends Record<string, unknown>>(def: VerbDef<TArgs>): this {
    if (this.verbs.has(def.id)) throw new Error(`Capability '${def.id}' is already registered`);
    this.verbs.set(def.id, def as unknown as VerbDef);
    return this;
  }

  query(id: string): QueryDef | undefined {
    return this.queries.get(id);
  }

  verb(id: string): VerbDef | undefined {
    return this.verbs.get(id);
  }

  listQueries(): readonly QueryDef[] {
    return [...this.queries.values()];
  }

  listVerbs(): readonly VerbDef[] {
    return [...this.verbs.values()];
  }

  read(collectionId: string, item: unknown, segments: readonly string[], ctx: CapabilityContext): unknown {
    const def = this.queries.get(collectionId);
    if (!def) throw new Error(`Unknown query '${collectionId}'`);
    return def.readField(item, segments, ctx);
  }

  run(verbId: string, rawArgs: unknown, ctx: CapabilityContext): CapabilityResult {
    const def = this.verbs.get(verbId);
    if (!def) throw new Error(`Unknown capability '${verbId}'`);
    if (!def.scopes.includes(ctx.scope.scale)) {
      throw new Error(`Capability '${verbId}' does not run at scale '${ctx.scope.scale}'`);
    }

    const parsed = def.argsSchema.safeParse(rawArgs);
    if (!parsed.success) throw new Error(`Invalid arguments for '${verbId}': ${formatIssues(parsed.error)}`);
    const args = parsed.data as Record<string, unknown>;

    const check = def.validate?.(args, ctx);
    if (check && !check.ok) throw new Error(check.reason ?? `Capability '${verbId}' is not valid here`);

    const label = def.label?.(args, ctx) ?? def.description;
    const op: CapabilityOp = { verb: verbId, args: toSerializable(args), scope: ctx.scope };
    if (ctx.mode !== "commit") return { verb: verbId, mode: ctx.mode, applied: false, label, op };
    return { verb: verbId, mode: "commit", applied: true, label, op, value: def.apply(args, ctx) };
  }
}

/** A script invocation: one context, a growing op log, and typed query reads. */
export class ScriptCapabilityRun {
  readonly context: CapabilityContext;
  readonly results: CapabilityResult[] = [];

  constructor(
    private readonly registry: CapabilityRegistry,
    options: ScriptRunOptions = {}
  ) {
    this.context = {
      mode: options.mode ?? "commit",
      scope: options.scope ?? { scale: "world2d" },
      ...(options.host !== undefined ? { host: options.host } : {})
    };
  }

  query<T = unknown>(id: string, scopeRef?: ScriptEntityRef): readonly T[] {
    const def = this.requireQuery(id);
    return def.list(this.context, scopeRef) as readonly T[];
  }

  read(collectionId: string, item: unknown, segments: readonly string[]): unknown {
    return this.requireQuery(collectionId).readField(item, segments, this.context);
  }

  run(verbId: string, args: unknown): CapabilityResult {
    const result = this.registry.run(verbId, args, this.context);
    this.results.push(result);
    return result;
  }

  get ops(): readonly CapabilityOp[] {
    return this.results.map(result => result.op);
  }

  get labels(): readonly string[] {
    return this.results.map(result => result.label);
  }

  private requireQuery(id: string): QueryDef {
    const def = this.registry.query(id);
    if (!def) throw new Error(`Unknown query '${id}'`);
    if (!def.scopes.includes(this.context.scope.scale)) {
      throw new Error(`Query '${id}' does not run at scale '${this.context.scope.scale}'`);
    }
    return def;
  }
}

export function scopeFor(mode: MutationMode, scope: ScriptScope, host?: unknown): CapabilityContext {
  return { mode, scope, ...(host !== undefined ? { host } : {}) };
}
