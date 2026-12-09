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

function compareValues(op: string, left: unknown, right: unknown): boolean {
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
    return ctx.readEntityField(ref, segments.slice(1));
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
    return { kind: "text", text: val === undefined ? "" : String(val) };
  });
}

export function renderInlineText(inlines: readonly InlineNode[], ctx: StoryEvalContext): string {
  return renderInlineNodes(inlines, ctx)
    .map(part => part.text)
    .join("");
}
