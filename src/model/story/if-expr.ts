import { DICE, type Die } from "@/types/character-actions";
import {
  type BinaryArithOp,
  type CompareOp,
  type ConditionExpr,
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

    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < input.length && /[a-zA-Z0-9_:-]/.test(input[i]!)) {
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
      if (DIE_SET.has(tok.value) && this.peek().value !== ".") return { kind: "die", value: tok.value as Die };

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
      return { kind: "path", segments };
    }

    throw new Error(`Unexpected token '${tok.value || "EOF"}' in expression`);
  }
}

export function parseConditionExpr(input: string): ConditionExpr {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Empty condition expression");
  return new ExprParser(tokenizeExpr(trimmed)).parse();
}

export function serializeConditionExpr(expr: ConditionExpr): string {
  switch (expr.kind) {
    case "literal":
      return typeof expr.value === "string" ? JSON.stringify(expr.value) : String(expr.value);
    case "die":
      return expr.value;
    case "path":
      return expr.segments.join(".");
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
