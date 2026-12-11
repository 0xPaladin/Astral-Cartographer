import { DICE, type Die } from "@/types/character-actions";
import {
  type BinaryArithOp,
  type BuiltinFn,
  type CompareOp,
  type ConditionExpr,
  type RngFn,
  STORY_ENTITY_KINDS,
  type StoryEntityKind,
  type StoryEntityRef
} from "@/types/story";

const ENTITY_ALIASES: Record<string, StoryEntityKind> = {
  char: "character",
  sys: "system"
};

const ENTITY_KIND_SET = new Set<string>(STORY_ENTITY_KINDS);
const DIE_SET = new Set<string>(DICE);
const BUILTIN_SET = new Set<string>([
  "count",
  "exists",
  "first",
  "last",
  "sum",
  "avg",
  "min",
  "max",
  "clamp",
  "floor",
  "round",
  "abs",
  "contains"
]);
const RNG_SET = new Set<string>(["float", "chance", "int", "pick", "weighted"]);

export function normalizeEntityKind(raw: string): StoryEntityKind | undefined {
  const mapped = ENTITY_ALIASES[raw] ?? raw;
  return ENTITY_KIND_SET.has(mapped) ? (mapped as StoryEntityKind) : undefined;
}

export function parseEntityRef(token: string): StoryEntityRef | undefined {
  const colon = token.indexOf(":");
  if (colon <= 0 || colon === token.length - 1) return undefined;
  const kind = normalizeEntityKind(token.slice(0, colon));
  if (!kind) return undefined;
  const rawId = token.slice(colon + 1);
  if (/^\d+$/.test(rawId)) return { kind, id: Number.parseInt(rawId, 10) };
  return { kind, id: rawId };
}

export function formatEntityRef(ref: StoryEntityRef): string {
  return `${ref.kind}:${ref.id}`;
}

type TokenKind = "ident" | "number" | "string" | "op" | "punct" | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  pos: number;
}

function tokenizeExpr(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i++;
      let out = "";
      let closed = false;
      while (i < input.length) {
        const c = input[i]!;
        if (c === "\\" && i + 1 < input.length) {
          out += input[i + 1]!;
          i += 2;
          continue;
        }
        if (c === quote) {
          i++;
          closed = true;
          break;
        }
        out += c;
        i++;
      }
      if (!closed) throw new Error(`Unterminated string literal at position ${start}`);
      tokens.push({ kind: "string", value: out, pos: start });
      continue;
    }

    const two = input.slice(i, i + 2);
    if (two === "==" || two === "!=" || two === "<=" || two === ">=") {
      tokens.push({ kind: "op", value: two, pos: i });
      i += 2;
      continue;
    }

    if ("&|!<>+-*/%".includes(ch)) {
      tokens.push({ kind: "op", value: ch, pos: i });
      i++;
      continue;
    }

    if ("().,".includes(ch)) {
      tokens.push({ kind: "punct", value: ch, pos: i });
      i++;
      continue;
    }

    if (/\d/.test(ch)) {
      const start = i;
      while (i < input.length && /[\d.]/.test(input[i]!)) i++;
      const raw = input.slice(start, i);
      if (Number.isNaN(Number(raw))) throw new Error(`Invalid number '${raw}' at position ${start}`);
      tokens.push({ kind: "number", value: raw, pos: start });
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_$:-]/.test(input[i]!)) {
        // Stop before trailing '-' used as subtraction unless part of composite id like regiment:2-1 or planet-2
        if (input[i] === "-" && !/[:a-zA-Z0-9]/.test(input[i + 1] ?? "")) break;
        i++;
      }
      tokens.push({ kind: "ident", value: input.slice(start, i), pos: start });
      continue;
    }

    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }

  tokens.push({ kind: "eof", value: "", pos: input.length });
  return tokens;
}

class ExprParser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]!;
  }

  private consume(): Token {
    const tok = this.peek();
    if (tok.kind !== "eof") this.index++;
    return tok;
  }

  private match(kind: TokenKind, value?: string): boolean {
    const tok = this.peek();
    if (tok.kind !== kind) return false;
    if (value !== undefined && tok.value !== value) return false;
    this.index++;
    return true;
  }

  parse(): ConditionExpr {
    const expr = this.parseOr();
    if (this.peek().kind !== "eof") {
      throw new Error(`Unexpected token '${this.peek().value}' in expression`);
    }
    return expr;
  }

  private parseOr(): ConditionExpr {
    let left = this.parseAnd();
    while (this.match("op", "|")) {
      left = { kind: "logic", op: "|", left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): ConditionExpr {
    let left = this.parseCompare();
    while (this.match("op", "&")) {
      left = { kind: "logic", op: "&", left, right: this.parseCompare() };
    }
    return left;
  }

  private parseCompare(): ConditionExpr {
    const left = this.parseAdd();
    const tok = this.peek();
    if (
      (tok.kind === "op" &&
        (tok.value === "==" ||
          tok.value === "!=" ||
          tok.value === "<" ||
          tok.value === "<=" ||
          tok.value === ">" ||
          tok.value === ">=")) ||
      (tok.kind === "ident" && (tok.value === "has" || tok.value === "in"))
    ) {
      this.consume();
      return { kind: "compare", op: tok.value as CompareOp, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): ConditionExpr {
    let left = this.parseMul();
    while (this.peek().kind === "op" && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value as BinaryArithOp;
      left = { kind: "arith", op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): ConditionExpr {
    let left = this.parseUnary();
    while (
      this.peek().kind === "op" &&
      (this.peek().value === "*" || this.peek().value === "/" || this.peek().value === "%")
    ) {
      const op = this.consume().value as BinaryArithOp;
      left = { kind: "arith", op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): ConditionExpr {
    if (this.match("op", "!")) {
      return { kind: "not", operand: this.parseUnary() };
    }
    if (this.match("op", "-")) {
      const next = this.parseUnary();
      if (next.kind === "literal" && typeof next.value === "number") {
        return { kind: "literal", value: -next.value };
      }
      return { kind: "arith", op: "-", left: { kind: "literal", value: 0 }, right: next };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ConditionExpr {
    if (this.match("punct", "(")) {
      const inner = this.parseOr();
      if (!this.match("punct", ")")) throw new Error("Missing closing ')' in expression");
      return inner;
    }

    const tok = this.consume();
    if (tok.kind === "number") return { kind: "literal", value: Number(tok.value) };
    if (tok.kind === "string") return { kind: "literal", value: tok.value };

    if (tok.kind === "ident") {
      if (tok.value === "true") return { kind: "literal", value: true };
      if (tok.value === "false") return { kind: "literal", value: false };
      if (tok.value === "null") return { kind: "literal", value: null };
      if (DIE_SET.has(tok.value) && this.peek().value !== ".") return { kind: "die", value: tok.value as Die };

      if (tok.value.startsWith("$")) {
        const name = tok.value.slice(1);
        if (!name) throw new Error("Empty local variable name");
        const segments: string[] = [];
        while (this.match("punct", ".")) {
          const seg = this.consume();
          if (seg.kind !== "ident") throw new Error(`Expected property segment after '$${name}.'`);
          segments.push(seg.value);
        }
        return { kind: "local", name, segments };
      }

      if (
        (tok.value === "visited" || tok.value === "visit_count" || tok.value === "pointmap") &&
        this.match("punct", "(")
      ) {
        const args: (string | StoryEntityRef)[] = [];
        if (!this.match("punct", ")")) {
          do {
            const argTok = this.consume();
            if (argTok.kind !== "ident" && argTok.kind !== "string") {
              throw new Error(`Invalid argument '${argTok.value}' in ${tok.value}()`);
            }
            const ref = argTok.kind === "ident" ? parseEntityRef(argTok.value) : undefined;
            args.push(ref ?? argTok.value);
          } while (this.match("punct", ","));
          if (!this.match("punct", ")")) throw new Error(`Missing ')' after ${tok.value}(...)`);
        }
        if (tok.value === "pointmap" && this.match("punct", ".")) {
          const prop = this.consume();
          if (prop.kind !== "ident") throw new Error("Expected property name after pointmap(...)");
          args.push(prop.value);
        }
        return { kind: "call", fn: tok.value, args };
      }

      const segments = [tok.value];
      while (this.match("punct", ".")) {
        const seg = this.consume();
        if (seg.kind !== "ident") throw new Error(`Expected property segment after '.' near '${tok.value}'`);
        segments.push(seg.value);
      }

      if (segments[0] === "query" && segments.length === 2) {
        return this.parseQueryTail(segments[1]!);
      }

      if (this.match("punct", "(")) {
        const args = this.parseExprArgs();
        if (segments[0] === "rng" && segments.length === 2 && RNG_SET.has(segments[1]!)) {
          return { kind: "rng", fn: segments[1] as RngFn, args };
        }
        if (segments.length === 1 && BUILTIN_SET.has(tok.value)) {
          return { kind: "builtin", fn: tok.value as BuiltinFn, args };
        }
        throw new Error(`Unknown function '${segments.join(".")}'`);
      }

      return { kind: "path", segments };
    }

    throw new Error(`Unexpected token '${tok.value || "EOF"}' in expression`);
  }

  private parseExprArgs(): ConditionExpr[] {
    const args: ConditionExpr[] = [];
    if (this.match("punct", ")")) return args;
    do {
      args.push(this.parseOr());
    } while (this.match("punct", ","));
    if (!this.match("punct", ")")) throw new Error("Missing closing ')' in function call");
    return args;
  }

  private parseQueryTail(collection: string): ConditionExpr {
    let where: ConditionExpr | undefined;
    let orderBy: ConditionExpr | undefined;
    let direction: "asc" | "desc" | undefined;
    let top: ConditionExpr | undefined;

    if (this.peek().kind === "ident" && this.peek().value === "where") {
      this.consume();
      where = this.parseOr();
    }
    if (this.peek().kind === "ident" && this.peek().value === "order") {
      this.consume();
      if (this.peek().kind === "ident" && this.peek().value === "by") this.consume();
      orderBy = this.parseOr();
      if (this.peek().kind === "ident" && (this.peek().value === "asc" || this.peek().value === "desc")) {
        direction = this.consume().value as "asc" | "desc";
      }
    }
    if (this.peek().kind === "ident" && this.peek().value === "top") {
      this.consume();
      top = this.parseOr();
    }

    return {
      kind: "query",
      collection,
      ...(where ? { where } : {}),
      ...(orderBy ? { orderBy } : {}),
      ...(direction ? { direction } : {}),
      ...(top ? { top } : {})
    };
  }
}

export function parseConditionExpr(input: string): ConditionExpr {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Empty condition expression");
  if (/^query\.[A-Za-z_][A-Za-z0-9_]*/.test(trimmed)) return parseQueryExpr(trimmed);
  return new ExprParser(tokenizeExpr(trimmed)).parse();
}

function findTopLevelKeyword(input: string, keyword: string, from = 0): number {
  let quote: string | null = null;
  let depth = 0;
  for (let i = from; i < input.length; i++) {
    const ch = input[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth !== 0) continue;
    if (input.startsWith(keyword, i) && (i === 0 || /\s/.test(input[i - 1]!))) {
      const after = input[i + keyword.length];
      if (after === undefined || /\s/.test(after)) return i;
    }
  }
  return -1;
}

/** Parse `query.collection [where expr] [order by expr] [top n]`. */
export function parseQueryExpr(input: string): ConditionExpr {
  const text = input.trim();
  const match = /^query\.([A-Za-z_][A-Za-z0-9_]*)([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`Invalid query '${text}'`);
  const collection = match[1]!;
  let rest = match[2]!.trim();

  const whereIdx = findTopLevelKeyword(rest, "where");
  const orderIdx = findTopLevelKeyword(rest, "order by");
  const topIdx = findTopLevelKeyword(rest, "top");
  const clauseStarts = [whereIdx, orderIdx, topIdx].filter(index => index >= 0).sort((a, b) => a - b);

  const clauseText = (start: number, keywordLength: number): string => {
    const end = clauseStarts.find(index => index > start) ?? rest.length;
    return rest.slice(start + keywordLength, end).trim();
  };

  let where: ConditionExpr | undefined;
  let orderBy: ConditionExpr | undefined;
  let direction: "asc" | "desc" | undefined;
  let top: ConditionExpr | undefined;

  if (whereIdx >= 0) where = parseConditionExpr(clauseText(whereIdx, "where".length));
  if (orderIdx >= 0) {
    let orderText = clauseText(orderIdx, "order by".length);
    const directionMatch = /\s+(asc|desc)$/i.exec(orderText);
    if (directionMatch) {
      direction = directionMatch[1]!.toLowerCase() as "asc" | "desc";
      orderText = orderText.slice(0, directionMatch.index).trim();
    }
    orderBy = parseConditionExpr(orderText);
  }
  if (topIdx >= 0) top = parseConditionExpr(clauseText(topIdx, "top".length));

  rest = rest.slice(0, clauseStarts[0] ?? rest.length).trim();
  if (rest) throw new Error(`Unexpected query text '${rest}'`);

  return {
    kind: "query",
    collection,
    ...(where ? { where } : {}),
    ...(orderBy ? { orderBy } : {}),
    ...(direction ? { direction } : {}),
    ...(top ? { top } : {})
  };
}

export function serializeConditionExpr(expr: ConditionExpr): string {
  switch (expr.kind) {
    case "literal":
      return expr.value === null
        ? "null"
        : typeof expr.value === "string"
          ? JSON.stringify(expr.value)
          : String(expr.value);
    case "die":
      return expr.value;
    case "path":
      return expr.segments.join(".");
    case "local":
      return `$${expr.name}${expr.segments.map(segment => `.${segment}`).join("")}`;
    case "query": {
      const parts = [`query.${expr.collection}`];
      if (expr.where) parts.push(`where ${serializeConditionExpr(expr.where)}`);
      if (expr.orderBy) {
        parts.push(`order by ${serializeConditionExpr(expr.orderBy)}`);
        if (expr.direction) parts.push(expr.direction);
      }
      if (expr.top) parts.push(`top ${serializeConditionExpr(expr.top)}`);
      return parts.join(" ");
    }
    case "builtin":
      return `${expr.fn}(${expr.args.map(serializeConditionExpr).join(", ")})`;
    case "rng":
      return `rng.${expr.fn}(${expr.args.map(serializeConditionExpr).join(", ")})`;
    case "call":
      if (expr.fn === "pointmap" && expr.args.length === 3 && typeof expr.args[2] === "string") {
        const head = expr.args
          .slice(0, 2)
          .map(a => (typeof a === "string" ? a : formatEntityRef(a)))
          .join(", ");
        return `pointmap(${head}).${expr.args[2]}`;
      }
      return `${expr.fn}(${expr.args.map(a => (typeof a === "string" ? a : formatEntityRef(a))).join(", ")})`;
    case "not": {
      const inner = serializeConditionExpr(expr.operand);
      return expr.operand.kind === "logic" || expr.operand.kind === "compare" ? `!(${inner})` : `!${inner}`;
    }
    case "logic":
      return `${wrapLogicChild(expr.left, expr.op)} ${expr.op} ${wrapLogicChild(expr.right, expr.op)}`;
    case "compare":
      return `${serializeConditionExpr(expr.left)} ${expr.op} ${serializeConditionExpr(expr.right)}`;
    case "arith":
      return `${serializeConditionExpr(expr.left)} ${expr.op} ${serializeConditionExpr(expr.right)}`;
  }
}

function wrapLogicChild(expr: ConditionExpr, parentOp: "&" | "|"): string {
  const s = serializeConditionExpr(expr);
  return expr.kind === "logic" && expr.op !== parentOp ? `(${s})` : s;
}
