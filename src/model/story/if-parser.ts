import { ACTIONS, type ActionId } from "@/types/character-actions";
import type {
  ActionCheckSpec,
  BlockNode,
  ChapterAst,
  CheckOutcomeBranch,
  ChoiceAst,
  CompareOp,
  ConditionExpr,
  EffectOp,
  InlineNode,
  LocationRef,
  SceneAst,
  StageSpec,
  StoryDiagnostic,
  StoryEntityRef,
  StoryScalar,
  TargetRef,
  TransitionKind,
  TriggerAst
} from "@/types/story";
import { formatEntityRef, parseConditionExpr, parseEntityRef, serializeConditionExpr } from "./if-expr";

const SCENE_HEADER_RE = /^===\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*===$/;
const ACTION_SET = new Set<string>(ACTIONS);
const TRANSITION_SET = new Set<string>(["none", "pan", "jump", "descent"]);

interface SourceLine {
  line: number;
  indent: number;
  raw: string;
  trimmed: string;
}

/** Strip comments while keeping exact 1-based line numbers intact. */
function preprocessLines(source: string): SourceLine[] {
  const rawLines = source.replace(/\r\n?/g, "\n").split("\n");
  const out: SourceLine[] = [];
  let inBlock = false;

  for (let idx = 0; idx < rawLines.length; idx++) {
    let line = rawLines[idx]!;
    let cleaned = "";
    let i = 0;
    let quote: string | null = null;

    while (i < line.length) {
      if (inBlock) {
        const end = line.indexOf("*/", i);
        if (end === -1) {
          i = line.length;
        } else {
          inBlock = false;
          i = end + 2;
        }
        continue;
      }

      const ch = line[i]!;
      if (quote) {
        cleaned += ch;
        if (ch === "\\" && i + 1 < line.length) {
          cleaned += line[i + 1]!;
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i++;
        continue;
      }

      if (ch === '"' || ch === "'") {
        quote = ch;
        cleaned += ch;
        i++;
        continue;
      }

      if (line.startsWith("/*", i)) {
        inBlock = true;
        i += 2;
        continue;
      }

      if (line.startsWith("//", i) && (i === 0 || /\s/.test(line[i - 1]!))) {
        break;
      }

      cleaned += ch;
      i++;
    }

    line = cleaned.replace(/\s+$/, "");
    const trimmed = line.trim();
    const indent = line.length - line.trimStart().length;
    out.push({ line: idx + 1, indent, raw: line, trimmed });
  }

  return out;
}

/** Split whitespace-separated arguments while preserving quotes and [...] or (...) groups. */
function splitArgs(input: string): string[] {
  const args: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quote) {
      cur += ch;
      if (ch === "\\" && i + 1 < input.length) {
        cur += input[i + 1]!;
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "[" || ch === "(") depth++;
    if ((ch === "]" || ch === ")") && depth > 0) depth--;
    if (depth === 0 && /\s/.test(ch)) {
      if (cur) {
        args.push(cur);
        cur = "";
      }
      continue;
    }
    cur += ch;
  }
  if (cur) args.push(cur);
  return args;
}

function unquote(val: string): string {
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  return val;
}

function parseList(val: string): string[] {
  const inner = val.startsWith("[") && val.endsWith("]") ? val.slice(1, -1).trim() : val;
  if (!inner) return [];
  return inner
    .split(",")
    .map(item => unquote(item.trim()))
    .filter(Boolean);
}

function parseScalar(token: string): StoryScalar {
  if (token === "true") return true;
  if (token === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(token)) return Number(token);
  return unquote(token);
}

function parseTargetRef(raw: string): TargetRef {
  const trimmed = raw.trim();
  if (trimmed === "@roam") return { kind: "roam" };
  if (trimmed === "@end" || trimmed.startsWith("@end ")) {
    const rest = trimmed.slice(4).trim();
    return rest ? { kind: "end", title: unquote(rest) } : { kind: "end" };
  }
  const dot = trimmed.indexOf(".");
  if (dot > 0) {
    return { kind: "scene", chapterId: trimmed.slice(0, dot), sceneId: trimmed.slice(dot + 1) };
  }
  return { kind: "scene", sceneId: trimmed };
}

function parseInlineTokens(text: string): InlineNode[] {
  const unescaped = text.replace(/^\\([*?@!+-])/, "$1");
  const nodes: InlineNode[] = [];
  let cursor = 0;

  while (cursor < unescaped.length) {
    const esc = unescaped.indexOf("\\[[", cursor);
    const open = unescaped.indexOf("[[", cursor);
    if (open === -1) {
      if (cursor < unescaped.length)
        nodes.push({ kind: "text", text: unescaped.slice(cursor).replace(/\\\[\[/g, "[[") });
      break;
    }
    if (esc !== -1 && esc < open) {
      const before = `${unescaped.slice(cursor, esc)}[[`;
      if (before) nodes.push({ kind: "text", text: before });
      cursor = esc + 3;
      continue;
    }
    const close = unescaped.indexOf("]]", open + 2);
    if (close === -1) {
      nodes.push({ kind: "text", text: unescaped.slice(cursor).replace(/\\\[\[/g, "[[") });
      break;
    }
    if (open > cursor) {
      nodes.push({ kind: "text", text: unescaped.slice(cursor, open).replace(/\\\[\[/g, "[[") });
    }
    const inner = unescaped.slice(open + 2, close).trim();
    const pipe = inner.indexOf("|");
    const refPart = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
    const labelPart = pipe === -1 ? undefined : inner.slice(pipe + 1).trim();
    const entity = parseEntityRef(refPart);
    if (entity) {
      nodes.push({ kind: "entity", ref: entity, ...(labelPart ? { label: labelPart } : {}) });
    } else {
      nodes.push({ kind: "expr", path: refPart.split(".") });
    }
    cursor = close + 2;
  }

  return nodes.length ? nodes : [{ kind: "text", text: "" }];
}

function parseCoordPair(val: string): [number, number] | undefined {
  const parts = parseList(val);
  if (parts.length !== 2) return undefined;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : undefined;
}

function parseStageTokens(tokens: string[], allowFollowPov: boolean): StageSpec {
  if (!tokens.length) throw new Error("Missing scale in @stage directive");
  const scale = tokens[0]!;
  let systemBurgId: number | undefined;
  let bodyId: string | undefined;
  let focusBodyId: string | undefined;
  let markerId: number | undefined;
  let nodeId: number | undefined;
  let zoom: number | undefined;
  let layers: string[] | undefined;
  let transition: TransitionKind | undefined;
  let entityTarget: StoryEntityRef | undefined;
  let cellTarget: number | undefined;
  let coords: [number, number] | undefined;
  let lat: number | undefined;
  let lon: number | undefined;

  for (const tok of tokens.slice(1)) {
    const colon = tok.indexOf(":");
    if (colon <= 0) throw new Error(`Invalid @stage parameter '${tok}'`);
    const key = tok.slice(0, colon);
    const val = tok.slice(colon + 1);
    if (key === "system" || key === "sys" || key === "systemBurgId") {
      const ref = parseEntityRef(tok);
      systemBurgId = ref ? Number(ref.id) : Number(unquote(val));
    } else if (key === "body" || key === "bodyId") {
      bodyId = unquote(val);
    } else if (key === "focus" || key === "focusBodyId") {
      focusBodyId = unquote(val);
    } else if (key === "marker" || key === "markerId") {
      markerId = Number(unquote(val));
    } else if (key === "node" || key === "nodeId") {
      nodeId = Number(unquote(val));
    } else if (key === "zoom") {
      zoom = Number(val);
    } else if (key === "layers") {
      layers = parseList(val);
    } else if (key === "transition") {
      if (!TRANSITION_SET.has(val)) throw new Error(`Unknown transition '${val}'`);
      transition = val as TransitionKind;
    } else if (key === "lat") {
      lat = Number(val);
    } else if (key === "lon") {
      lon = Number(val);
    } else if (key === "target") {
      if (val.startsWith("cell:")) {
        cellTarget = Number(val.slice(5));
      } else if (val.startsWith("[")) {
        coords = parseCoordPair(val);
      } else {
        entityTarget = parseEntityRef(val);
        if (!entityTarget) throw new Error(`Invalid @stage target '${val}'`);
      }
    } else {
      throw new Error(`Unknown @stage option '${key}'`);
    }
  }

  if (scale === "follow_pov") {
    if (!allowFollowPov) throw new Error("follow_pov is not valid as a LocationRef here");
    return {
      scale: "follow_pov",
      ...(zoom !== undefined ? { zoom } : {}),
      ...(layers ? { layers } : {}),
      ...(transition ? { transition } : {})
    };
  }
  if (scale === "sector") {
    return {
      scale: "sector",
      ...(entityTarget || coords ? { target: entityTarget ?? coords } : {}),
      ...(zoom !== undefined ? { zoom } : {}),
      ...(layers ? { layers } : {}),
      ...(transition ? { transition } : {})
    };
  }
  if (scale === "system") {
    if (!systemBurgId || !Number.isFinite(systemBurgId)) throw new Error("@stage system requires system:<id>");
    return {
      scale: "system",
      systemBurgId,
      ...(bodyId ? { bodyId } : {}),
      ...(focusBodyId ? { focusBodyId } : {}),
      ...(layers ? { layers } : {}),
      ...(transition ? { transition } : {})
    };
  }
  if (scale === "world2d") {
    const target = entityTarget ?? (cellTarget !== undefined ? { cell: cellTarget } : coords);
    return {
      scale: "world2d",
      ...(systemBurgId !== undefined ? { systemBurgId } : {}),
      ...(bodyId ? { bodyId } : {}),
      ...(target ? { target } : {}),
      ...(zoom !== undefined ? { zoom } : {}),
      ...(layers ? { layers } : {}),
      ...(transition ? { transition } : {})
    };
  }
  if (scale === "globe3d") {
    const target = entityTarget ?? (lat !== undefined && lon !== undefined ? { lat, lon } : undefined);
    return {
      scale: "globe3d",
      ...(systemBurgId !== undefined ? { systemBurgId } : {}),
      ...(bodyId ? { bodyId } : {}),
      ...(target ? { target } : {}),
      ...(layers ? { layers } : {}),
      ...(transition ? { transition } : {})
    };
  }
  if (scale === "pointmap") {
    if (!markerId || !Number.isFinite(markerId)) throw new Error("@stage pointmap requires marker:<id>");
    return {
      scale: "pointmap",
      ...(systemBurgId !== undefined ? { systemBurgId } : {}),
      ...(bodyId ? { bodyId } : {}),
      markerId,
      ...(nodeId !== undefined ? { nodeId } : {}),
      ...(transition ? { transition } : {})
    };
  }
  throw new Error(`Unknown @stage scale '${scale}'`);
}

function parseTriggerLine(rest: string, line: number): TriggerAst {
  const whenIdx = rest.search(/\s+when\s+/);
  const head = whenIdx === -1 ? rest : rest.slice(0, whenIdx);
  const when = whenIdx === -1 ? undefined : parseConditionExpr(rest.slice(whenIdx + 6));
  const tokens = splitArgs(head);
  if (tokens.length < 2) throw new Error("Incomplete @trigger directive");

  const kind = tokens[0]!;
  if (kind === "click" || kind === "pov") {
    const target = parseEntityRef(tokens[1]!);
    if (!target) throw new Error(`Invalid target '${tokens[1]}' in @trigger ${kind}`);
    return { kind, target, ...(when ? { when } : {}), line };
  }
  if (kind === "enter") {
    const rawTarget = tokens[1]!;
    const target = parseEntityRef(rawTarget) ?? unquote(rawTarget);
    return { kind: "enter", target, ...(when ? { when } : {}), line };
  }
  if (kind === "journey") {
    const target = parseEntityRef(tokens[1]!);
    if (!target) throw new Error(`Invalid journey target '${tokens[1]}'`);
    const segTok = tokens.find(t => t.startsWith("segment:"));
    const segment = segTok ? Number(segTok.slice(8)) : undefined;
    return { kind: "journey", target, ...(segment !== undefined ? { segment } : {}), ...(when ? { when } : {}), line };
  }
  if (kind === "tick") {
    const expr = parseConditionExpr(`tick ${tokens.slice(1).join(" ")}`);
    return { kind: "tick", expr, ...(when ? { when } : {}), line };
  }
  if (kind === "clock") {
    if (tokens.length < 4) throw new Error("@trigger clock requires '<id> <cmp> <number>'");
    const op = tokens[2] as CompareOp;
    const value = Number(tokens[3]);
    if (!["==", "!=", "<", "<=", ">", ">="].includes(op) || !Number.isFinite(value)) {
      throw new Error(`Invalid @trigger clock comparison '${tokens.slice(1).join(" ")}'`);
    }
    return { kind: "clock", clockId: tokens[1]!, op, value, ...(when ? { when } : {}), line };
  }
  throw new Error(`Unknown @trigger kind '${kind}'`);
}

function parseEffectLine(rest: string): EffectOp {
  const trimmed = rest.trim();

  // ! set var.name = expr  OR  ! var.name += expr
  const setMatch = trimmed.match(/^(?:set\s+)?var\.([a-zA-Z_][a-zA-Z0-9_]*)\s*(=|\+=|-=)\s*(.+)$/);
  if (setMatch) {
    return {
      kind: "setVar",
      name: setMatch[1]!,
      op: setMatch[2] as "=" | "+=" | "-=",
      value: parseConditionExpr(setMatch[3]!)
    };
  }

  // ! tick +2 | ! tick set 10
  const tickMatch = trimmed.match(/^tick\s+(?:(\+)(\d+)|set\s+(-?\d+))$/);
  if (tickMatch) {
    return tickMatch[1]
      ? { kind: "tick", op: "+", value: Number(tickMatch[2]) }
      : { kind: "tick", op: "set", value: Number(tickMatch[3]) };
  }

  // ! clock.id +1 | -1 | set 4
  const clockMatch = trimmed.match(/^clock\.([a-zA-Z_][a-zA-Z0-9_]*)\s+(?:([+-])(\d+)|set\s+(\d+))$/);
  if (clockMatch) {
    return clockMatch[2]
      ? { kind: "clock", id: clockMatch[1]!, op: clockMatch[2] as "+" | "-", value: Number(clockMatch[3]) }
      : { kind: "clock", id: clockMatch[1]!, op: "set", value: Number(clockMatch[4]) };
  }

  const tokens = splitArgs(trimmed);
  if (!tokens.length) throw new Error("Empty '!' effect");
  const head = tokens[0]!;

  if (head === "codex.unlock" && tokens[1]) return { kind: "codexUnlock", entryId: unquote(tokens[1]) };
  if (head === "toast" && tokens[1]) return { kind: "toast", message: unquote(tokens.slice(1).join(" ")) };
  if (head === "stage") return { kind: "stage", stage: parseStageTokens(tokens.slice(1), true) };
  if ((head === "layers.show" || head === "layers.hide") && tokens[1]) {
    return { kind: "layers", action: head === "layers.show" ? "show" : "hide", layers: parseList(tokens[1]) };
  }

  if (head === "pov.set" && tokens[1]) {
    const ref = parseEntityRef(tokens[1]);
    if (!ref) throw new Error(`Invalid character ref '${tokens[1]}'`);
    return { kind: "povSet", ref };
  }
  if (head === "pov.give" || head === "pov.take") {
    return { kind: "povItem", action: head === "pov.give" ? "give" : "take", item: unquote(tokens.slice(1).join(" ")) };
  }
  if (head === "pov.ability.add" || head === "pov.ability.remove") {
    return { kind: "povAbility", action: head.endsWith("add") ? "add" : "remove", id: unquote(tokens[1] ?? "") };
  }
  if (head === "pov.injure" || head === "pov.heal") {
    return {
      kind: "povInjury",
      action: head === "pov.injure" ? "injure" : "heal",
      injury: unquote(tokens.slice(1).join(" "))
    };
  }
  if (head === "pov.resolve" || head === "pov.stamina" || head === "pov.xp") {
    const meter = head.slice(4) as "resolve" | "stamina" | "xp";
    const delta = tokens[1] ?? "";
    if (!/^[+-]\d+$/.test(delta)) throw new Error(`Expected +/-number for ${head}`);
    return { kind: "povMeter", meter, op: delta[0] as "+" | "-", value: Number(delta.slice(1)) };
  }

  if (head === "pov.move" || /^[a-zA-Z]+:[^.]+\.move$/.test(head)) {
    const target = head === "pov.move" ? "pov" : parseEntityRef(head.slice(0, -5));
    if (!target) throw new Error(`Invalid move target '${head}'`);
    const loc = parseStageTokens(tokens.slice(1), false) as LocationRef;
    return { kind: "charMove", target, location: loc };
  }

  const relMatch = head.match(/^(pov|[a-zA-Z]+:[^.]+)\.relation\.([a-zA-Z]+:[^.]+)$/);
  if (relMatch && tokens[1]) {
    const actor = relMatch[1] === "pov" ? "pov" : parseEntityRef(relMatch[1]!);
    const target = parseEntityRef(relMatch[2]!);
    if (!actor || !target) throw new Error(`Invalid relation reference '${head}'`);
    return { kind: "charRelation", actor, target, relation: unquote(tokens[1]) };
  }

  if ((head === "reveal" || head === "hide") && tokens[1]) {
    const marker = parseEntityRef(tokens[1]);
    if (!marker) throw new Error(`Invalid marker ref '${tokens[1]}'`);
    const scope = tokens[2] === "for" && tokens[3] === "pov" ? "pov" : "all";
    return { kind: "revealMarker", action: head, marker, scope };
  }

  if (head === "pointmap.node" && tokens.length >= 4) {
    const marker = parseEntityRef(tokens[1]!);
    const nodeId = Number(tokens[2]!.replace(/^node:/, ""));
    const action = tokens[3] as "reveal" | "visit";
    if (!marker || !Number.isFinite(nodeId) || (action !== "reveal" && action !== "visit")) {
      throw new Error(`Invalid pointmap.node syntax`);
    }
    return { kind: "pointmapNode", marker, nodeId, action };
  }

  if (head === "pointmap.route" && tokens.length >= 4) {
    const marker = parseEntityRef(tokens[1]!);
    const routeId = Number(tokens[2]!.replace(/^route:/, ""));
    const status = tokens[3] as "open" | "hidden" | "locked";
    if (!marker || !Number.isFinite(routeId) || !["open", "hidden", "locked"].includes(status)) {
      throw new Error(`Invalid pointmap.route syntax`);
    }
    return { kind: "pointmapRoute", marker, routeId, status };
  }

  if ((head === "journey.reveal" || head === "journey.advance") && tokens[1]) {
    const journey = parseEntityRef(tokens[1]);
    if (!journey) throw new Error(`Invalid journey ref '${tokens[1]}'`);
    const segTok = tokens.find(t => t.startsWith("segment:"));
    return {
      kind: "journey",
      action: head === "journey.reveal" ? "reveal" : "advance",
      journey,
      ...(segTok ? { segment: Number(segTok.slice(8)) } : {})
    };
  }

  if (head.startsWith("world.")) {
    const parts = head.slice(6).split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error(`Invalid world effect '${head}'`);
    const args = tokens.slice(1).map(t => parseEntityRef(t) ?? parseScalar(t));
    return { kind: "world", domain: parts[0], method: parts[1], args };
  }

  throw new Error(`Unrecognized effect '${trimmed}'`);
}

function parseSpeakerLine(rest: string, line: number): BlockNode {
  const tokens = splitArgs(rest);
  if (!tokens.length) throw new Error("@speaker requires a character reference");
  const target = tokens[0] === "pov" ? "pov" : parseEntityRef(tokens[0]!);
  if (!target) throw new Error(`Invalid @speaker target '${tokens[0]}'`);
  let mood: string | undefined;
  let alias: string | undefined;
  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (tok.startsWith("(") && tok.endsWith(")")) {
      mood = tok.slice(1, -1).trim();
    } else if (tok === "as" && tokens[i + 1]) {
      alias = unquote(tokens[++i]!);
    }
  }
  return { kind: "speaker", target, ...(mood ? { mood } : {}), ...(alias ? { alias } : {}), line };
}

class ChapterParser {
  private idx = 0;
  readonly diagnostics: StoryDiagnostic[] = [];

  constructor(
    private readonly chapterId: string,
    private readonly lines: SourceLine[]
  ) {}

  private error(line: number, code: string, message: string, sceneId?: string): void {
    this.diagnostics.push({
      severity: "error",
      code,
      message,
      chapterId: this.chapterId,
      ...(sceneId ? { sceneId } : {}),
      line
    });
  }

  private peek(): SourceLine | undefined {
    return this.lines[this.idx];
  }

  private skipBlank(): void {
    while (this.idx < this.lines.length && !this.lines[this.idx]!.trimmed) this.idx++;
  }

  parse(): ChapterAst {
    let title: string | undefined;
    let defaultPov: StoryEntityRef | undefined;
    let tags: string[] = [];
    const scenes: SceneAst[] = [];

    this.skipBlank();
    while (this.idx < this.lines.length) {
      const cur = this.lines[this.idx]!;
      if (!cur.trimmed) {
        this.idx++;
        continue;
      }
      if (SCENE_HEADER_RE.test(cur.trimmed)) break;
      if (cur.trimmed.startsWith("@chapter")) {
        for (const tok of splitArgs(cur.trimmed.slice(8))) {
          const colon = tok.indexOf(":");
          if (colon <= 0) continue;
          const k = tok.slice(0, colon);
          const v = tok.slice(colon + 1);
          if (k === "title") title = unquote(v);
          else if (k === "pov") defaultPov = parseEntityRef(v);
          else if (k === "tags") tags = parseList(v);
        }
      } else {
        this.error(cur.line, "UNEXPECTED_PREAMBLE", `Unexpected line outside scene: '${cur.trimmed}'`);
      }
      this.idx++;
    }

    while (this.idx < this.lines.length) {
      this.skipBlank();
      const cur = this.peek();
      if (!cur) break;
      const m = cur.trimmed.match(SCENE_HEADER_RE);
      if (!m) {
        this.error(cur.line, "EXPECTED_SCENE", `Expected '=== scene_id ===', got '${cur.trimmed}'`);
        this.idx++;
        continue;
      }
      scenes.push(this.parseScene(m[1]!, cur.line));
    }

    return {
      id: this.chapterId,
      ...(title ? { title } : {}),
      ...(defaultPov ? { defaultPov } : {}),
      tags,
      scenes,
      diagnostics: this.diagnostics
    };
  }

  private parseScene(id: string, line: number): SceneAst {
    this.idx++;
    let title: string | undefined;
    let pov: StoryEntityRef | undefined;
    let stage: StageSpec | undefined;
    const triggers: TriggerAst[] = [];
    let priority = 0;
    let once = false;
    let tags: string[] = [];

    // Header directives sit immediately beneath === id ===
    while (this.idx < this.lines.length) {
      const cur = this.lines[this.idx]!;
      if (!cur.trimmed) {
        this.idx++;
        continue;
      }
      if (SCENE_HEADER_RE.test(cur.trimmed)) break;
      const t = cur.trimmed;
      if (t.startsWith("@title ")) {
        title = unquote(t.slice(7).trim());
      } else if (t.startsWith("@pov ")) {
        const ref = parseEntityRef(t.slice(5).trim());
        if (!ref) this.error(cur.line, "INVALID_POV", `Invalid @pov reference '${t.slice(5).trim()}'`, id);
        else pov = ref;
      } else if (t.startsWith("@stage ")) {
        try {
          stage = parseStageTokens(splitArgs(t.slice(7)), true);
        } catch (err) {
          this.error(cur.line, "INVALID_STAGE", (err as Error).message, id);
        }
      } else if (t.startsWith("@trigger ")) {
        try {
          triggers.push(parseTriggerLine(t.slice(9).trim(), cur.line));
        } catch (err) {
          this.error(cur.line, "INVALID_TRIGGER", (err as Error).message, id);
        }
      } else if (t.startsWith("@priority ")) {
        const n = Number(t.slice(10).trim());
        if (Number.isInteger(n)) priority = n;
        else this.error(cur.line, "INVALID_PRIORITY", "Priority must be an integer", id);
      } else if (t === "@once") {
        once = true;
      } else if (t.startsWith("@tags ")) {
        tags = parseList(t.slice(6).trim());
      } else {
        break;
      }
      this.idx++;
    }

    const { body, choices } = this.parseSequence(0, id, false);
    return {
      id,
      ...(title ? { title } : {}),
      ...(pov ? { pov } : {}),
      ...(stage ? { stage } : {}),
      triggers,
      priority,
      once,
      tags,
      body,
      choices,
      line
    };
  }

  private parseSequence(
    minIndent: number,
    sceneId: string,
    stopOnBranchSibling: boolean
  ): { body: BlockNode[]; choices: ChoiceAst[] } {
    const body: BlockNode[] = [];
    const choices: ChoiceAst[] = [];
    let choiceCounter = 0;

    while (this.idx < this.lines.length) {
      const cur = this.lines[this.idx]!;
      if (!cur.trimmed) {
        this.idx++;
        continue;
      }
      if (SCENE_HEADER_RE.test(cur.trimmed)) break;
      if (cur.indent < minIndent) break;
      if (stopOnBranchSibling && cur.indent === minIndent && (cur.trimmed.startsWith("?:") || cur.trimmed === "-"))
        break;

      const t = cur.trimmed;
      if (t.startsWith("? ") || t === "?") {
        body.push(this.parseConditionBlock(cur.indent, sceneId));
        continue;
      }
      if (t.startsWith("* ") || t.startsWith("+ ")) {
        choices.push(this.parseChoice(cur, sceneId, choiceCounter++));
        continue;
      }
      if (t.startsWith("! ")) {
        try {
          body.push({ kind: "effect", effect: parseEffectLine(t.slice(2)), line: cur.line });
        } catch (err) {
          this.error(cur.line, "INVALID_EFFECT", (err as Error).message, sceneId);
        }
        this.idx++;
        continue;
      }
      if (t.startsWith("@speaker ")) {
        try {
          body.push(parseSpeakerLine(t.slice(9).trim(), cur.line));
        } catch (err) {
          this.error(cur.line, "INVALID_SPEAKER", (err as Error).message, sceneId);
        }
        this.idx++;
        continue;
      }
      if (t === "@narrator") {
        body.push({ kind: "speaker", target: "narrator", line: cur.line });
        this.idx++;
        continue;
      }
      if (t.startsWith("-> ") || t === "@roam" || t === "@end" || t.startsWith("@end ")) {
        const target = parseTargetRef(t.startsWith("-> ") ? t.slice(3) : t);
        body.push({ kind: "jump", target, line: cur.line });
        this.idx++;
        continue;
      }
      if (t === "---") {
        body.push({ kind: "prose", inlines: [], divider: true, line: cur.line });
        this.idx++;
        continue;
      }
      if (t.startsWith("> ")) {
        body.push({ kind: "prose", inlines: parseInlineTokens(t.slice(2)), quote: true, line: cur.line });
        this.idx++;
        continue;
      }
      if (t.startsWith("@")) {
        this.error(cur.line, "UNKNOWN_DIRECTIVE", `Unexpected directive '${t}' inside scene body`, sceneId);
        this.idx++;
        continue;
      }

      // Accumulate contiguous prose lines into one paragraph block
      const startLine = cur.line;
      const paraLines: string[] = [];
      while (this.idx < this.lines.length) {
        const next = this.lines[this.idx]!;
        if (!next.trimmed || next.indent < minIndent || SCENE_HEADER_RE.test(next.trimmed)) break;
        const nt = next.trimmed;
        if (
          nt.startsWith("? ") ||
          nt.startsWith("?:") ||
          nt === "-" ||
          nt.startsWith("* ") ||
          nt.startsWith("+ ") ||
          nt.startsWith("! ") ||
          nt.startsWith("-> ") ||
          nt.startsWith("@") ||
          nt.startsWith("> ") ||
          nt === "---"
        ) {
          break;
        }
        paraLines.push(nt);
        this.idx++;
      }
      body.push({ kind: "prose", inlines: parseInlineTokens(paraLines.join(" ")), line: startLine });
    }

    return { body, choices };
  }

  private parseConditionBlock(baseIndent: number, sceneId: string): BlockNode {
    const start = this.lines[this.idx]!;
    const branches: { condition?: ConditionExpr; body: BlockNode[]; choices: ChoiceAst[]; line: number }[] = [];

    const readCond = (line: SourceLine, prefixLen: number): ConditionExpr | undefined => {
      try {
        return parseConditionExpr(line.trimmed.slice(prefixLen));
      } catch (err) {
        this.error(line.line, "INVALID_EXPR", (err as Error).message, sceneId);
        return undefined;
      }
    };

    const firstCond = readCond(start, 1);
    this.idx++;
    const firstSeq = this.parseSequence(baseIndent + 1, sceneId, false);
    branches.push({ ...(firstCond ? { condition: firstCond } : {}), ...firstSeq, line: start.line });

    while (this.idx < this.lines.length) {
      const cur = this.lines[this.idx]!;
      if (!cur.trimmed) {
        this.idx++;
        continue;
      }
      if (cur.indent !== baseIndent) break;
      if (cur.trimmed.startsWith("?:")) {
        const cond = readCond(cur, 2);
        this.idx++;
        const seq = this.parseSequence(baseIndent + 1, sceneId, false);
        branches.push({ ...(cond ? { condition: cond } : {}), ...seq, line: cur.line });
      } else if (cur.trimmed === "-") {
        this.idx++;
        const seq = this.parseSequence(baseIndent + 1, sceneId, false);
        branches.push({ ...seq, line: cur.line });
        break;
      } else {
        break;
      }
    }

    return { kind: "condition", branches, line: start.line };
  }

  private parseChoice(start: SourceLine, sceneId: string, ordinal: number): ChoiceAst {
    const sticky = start.trimmed.startsWith("+");
    let rest = start.trimmed.slice(1).trim();
    let check: ActionCheckSpec | undefined;
    let condition: ConditionExpr | undefined;
    let lockedText: string | undefined;

    if (rest.startsWith("@check ")) {
      const labelStart = rest.indexOf("[");
      const checkText = labelStart === -1 ? rest.slice(7) : rest.slice(7, labelStart);
      rest = labelStart === -1 ? "" : rest.slice(labelStart);
      try {
        check = parseActionCheck(checkText);
      } catch (err) {
        this.error(start.line, "INVALID_CHECK", (err as Error).message, sceneId);
      }
    } else if (rest.startsWith("?")) {
      const lockedMatch = rest.match(/^\?(.+?)\s*\(locked:\s*("(?:\\.|[^"])*"|'(?:\\.|[^'])*')\s*\)\s*(\[.*)$/);
      if (lockedMatch) {
        try {
          condition = parseConditionExpr(lockedMatch[1]!);
        } catch (err) {
          this.error(start.line, "INVALID_EXPR", (err as Error).message, sceneId);
        }
        lockedText = unquote(lockedMatch[2]!);
        rest = lockedMatch[3]!;
      } else {
        const labelStart = rest.indexOf("[");
        const condText = labelStart === -1 ? rest.slice(1) : rest.slice(1, labelStart);
        rest = labelStart === -1 ? "" : rest.slice(labelStart);
        try {
          condition = parseConditionExpr(condText);
        } catch (err) {
          this.error(start.line, "INVALID_EXPR", (err as Error).message, sceneId);
        }
      }
    }

    const labelMatch = rest.match(/^\[([^\]]*)\]\s*(?:->\s*(.+))?$/);
    if (!labelMatch) {
      this.error(start.line, "INVALID_CHOICE", `Malformed choice '${start.trimmed}'`, sceneId);
      this.idx++;
      return {
        id: `${this.chapterId}.${sceneId}#${ordinal}`,
        sticky,
        label: [{ kind: "text", text: start.trimmed }],
        body: [],
        line: start.line
      };
    }

    const label = parseInlineTokens(labelMatch[1]!.trim());
    const target = labelMatch[2] ? parseTargetRef(labelMatch[2]) : undefined;
    this.idx++;

    if (check) {
      const outcomes = this.parseCheckOutcomes(start.indent + 1, sceneId, start.line);
      return {
        id: `${this.chapterId}.${sceneId}#${ordinal}`,
        sticky,
        label,
        ...(condition ? { condition } : {}),
        ...(lockedText ? { lockedText } : {}),
        check,
        body: [],
        outcomes,
        line: start.line
      };
    }

    const seq = this.parseSequence(start.indent + 1, sceneId, false);
    if (!target) {
      const jump = seq.body.findLast(b => b.kind === "jump");
      if (!jump) {
        this.error(start.line, "MISSING_CHOICE_TARGET", "Choice must declare '-> target' or an indented jump", sceneId);
      }
    }

    return {
      id: `${this.chapterId}.${sceneId}#${ordinal}`,
      sticky,
      label,
      ...(condition ? { condition } : {}),
      ...(lockedText ? { lockedText } : {}),
      body: seq.body,
      ...(target ? { target } : {}),
      line: start.line
    };
  }

  private parseCheckOutcomes(minIndent: number, sceneId: string, checkLine: number): ChoiceAst["outcomes"] {
    const outcomes: Partial<Record<"success" | "fail" | "crit" | "complication", CheckOutcomeBranch>> = {};

    while (this.idx < this.lines.length) {
      const cur = this.lines[this.idx]!;
      if (!cur.trimmed) {
        this.idx++;
        continue;
      }
      if (cur.indent < minIndent || SCENE_HEADER_RE.test(cur.trimmed)) break;
      const m = cur.trimmed.match(/^@(success|fail|crit|complication)\s*->\s*(.+)$/);
      if (!m) {
        this.error(cur.line, "EXPECTED_OUTCOME", `Expected @success/@fail/@crit/@complication inside @check`, sceneId);
        this.idx++;
        continue;
      }
      const key = m[1] as "success" | "fail" | "crit" | "complication";
      const target = parseTargetRef(m[2]!);
      this.idx++;
      const seq = this.parseSequence(cur.indent + 1, sceneId, false);
      outcomes[key] = { target, body: seq.body };
    }

    if (!outcomes.success)
      this.error(checkLine, "MISSING_CHECK_SUCCESS", "@check requires @success -> target", sceneId);
    if (!outcomes.fail) this.error(checkLine, "MISSING_CHECK_FAIL", "@check requires @fail -> target", sceneId);
    if (!outcomes.success || !outcomes.fail) return undefined;

    return {
      success: outcomes.success,
      fail: outcomes.fail,
      ...(outcomes.crit ? { crit: outcomes.crit } : {}),
      ...(outcomes.complication ? { complication: outcomes.complication } : {})
    };
  }
}

function parseActionCheck(raw: string): ActionCheckSpec {
  const tokens = splitArgs(raw.trim());
  const action = tokens[0];
  if (!action || !ACTION_SET.has(action)) throw new Error(`Unknown action '${action ?? ""}' in @check`);

  let dc = 5;
  let advantage = false;
  let disadvantage = false;
  let modifier: number | undefined;
  let actor: StoryEntityRef | undefined;

  for (const tok of tokens.slice(1)) {
    if (tok.startsWith("dc:")) {
      dc = Number(tok.slice(3));
      if (!Number.isInteger(dc)) throw new Error(`Invalid DC '${tok}'`);
    } else if (tok === "adv") {
      advantage = true;
    } else if (tok === "disadv") {
      disadvantage = true;
    } else if (tok.startsWith("mod:")) {
      modifier = Number(tok.slice(4));
      if (!Number.isInteger(modifier)) throw new Error(`Invalid modifier '${tok}'`);
    } else if (tok.startsWith("actor:")) {
      actor = parseEntityRef(tok.slice(6));
      if (!actor) throw new Error(`Invalid actor '${tok}'`);
    } else {
      throw new Error(`Unknown @check modifier '${tok}'`);
    }
  }

  return {
    action: action as ActionId,
    dc,
    ...(advantage ? { advantage } : {}),
    ...(disadvantage ? { disadvantage } : {}),
    ...(modifier !== undefined ? { modifier } : {}),
    ...(actor ? { actor } : {})
  };
}

export function parseChapter(chapterId: string, source: string): ChapterAst {
  return new ChapterParser(chapterId, preprocessLines(source)).parse();
}

export function serializeTargetRef(target: TargetRef): string {
  if (target.kind === "roam") return "@roam";
  if (target.kind === "end") return target.title ? `@end ${JSON.stringify(target.title)}` : "@end";
  return target.chapterId ? `${target.chapterId}.${target.sceneId}` : target.sceneId;
}

function serializeInlines(inlines: InlineNode[]): string {
  return inlines
    .map(node => {
      if (node.kind === "text") return node.text.replace(/\[\[/g, "\\[[");
      if (node.kind === "expr") return `[[${node.path.join(".")}]]`;
      return node.label ? `[[${formatEntityRef(node.ref)}|${node.label}]]` : `[[${formatEntityRef(node.ref)}]]`;
    })
    .join("");
}

function serializeStage(stage: StageSpec): string {
  const parts: string[] = [stage.scale];
  if (stage.scale !== "follow_pov" && stage.scale !== "sector" && stage.systemBurgId !== undefined) {
    parts.push(`system:${stage.systemBurgId}`);
  }
  if (stage.scale !== "follow_pov" && stage.scale !== "sector" && stage.bodyId) {
    parts.push(`body:${JSON.stringify(stage.bodyId)}`);
  }
  if (stage.scale === "system" && stage.focusBodyId) parts.push(`focus:${JSON.stringify(stage.focusBodyId)}`);
  if (stage.scale === "pointmap") {
    parts.push(`marker:${stage.markerId}`);
    if (stage.nodeId !== undefined) parts.push(`node:${stage.nodeId}`);
  }
  if ((stage.scale === "sector" || stage.scale === "world2d" || stage.scale === "globe3d") && stage.target) {
    if ("kind" in stage.target) parts.push(`target:${formatEntityRef(stage.target)}`);
    else if (Array.isArray(stage.target)) parts.push(`target:[${stage.target[0]},${stage.target[1]}]`);
    else if ("cell" in stage.target) parts.push(`target:cell:${stage.target.cell}`);
    else parts.push(`lat:${stage.target.lat} lon:${stage.target.lon}`);
  }
  if ("zoom" in stage && stage.zoom !== undefined) parts.push(`zoom:${stage.zoom}`);
  if ("layers" in stage && stage.layers?.length) parts.push(`layers:[${stage.layers.join(",")}]`);
  if (stage.transition) parts.push(`transition:${stage.transition}`);
  return parts.join(" ");
}

function serializeEffect(effect: EffectOp): string {
  switch (effect.kind) {
    case "setVar":
      return `set var.${effect.name} ${effect.op} ${serializeConditionExpr(effect.value)}`;
    case "tick":
      return effect.op === "+" ? `tick +${effect.value}` : `tick set ${effect.value}`;
    case "clock":
      return effect.op === "set"
        ? `clock.${effect.id} set ${effect.value}`
        : `clock.${effect.id} ${effect.op}${effect.value}`;
    case "codexUnlock":
      return `codex.unlock ${JSON.stringify(effect.entryId)}`;
    case "toast":
      return `toast ${JSON.stringify(effect.message)}`;
    case "povSet":
      return `pov.set ${formatEntityRef(effect.ref)}`;
    case "charMove":
      return `${effect.target === "pov" ? "pov" : formatEntityRef(effect.target)}.move ${serializeStage(effect.location)}`;
    case "povItem":
      return `pov.${effect.action} ${JSON.stringify(effect.item)}`;
    case "povAbility":
      return `pov.ability.${effect.action} ${JSON.stringify(effect.id)}`;
    case "povMeter":
      return `pov.${effect.meter} ${effect.op}${effect.value}`;
    case "povInjury":
      return `pov.${effect.action} ${JSON.stringify(effect.injury)}`;
    case "charRelation":
      return `${effect.actor === "pov" ? "pov" : formatEntityRef(effect.actor)}.relation.${formatEntityRef(effect.target)} ${JSON.stringify(effect.relation)}`;
    case "stage":
      return `stage ${serializeStage(effect.stage)}`;
    case "layers":
      return `layers.${effect.action} [${effect.layers.join(",")}]`;
    case "revealMarker":
      return `${effect.action} ${formatEntityRef(effect.marker)} for ${effect.scope}`;
    case "pointmapNode":
      return `pointmap.node ${formatEntityRef(effect.marker)} node:${effect.nodeId} ${effect.action}`;
    case "pointmapRoute":
      return `pointmap.route ${formatEntityRef(effect.marker)} route:${effect.routeId} ${effect.status}`;
    case "journey":
      return `journey.${effect.action} ${formatEntityRef(effect.journey)}${effect.segment !== undefined ? ` segment:${effect.segment}` : ""}`;
    case "world":
      return `world.${effect.domain}.${effect.method} ${effect.args.map(a => (typeof a === "object" && a !== null ? formatEntityRef(a) : typeof a === "string" ? JSON.stringify(a) : String(a))).join(" ")}`;
  }
}

function serializeBlocks(blocks: BlockNode[], pad: string): string[] {
  const lines: string[] = [];
  for (const b of blocks) {
    if (b.kind === "prose") {
      if (b.divider) lines.push(`${pad}---`);
      else if (b.quote) lines.push(`${pad}> ${serializeInlines(b.inlines)}`);
      else lines.push(`${pad}${serializeInlines(b.inlines)}`);
    } else if (b.kind === "speaker") {
      if (b.target === "narrator") lines.push(`${pad}@narrator`);
      else {
        const who = b.target === "pov" ? "pov" : formatEntityRef(b.target);
        const mood = b.mood ? ` (${b.mood})` : "";
        const alias = b.alias ? ` as ${JSON.stringify(b.alias)}` : "";
        lines.push(`${pad}@speaker ${who}${mood}${alias}`);
      }
    } else if (b.kind === "effect") {
      lines.push(`${pad}! ${serializeEffect(b.effect)}`);
    } else if (b.kind === "jump") {
      lines.push(`${pad}-> ${serializeTargetRef(b.target)}`);
    } else if (b.kind === "condition") {
      b.branches.forEach((br, idx) => {
        if (idx === 0) lines.push(`${pad}? ${br.condition ? serializeConditionExpr(br.condition) : "true"}`);
        else if (br.condition) lines.push(`${pad}?: ${serializeConditionExpr(br.condition)}`);
        else lines.push(`${pad}-`);
        lines.push(...serializeBlocks(br.body, `${pad}  `));
        for (const ch of br.choices) lines.push(...serializeChoice(ch, `${pad}  `));
      });
    }
  }
  return lines;
}

function serializeChoice(choice: ChoiceAst, pad: string): string[] {
  const sigil = choice.sticky ? "+" : "*";
  const label = `[${serializeInlines(choice.label)}]`;
  if (choice.check && choice.outcomes) {
    const parts = [`@check ${choice.check.action}`, `dc:${choice.check.dc}`];
    if (choice.check.advantage) parts.push("adv");
    if (choice.check.disadvantage) parts.push("disadv");
    if (choice.check.modifier !== undefined) parts.push(`mod:${choice.check.modifier}`);
    if (choice.check.actor) parts.push(`actor:${formatEntityRef(choice.check.actor)}`);
    const lines = [`${pad}${sigil} ${parts.join(" ")} ${label}`];
    for (const key of ["success", "crit", "complication", "fail"] as const) {
      const br = choice.outcomes[key];
      if (!br) continue;
      lines.push(`${pad}  @${key} -> ${serializeTargetRef(br.target)}`);
      lines.push(...serializeBlocks(br.body, `${pad}    `));
    }
    return lines;
  }

  const condPart = choice.condition
    ? choice.lockedText
      ? `?${serializeConditionExpr(choice.condition)} (locked: ${JSON.stringify(choice.lockedText)}) `
      : `?${serializeConditionExpr(choice.condition)} `
    : "";
  const targetPart = choice.target ? ` -> ${serializeTargetRef(choice.target)}` : "";
  return [`${pad}${sigil} ${condPart}${label}${targetPart}`, ...serializeBlocks(choice.body, `${pad}  `)];
}

export function serializeChapterAst(chapter: ChapterAst): string {
  const lines: string[] = [];
  if (chapter.title || chapter.defaultPov || chapter.tags.length) {
    const parts: string[] = [];
    if (chapter.title) parts.push(`title:${JSON.stringify(chapter.title)}`);
    if (chapter.defaultPov) parts.push(`pov:${formatEntityRef(chapter.defaultPov)}`);
    if (chapter.tags.length) parts.push(`tags:[${chapter.tags.join(",")}]`);
    lines.push(`@chapter ${parts.join(" ")}`, "");
  }

  for (const scene of chapter.scenes) {
    lines.push(`=== ${scene.id} ===`);
    if (scene.title) lines.push(`@title ${JSON.stringify(scene.title)}`);
    if (scene.pov) lines.push(`@pov ${formatEntityRef(scene.pov)}`);
    if (scene.stage) lines.push(`@stage ${serializeStage(scene.stage)}`);
    for (const trig of scene.triggers) {
      const when = trig.when ? ` when ${serializeConditionExpr(trig.when)}` : "";
      if (trig.kind === "click" || trig.kind === "pov")
        lines.push(`@trigger ${trig.kind} ${formatEntityRef(trig.target)}${when}`);
      else if (trig.kind === "enter")
        lines.push(
          `@trigger enter ${typeof trig.target === "string" ? JSON.stringify(trig.target) : formatEntityRef(trig.target)}${when}`
        );
      else if (trig.kind === "journey")
        lines.push(
          `@trigger journey ${formatEntityRef(trig.target)}${trig.segment !== undefined ? ` segment:${trig.segment}` : ""}${when}`
        );
      else if (trig.kind === "tick") lines.push(`@trigger ${serializeConditionExpr(trig.expr)}${when}`);
      else if (trig.kind === "clock") lines.push(`@trigger clock ${trig.clockId} ${trig.op} ${trig.value}${when}`);
    }
    if (scene.priority !== 0) lines.push(`@priority ${scene.priority}`);
    if (scene.once) lines.push("@once");
    if (scene.tags.length) lines.push(`@tags [${scene.tags.join(",")}]`);
    lines.push(...serializeBlocks(scene.body, ""));
    for (const ch of scene.choices) lines.push(...serializeChoice(ch, ""));
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
