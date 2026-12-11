import { type CapabilityRegistry, ScriptCapabilityRun } from "@/model/scripting/registry";
import type {
  CapabilityOp,
  MutationMode,
  ScriptArgValue,
  ScriptPackage,
  ScriptPipelineConfig,
  ScriptPreviewRow,
  ScriptRunResult,
  ScriptRunValue,
  ScriptScalar,
  ScriptScope,
  ScriptStep
} from "@/types/scripting";

const MAX_CALL_DEPTH = 8;

export interface ScriptRunOptions {
  inputs?: Record<string, ScriptScalar>;
  mode?: MutationMode;
  scope?: ScriptScope;
  host?: unknown;
  resolve?: (id: string) => ScriptPackage | undefined;
}

interface RunContext {
  pkg: ScriptPackage;
  mode: MutationMode;
  scope: ScriptScope;
  host?: unknown;
  inputs: Record<string, ScriptScalar>;
  outputs: Record<string, ScriptRunValue>;
  stores: Record<string, ScriptScalar>;
  run: ScriptCapabilityRun;
  ops: CapabilityOp[];
  labels: string[];
  calls: ScriptRunResult[];
  depth: number;
  stack: readonly string[];
  resolver?: (id: string) => ScriptPackage | undefined;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isBinding(
  value: ScriptArgValue
): value is { fromInput: string } | { fromOutput: string } | { fromStore: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    ("fromInput" in value || "fromOutput" in value || "fromStore" in value)
  );
}

function isEntityRef(value: ScriptArgValue): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value && "id" in value;
}

function readOutputPath(outputs: Record<string, ScriptRunValue>, path: string): ScriptRunValue | undefined {
  const [head, ...rest] = path.split(".");
  let current: ScriptRunValue | undefined = head ? outputs[head] : undefined;
  for (const key of rest) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) return undefined;
    current = (current as { readonly [key: string]: ScriptRunValue })[key];
  }
  return current;
}

function resolveValue(value: ScriptArgValue, ctx: RunContext): unknown {
  if (isBinding(value)) {
    if ("fromInput" in value) {
      const found = ctx.inputs[value.fromInput];
      if (found === undefined) throw new Error(`Unknown input '${value.fromInput}'`);
      return found;
    }
    if ("fromStore" in value) {
      const found = ctx.stores[value.fromStore];
      if (found === undefined) throw new Error(`Unknown store '${value.fromStore}'`);
      return found;
    }
    const found = readOutputPath(ctx.outputs, value.fromOutput);
    if (found === undefined) throw new Error(`Unknown output '${value.fromOutput}'`);
    return found;
  }
  if (Array.isArray(value)) return value.map(entry => resolveValue(entry, ctx));
  if (isEntityRef(value)) return value;
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) out[key] = resolveValue(entry, ctx);
    return out;
  }
  return value;
}

function resolveArgs(args: Record<string, ScriptArgValue>, ctx: RunContext): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) out[key] = resolveValue(value, ctx);
  return out;
}

function compare(left: unknown, op: string, right: unknown): boolean {
  if (op === "==") return left === right;
  if (op === "!=") return left !== right;
  if (typeof left === "number" && typeof right === "number") {
    if (op === "<") return left < right;
    if (op === "<=") return left <= right;
    if (op === ">") return left > right;
    if (op === ">=") return left >= right;
  }
  const a = String(left ?? "");
  const b = String(right ?? "");
  if (op === "<") return a < b;
  if (op === "<=") return a <= b;
  if (op === ">") return a > b;
  if (op === ">=") return a >= b;
  return false;
}

function validateInput(
  name: string,
  type: string,
  value: ScriptScalar,
  decl: { min?: number; max?: number; choices?: readonly ScriptScalar[] }
): void {
  if (type === "boolean" && typeof value !== "boolean") throw new Error(`Input '${name}' must be a boolean`);
  if (type === "number" && typeof value !== "number") throw new Error(`Input '${name}' must be a number`);
  if ((type === "string" || type === "entity") && typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Input '${name}' must be a string or entity id`);
  }
  if (typeof value === "number") {
    if (decl.min !== undefined && value < decl.min) throw new Error(`Input '${name}' must be >= ${decl.min}`);
    if (decl.max !== undefined && value > decl.max) throw new Error(`Input '${name}' must be <= ${decl.max}`);
  }
  if (decl.choices?.length && !decl.choices.includes(value)) {
    throw new Error(`Input '${name}' must be one of ${decl.choices.map(choice => String(choice)).join(", ")}`);
  }
}

function resolveInputs(pkg: ScriptPackage, provided: Record<string, ScriptScalar>): Record<string, ScriptScalar> {
  const out: Record<string, ScriptScalar> = {};
  for (const [name, decl] of Object.entries(pkg.inputs ?? {})) {
    const value = Object.hasOwn(provided, name) ? provided[name] : decl.default;
    if (value === undefined) {
      if (decl.required !== false) throw new Error(`Missing required input '${name}'`);
      continue;
    }
    validateInput(name, decl.type, value, decl);
    out[name] = value;
  }
  return out;
}

function pipelineSteps(pipeline: ScriptPipelineConfig): NonNullable<ScriptPipelineConfig["steps"]> {
  if (pipeline.mode === "sequential") return pipeline.steps ?? [];
  return (pipeline.phases ?? []).flatMap(phase => phase.steps);
}

export class ScriptRunner {
  constructor(
    private readonly registry: CapabilityRegistry,
    private readonly resolver?: (id: string) => ScriptPackage | undefined
  ) {}

  run(pkg: ScriptPackage, options: ScriptRunOptions = {}): ScriptRunResult {
    return this.execute(pkg, options, 0, []);
  }

  /** Runs against the sandbox sink: outputs and preview rows without touching the world. */
  preview(pkg: ScriptPackage, options: ScriptRunOptions = {}): ScriptRunResult {
    return this.execute(pkg, { ...options, mode: "sandbox" }, 0, []);
  }

  private execute(
    pkg: ScriptPackage,
    options: ScriptRunOptions,
    depth: number,
    stack: readonly string[]
  ): ScriptRunResult {
    const started = performance.now();
    const mode: MutationMode = options.mode ?? "commit";
    const scope: ScriptScope = options.scope ?? { scale: pkg.meta.scopes[0] ?? "world2d" };
    const run = new ScriptCapabilityRun(this.registry, {
      mode,
      scope,
      ...(options.host !== undefined ? { host: options.host } : {})
    });
    let ctx: RunContext | null = null;

    try {
      if (depth >= MAX_CALL_DEPTH) throw new Error(`Script call depth exceeded ${MAX_CALL_DEPTH}`);
      if (stack.includes(pkg.meta.id)) throw new Error(`Recursive script call '${pkg.meta.id}'`);

      const stores: Record<string, ScriptScalar> = { ...(pkg.pipeline?.defaults ?? {}) };
      for (const [name, decl] of Object.entries(pkg.stores ?? {})) {
        if (decl.initial !== undefined) stores[name] = decl.initial;
      }

      ctx = {
        pkg,
        mode,
        scope,
        ...(options.host !== undefined ? { host: options.host } : {}),
        inputs: resolveInputs(pkg, options.inputs ?? {}),
        outputs: {},
        stores,
        run,
        ops: [],
        labels: [],
        calls: [],
        depth,
        stack,
        ...((options.resolve ?? this.resolver) ? { resolver: options.resolve ?? this.resolver } : {})
      };

      if (pkg.pipeline) this.runPipeline(ctx);
      else {
        const program = pkg.modules.find(module => module.program)?.program;
        if (!program) throw new Error(`Package '${pkg.meta.id}' has no headless program`);
        this.runSteps(program.steps, ctx);
      }

      return this.result(ctx, true, undefined, started);
    } catch (error) {
      return {
        scriptId: pkg.meta.id,
        mode,
        ok: false,
        outputs: ctx?.outputs ?? {},
        ops: ctx?.ops ?? [],
        labels: ctx?.labels ?? [],
        calls: ctx?.calls ?? [],
        error: message(error),
        durationMs: Math.round(performance.now() - started)
      };
    }
  }

  private result(ctx: RunContext, ok: boolean, error: string | undefined, started: number): ScriptRunResult {
    return {
      scriptId: ctx.pkg.meta.id,
      mode: ctx.mode,
      ok,
      outputs: ctx.outputs,
      ops: ctx.ops,
      labels: ctx.labels,
      calls: ctx.calls,
      ...(error ? { error } : {}),
      durationMs: Math.round(performance.now() - started)
    };
  }

  private runPipeline(ctx: RunContext): void {
    for (const step of pipelineSteps(ctx.pkg.pipeline!)) {
      if (!step.enabled) continue;
      const child = this.resolveScript(step.scriptId, ctx);
      const inputs = step.inputs
        ? { ...ctx.inputs, ...(resolveArgs(step.inputs, ctx) as Record<string, ScriptScalar>) }
        : ctx.inputs;
      const result = this.execute(
        child,
        { inputs, mode: ctx.mode, scope: ctx.scope, host: ctx.host, resolve: ctx.resolver },
        ctx.depth + 1,
        [...ctx.stack, ctx.pkg.meta.id]
      );
      this.mergeChild(step.id, result, ctx);
    }
  }

  private runSteps(steps: readonly ScriptStep[], ctx: RunContext): void {
    for (const step of steps) {
      try {
        this.runStep(step, ctx);
      } catch (error) {
        throw new Error(`Step '${step.id}': ${message(error)}`);
      }
    }
  }

  private runStep(step: ScriptStep, ctx: RunContext): void {
    switch (step.kind) {
      case "verb": {
        const result = ctx.run.run(step.verb, resolveArgs(step.args, ctx));
        ctx.ops.push(result.op);
        ctx.labels.push(result.label);
        return;
      }
      case "set":
        ctx.outputs[step.output] = resolveValue(step.value, ctx) as ScriptRunValue;
        return;
      case "if": {
        const left = resolveValue(step.when.left, ctx);
        const right = resolveValue(step.when.right, ctx);
        this.runSteps(compare(left, step.when.op, right) ? step.thenSteps : (step.elseSteps ?? []), ctx);
        return;
      }
      case "call": {
        const child = this.resolveScript(step.scriptId, ctx);
        const inputs = step.inputs ? (resolveArgs(step.inputs, ctx) as Record<string, ScriptScalar>) : {};
        const result = this.execute(
          child,
          { inputs, mode: ctx.mode, scope: ctx.scope, host: ctx.host, resolve: ctx.resolver },
          ctx.depth + 1,
          [...ctx.stack, ctx.pkg.meta.id]
        );
        this.mergeChild(step.output ?? step.id, result, ctx);
        if (step.output) ctx.outputs[step.output] = result.outputs;
        return;
      }
    }
  }

  private resolveScript(id: string, ctx: RunContext): ScriptPackage {
    const resolve = ctx.resolver;
    if (!resolve) throw new Error(`No script resolver for '${id}'`);
    const pkg = resolve(id);
    if (!pkg) throw new Error(`Unknown script '${id}'`);
    return pkg;
  }

  private mergeChild(stepId: string, result: ScriptRunResult, ctx: RunContext): void {
    ctx.calls.push(result);
    ctx.ops.push(...result.ops);
    ctx.labels.push(...result.labels);
    if (!result.ok) throw new Error(`Called script '${result.scriptId}' failed: ${result.error ?? "unknown error"}`);
    for (const [key, value] of Object.entries(result.outputs)) ctx.outputs[`${stepId}.${key}`] = value;
  }
}

/** Flatten a completed run into the rows a Dry-Run preview shows. */
export function scriptPreviewRows(result: ScriptRunResult): ScriptPreviewRow[] {
  return result.ops.map((op: CapabilityOp, index: number) => ({
    verb: op.verb,
    label: result.labels[index] ?? op.verb,
    args: op.args
  }));
}
