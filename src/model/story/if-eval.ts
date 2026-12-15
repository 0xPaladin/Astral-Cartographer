import { DIE_SIDES, type Die } from "@/data/character-actions";
import type { ConditionExpr, InlineNode, StoryClockConfig, StoryEntityRef, StoryScalar } from "@/types/story";

export type EvalValue = StoryScalar | Die | undefined;

export interface StoryEvalContext {
  tick: number;
  clock: StoryClockConfig;
  vars: Record<string, StoryScalar>;
  clocks: Record<string, number>;
  activePovId: number;
  povName?: string;
  locals?: Record<string, unknown>;
  it?: unknown;
  stores?: Record<string, StoryScalar>;
  query?: (collection: string) => readonly unknown[];
  rng?: (fn: string, args: unknown[]) => unknown;
  readPovField: (charId: number, segments: readonly string[]) => unknown;
  readEntityField: (ref: StoryEntityRef, segments: readonly string[]) => unknown;
  readEntityName: (ref: StoryEntityRef) => string | undefined;
  readPointmap?: (markerRef: StoryEntityRef, targetRef: StoryEntityRef, prop: string) => unknown;
  getVisitCount: (sceneId: string) => number;
}

export interface FormattedClock {
  tick: number;
  cycle: number;
  phaseIndex: number;
  phase: string;
  unit: string;
  text: string;
}

export function formatStoryClock(config: StoryClockConfig, tick: number): FormattedClock {
  const unit = Math.abs(tick) === 1 ? config.unitSingular : config.unitPlural;
  const ticksPerCycle = config.ticksPerCycle && config.ticksPerCycle > 0 ? config.ticksPerCycle : 1;
  const phases = config.phases?.length ? config.phases : undefined;
  const cycleSize = phases && !config.ticksPerCycle ? phases.length : ticksPerCycle;
  const cycle = Math.floor(tick / cycleSize) + 1;
  const rawPhase = ((tick % cycleSize) + cycleSize) % cycleSize;
  const phaseIndex = phases ? Math.min(phases.length - 1, Math.floor((rawPhase * phases.length) / cycleSize)) : 0;
  const phase = phases ? (phases[phaseIndex] ?? "") : "";

  const text = config.displayTemplate
    ? config.displayTemplate
        .replace(/\{tick\}/g, String(tick))
        .replace(/\{cycle\}/g, String(cycle))
        .replace(/\{phase\}/g, phase)
        .replace(/\{unit\}/g, unit)
    : phase
      ? `Cycle ${cycle} · ${phase}`
      : `${tick} ${unit}`;

  return { tick, cycle, phaseIndex, phase, unit, text };
}

function asDieRank(val: unknown): number | undefined {
  return typeof val === "string" && val in DIE_SIDES ? DIE_SIDES[val as Die] : undefined;
}

function asNumber(val: unknown): number {
  if (typeof val === "number") return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "string") {
    const die = asDieRank(val);
    if (die !== undefined) return die;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function isTruthy(val: unknown): boolean {
  if (Array.isArray(val)) return val.length > 0;
  return Boolean(val);
}

function isEntityRef(value: unknown): value is StoryEntityRef {
  return typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value && "id" in value;
}

function readValuePath(value: unknown, segments: readonly string[]): unknown {
  let current = value;
  for (const segment of segments) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

/** A query record's own field, else the aliases an entity reference reads: `pop`, `revealed`, `diplomacy.state:N` */
function readRecordField(record: unknown, segments: readonly string[]): unknown {
  const own = readValuePath(record, segments);
  if (own !== undefined) return own;
  const [first, second] = segments;
  if (first === "pop") return readValuePath(record, ["population"]);
  if (first === "revealed") {
    const hidden = readValuePath(record, ["hidden"]);
    return typeof hidden === "boolean" ? !hidden : undefined;
  }
  return first === "diplomacy" && second?.startsWith("state:")
    ? readValuePath(record, ["diplomacy", second.slice(6)])
    : undefined;
}

/** A query record as an argument to a verb or a called script: the id a verb addresses it by */
export function entityArg(value: unknown): unknown {
  if (isEntityRef(value) || !value || typeof value !== "object" || Array.isArray(value)) return value;
  const { i, id } = value as { i?: unknown; id?: unknown };
  if (typeof i === "number") return i;
  return typeof id === "number" || typeof id === "string" ? id : value;
}

/** A field of what a name holds: the live record of an entity reference, else the record's own field or alias */
function readFields(value: unknown, segments: readonly string[], ctx: StoryEvalContext): unknown {
  const live = isEntityRef(value) ? ctx.readEntityField(value, segments) : undefined;
  return live !== undefined ? live : readRecordField(value, segments);
}

function resolveLocal(name: string, segments: readonly string[], ctx: StoryEvalContext): unknown {
  const value = ctx.locals?.[name];
  if (!segments.length) return value;
  return readFields(value, segments, ctx);
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function evaluateBuiltin(fn: string, args: ConditionExpr[], ctx: StoryEvalContext): unknown {
  const values = args.map(arg => evaluateConditionExpr(arg, ctx));
  const list = asList(values[0]);
  switch (fn) {
    case "count":
      return list.length;
    case "exists":
      return list.length > 0;
    case "first":
      return list[0];
    case "last":
      return list[list.length - 1];
    case "sum":
    case "avg": {
      const mapper = args[1];
      const mapped = mapper ? list.map(item => evaluateConditionExpr(mapper, { ...ctx, it: item })) : list;
      const numbers = mapped.map(asNumber);
      const total = numbers.reduce((sum, value) => sum + value, 0);
      return fn === "avg" ? (numbers.length ? total / numbers.length : 0) : total;
    }
    case "min":
    case "max": {
      const numbers = (list.length ? list : values).map(asNumber);
      if (!numbers.length) return undefined;
      return fn === "min" ? Math.min(...numbers) : Math.max(...numbers);
    }
    case "clamp":
      return Math.min(asNumber(values[2]), Math.max(asNumber(values[1]), asNumber(values[0])));
    case "floor":
      return Math.floor(asNumber(values[0]));
    case "round": {
      const factor = 10 ** asNumber(values[1] ?? 0);
      return Math.round(asNumber(values[0]) * factor) / factor;
    }
    case "abs":
      return Math.abs(asNumber(values[0]));
    case "contains":
      return values[0] instanceof Set ? (values[0] as Set<unknown>).has(values[1]) : list.includes(values[1]);
    default:
      return undefined;
  }
}

function evaluateQuery(expr: Extract<ConditionExpr, { kind: "query" }>, ctx: StoryEvalContext): unknown {
  let items = [...(ctx.query?.(expr.collection) ?? [])];
  if (expr.where) items = items.filter(item => isTruthy(evaluateConditionExpr(expr.where!, { ...ctx, it: item })));
  if (expr.orderBy) {
    const direction = expr.direction === "desc" ? -1 : 1;
    items.sort((left, right) => {
      const a = evaluateConditionExpr(expr.orderBy!, { ...ctx, it: left });
      const b = evaluateConditionExpr(expr.orderBy!, { ...ctx, it: right });
      if (a === b) return 0;
      const order =
        typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "").localeCompare(String(b ?? ""));
      return order * direction;
    });
  }
  if (expr.top) items = items.slice(0, Math.max(0, asNumber(evaluateConditionExpr(expr.top, ctx))));
  return items;
}

function compareValues(op: string, left: unknown, right: unknown): boolean {
  if (isEntityRef(left) || isEntityRef(right)) {
    // two references name the same entity by kind and id, whatever object carries them
    const same =
      isEntityRef(left) && isEntityRef(right) && left.kind === right.kind && String(left.id) === String(right.id);
    return op === "==" ? same : op === "!=" ? !same : false;
  }
  if (op === "has") {
    if (Array.isArray(left)) return left.includes(right);
    if (typeof left === "string" && typeof right === "string") return left.includes(right);
    return false;
  }
  if (op === "in") {
    if (Array.isArray(right)) return right.includes(left);
    if (typeof right === "string" && typeof left === "string") return right.includes(left);
    return false;
  }

  const leftDie = asDieRank(left);
  const rightDie = asDieRank(right);
  if (leftDie !== undefined && rightDie !== undefined) {
    return compareOrdered(op, leftDie, rightDie);
  }

  if (typeof left === "number" && typeof right === "number") {
    return compareOrdered(op, left, right);
  }

  if (op === "==") return left === right;
  if (op === "!=") return left !== right;
  return compareOrdered(op, String(left ?? ""), String(right ?? ""));
}

function compareOrdered(op: string, a: number | string, b: number | string): boolean {
  switch (op) {
    case "==":
      return a === b;
    case "!=":
      return a !== b;
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case ">=":
      return a >= b;
    default:
      return false;
  }
}

function parseEntitySegment(segment: string): StoryEntityRef | undefined {
  const colon = segment.indexOf(":");
  if (colon <= 0) return undefined;
  const rawKind = segment.slice(0, colon);
  const kind = rawKind === "char" ? "character" : rawKind === "sys" ? "system" : rawKind;
  const rawId = segment.slice(colon + 1);
  const id = /^\d+$/.test(rawId) ? Number.parseInt(rawId, 10) : rawId;
  return { kind: kind as StoryEntityRef["kind"], id };
}

function resolvePath(segments: readonly string[], ctx: StoryEvalContext): unknown {
  const [root, sub, ...rest] = segments;
  if (!root) return undefined;

  if (root === "tick") return ctx.tick;
  if (root === "var") return sub ? ctx.vars[sub] : undefined;
  if (root === "flag") return sub ? Boolean(ctx.vars[sub]) : false;
  if (root === "store") return sub ? ctx.stores?.[sub] : undefined;
  if (root === "it")
    return readFields(
      ctx.it,
      [sub, ...rest].filter((segment): segment is string => Boolean(segment)),
      ctx
    );
  if (ctx.locals && Object.hasOwn(ctx.locals, root)) {
    return readValuePath(
      ctx.locals[root],
      [sub, ...rest].filter((segment): segment is string => Boolean(segment))
    );
  }

  if (root === "clock") {
    if (!sub) return ctx.tick;
    if (sub === "phase") return formatStoryClock(ctx.clock, ctx.tick).phase;
    if (sub === "cycle") return formatStoryClock(ctx.clock, ctx.tick).cycle;
    return ctx.clocks[sub] ?? 0;
  }

  if (root === "pov") {
    if (!sub) return ctx.activePovId;
    if (sub === "id") return ctx.activePovId;
    if (sub === "name") return ctx.povName;
    return ctx.readPovField(ctx.activePovId, [sub, ...rest]);
  }

  const ref = parseEntitySegment(root);
  if (ref) {
    if (ref.kind === "character" && sub && !["relations", "hero"].includes(sub)) {
      const povVal = ctx.readPovField(Number(ref.id), [sub, ...rest]);
      if (povVal !== undefined) return povVal;
    }
    return sub ? ctx.readEntityField(ref, segments.slice(1)) : ref;
  }

  return undefined;
}

export function evaluateConditionExpr(expr: ConditionExpr, ctx: StoryEvalContext): unknown {
  switch (expr.kind) {
    case "literal":
    case "die":
      return expr.value;
    case "path":
      return resolvePath(expr.segments, ctx);
    case "local":
      return resolveLocal(expr.name, expr.segments, ctx);
    case "query":
      return evaluateQuery(expr, ctx);
    case "builtin":
      return evaluateBuiltin(expr.fn, expr.args, ctx);
    case "rng":
      return ctx.rng?.(
        expr.fn,
        expr.args.map(arg => evaluateConditionExpr(arg, ctx))
      );
    case "call": {
      if (expr.fn === "visited") {
        const sceneId = String(expr.args[0] ?? "");
        return ctx.getVisitCount(sceneId) > 0;
      }
      if (expr.fn === "visit_count") {
        const sceneId = String(expr.args[0] ?? "");
        return ctx.getVisitCount(sceneId);
      }
      if (expr.fn === "pointmap" && ctx.readPointmap) {
        const [marker, target, prop] = expr.args;
        if (marker && typeof marker !== "string" && target && typeof target !== "string") {
          return ctx.readPointmap(marker, target, typeof prop === "string" ? prop : "visited");
        }
      }
      return undefined;
    }
    case "not":
      return !isTruthy(evaluateConditionExpr(expr.operand, ctx));
    case "logic":
      if (expr.op === "&") {
        return isTruthy(evaluateConditionExpr(expr.left, ctx)) && isTruthy(evaluateConditionExpr(expr.right, ctx));
      }
      return isTruthy(evaluateConditionExpr(expr.left, ctx)) || isTruthy(evaluateConditionExpr(expr.right, ctx));
    case "compare":
      return compareValues(expr.op, evaluateConditionExpr(expr.left, ctx), evaluateConditionExpr(expr.right, ctx));
    case "arith": {
      const a = asNumber(evaluateConditionExpr(expr.left, ctx));
      const b = asNumber(evaluateConditionExpr(expr.right, ctx));
      switch (expr.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return b === 0 ? 0 : a / b;
        case "%":
          return b === 0 ? 0 : a % b;
      }
    }
  }
}

export interface RenderedInline {
  kind: "text" | "entity";
  text: string;
  ref?: StoryEntityRef;
}

export function renderInlineNodes(inlines: readonly InlineNode[], ctx: StoryEvalContext): RenderedInline[] {
  return inlines.map(node => {
    if (node.kind === "text") return { kind: "text", text: node.text };
    if (node.kind === "entity") {
      const liveName = ctx.readEntityName(node.ref);
      const text = node.label ?? liveName ?? `${node.ref.kind}:${node.ref.id}`;
      return { kind: "entity", text, ref: node.ref };
    }
    const val = resolvePath(node.path, ctx);
    const text = isEntityRef(val)
      ? (ctx.readEntityName(val) ?? `${val.kind}:${val.id}`)
      : val === undefined
        ? ""
        : String(val);
    return { kind: "text", text };
  });
}

export function renderInlineText(inlines: readonly InlineNode[], ctx: StoryEvalContext): string {
  return renderInlineNodes(inlines, ctx)
    .map(part => part.text)
    .join("");
}
