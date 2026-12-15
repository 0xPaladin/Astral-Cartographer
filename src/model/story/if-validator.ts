import { ACTIONS } from "@/types/character-actions";
import type {
  BlockNode,
  ChapterAst,
  ChoiceAst,
  ConditionExpr,
  EffectOp,
  LocationRef,
  SceneAst,
  StageSpec,
  StoryBundle,
  StoryDiagnostic,
  StoryEntityRef,
  TargetRef,
  TriggerAst
} from "@/types/story";
import { formatEntityRef, parseEntityRef } from "./if-expr";
import { LEGACY_WORLD_EFFECTS, parseChapter } from "./if-parser";

const ACTION_SET = new Set<string>(ACTIONS);
const ATTRIBUTE_SET = new Set<string>(["might", "agility", "wits", "presence"]);
const POV_BUILTINS = new Set<string>([
  "id",
  "name",
  "actions",
  "inventory",
  "abilities",
  "resolve",
  "stamina",
  "xp",
  "injuries",
  "relations",
  ...ATTRIBUTE_SET
]);

export interface StoryWorldLookup {
  hasEntity: (ref: StoryEntityRef, context?: { systemBurgId?: number; bodyId?: string }) => boolean;
  hasLayer?: (layerId: string) => boolean;
  /** Returns false if a referenced sector world has unpinned non-journaled edits. */
  isWorldStable?: (systemBurgId: number, bodyId?: string) => boolean;
  hasCapability?: (verb: string) => boolean;
  hasScript?: (scriptId: string) => boolean;
}

export interface IndexedScene {
  chapterId: string;
  qualifiedId: string;
  scene: SceneAst;
}

export interface StorySceneIndex {
  byQualifiedId: Map<string, IndexedScene>;
  byShortId: Map<string, IndexedScene[]>;
}

export type TargetResolution =
  | { status: "resolved"; entry: IndexedScene }
  | { status: "missing" }
  | { status: "ambiguous"; candidates: string[] };

export interface ValidatedStory {
  chapters: ChapterAst[];
  index: StorySceneIndex;
  diagnostics: StoryDiagnostic[];
}

export function buildStoryIndex(chapters: ChapterAst[]): StorySceneIndex {
  const byQualifiedId = new Map<string, IndexedScene>();
  const byShortId = new Map<string, IndexedScene[]>();

  for (const ch of chapters) {
    for (const scene of ch.scenes) {
      const qualifiedId = `${ch.id}.${scene.id}`;
      const entry: IndexedScene = { chapterId: ch.id, qualifiedId, scene };
      if (!byQualifiedId.has(qualifiedId)) byQualifiedId.set(qualifiedId, entry);
      const bucket = byShortId.get(scene.id) ?? [];
      bucket.push(entry);
      byShortId.set(scene.id, bucket);
    }
  }

  return { byQualifiedId, byShortId };
}

export function resolveSceneTarget(
  index: StorySceneIndex,
  fromChapterId: string,
  target: Pick<Extract<TargetRef, { kind: "scene" }>, "sceneId" | "chapterId">
): TargetResolution {
  if (target.chapterId) {
    const found = index.byQualifiedId.get(`${target.chapterId}.${target.sceneId}`);
    return found ? { status: "resolved", entry: found } : { status: "missing" };
  }
  const sameChapter = index.byQualifiedId.get(`${fromChapterId}.${target.sceneId}`);
  if (sameChapter) return { status: "resolved", entry: sameChapter };

  const matches = index.byShortId.get(target.sceneId) ?? [];
  if (matches.length === 1) return { status: "resolved", entry: matches[0]! };
  if (matches.length > 1) return { status: "ambiguous", candidates: matches.map(m => m.qualifiedId) };
  return { status: "missing" };
}

function parseEntryRef(entryScene: string): { chapterId?: string; sceneId: string } {
  const dot = entryScene.indexOf(".");
  return dot > 0
    ? { chapterId: entryScene.slice(0, dot), sceneId: entryScene.slice(dot + 1) }
    : { sceneId: entryScene };
}

function stageContext(stage?: StageSpec | LocationRef): { systemBurgId?: number; bodyId?: string } | undefined {
  if (!stage || stage.scale === "follow_pov" || stage.scale === "sector") return undefined;
  return {
    ...(stage.systemBurgId !== undefined ? { systemBurgId: stage.systemBurgId } : {}),
    ...(stage.bodyId ? { bodyId: stage.bodyId } : {})
  };
}

function walkExpr(expr: ConditionExpr, visit: (node: ConditionExpr) => void): void {
  visit(expr);
  switch (expr.kind) {
    case "query":
      if (expr.where) walkExpr(expr.where, visit);
      if (expr.orderBy) walkExpr(expr.orderBy, visit);
      if (expr.top) walkExpr(expr.top, visit);
      return;
    case "builtin":
    case "rng":
      for (const arg of expr.args) walkExpr(arg, visit);
      return;
    case "not":
      walkExpr(expr.operand, visit);
      return;
    case "logic":
    case "compare":
    case "arith":
      walkExpr(expr.left, visit);
      walkExpr(expr.right, visit);
      return;
    case "literal":
    case "die":
    case "path":
    case "local":
    case "call":
      return;
  }
}

function effectExprs(effect: EffectOp): ConditionExpr[] {
  switch (effect.kind) {
    case "setVar":
    case "setOutput":
    case "setStore":
      return [effect.value];
    case "callScript":
      return Object.values(effect.args);
    case "emit":
      return Object.values(effect.payload);
    case "capability":
      return effect.args;
    default:
      return [];
  }
}

function validateScriptDsl(
  chapters: ChapterAst[],
  pushDiag: (diag: StoryDiagnostic) => void,
  lookup?: StoryWorldLookup
): void {
  for (const chapter of chapters) {
    const portable = chapter.script?.portable === true;
    const report = (line: number, code: string, message: string, severity: StoryDiagnostic["severity"] = "error") =>
      pushDiag({ severity, code, message, chapterId: chapter.id, line });

    const checkExpr = (expr: ConditionExpr, scope: ReadonlySet<string>, line: number): void => {
      walkExpr(expr, node => {
        if (node.kind === "local" && !scope.has(node.name)) {
          report(line, "UNBOUND_LOCAL", `Local '$${node.name}' is not declared in this scope`);
        }
        if (portable && node.kind === "path") {
          const ref = parseEntityRef(node.segments[0] ?? "");
          if (ref && typeof ref.id === "number") {
            report(
              line,
              "PORTABLE_HARDCODED_ENTITY",
              `Portable script hardcodes '${formatEntityRef(ref)}'; use an input or query instead`,
              "warning"
            );
          }
        }
      });
    };

    const checkEffect = (effect: EffectOp, scope: Set<string>, line: number, inLoop: boolean): void => {
      for (const expr of effectExprs(effect)) checkExpr(expr, scope, line);
      if (effect.kind === "loopControl" && !inLoop) {
        report(line, "LOOP_CONTROL_OUTSIDE_LOOP", `'! ${effect.action}' is only valid inside a for loop`);
      }
      if (effect.kind === "callScript" && effect.output) scope.add(effect.output);
      // a literal `world.*` call outside the story-era set is a capability the registry must know
      const literal = effect.kind === "world" && !LEGACY_WORLD_EFFECTS.has(`${effect.domain}.${effect.method}`);
      const verb =
        effect.kind === "capability" ? effect.verb : literal ? `world.${effect.domain}.${effect.method}` : null;
      if (verb && lookup?.hasCapability && !lookup.hasCapability(verb)) {
        report(line, "UNKNOWN_CAPABILITY", `Unknown capability '${verb}'`);
      }
      if (effect.kind === "callScript" && lookup?.hasScript && !lookup.hasScript(effect.scriptId)) {
        report(line, "UNKNOWN_CALL_TARGET", `Unknown script '${effect.scriptId}'`);
      }
    };

    const checkBlocks = (
      blocks: BlockNode[],
      inheritedScope: ReadonlySet<string>,
      inLoop: boolean,
      sceneId?: string
    ): void => {
      const scope = new Set(inheritedScope);
      for (const block of blocks) {
        if (block.kind === "let") {
          checkExpr(block.value, scope, block.line);
          scope.add(block.name);
        } else if (block.kind === "for") {
          checkExpr(block.iterable, scope, block.line);
          const child = new Set(scope);
          child.add(block.item);
          checkBlocks(block.body, child, true, sceneId);
        } else if (block.kind === "propose") {
          if (chapter.script?.kind === "action") {
            report(block.line, "PROPOSE_IN_DIRECT_SCRIPT", "Propose belongs in a simulation plan", "warning");
          }
          if (block.proposal.actor) checkExpr(block.proposal.actor, scope, block.line);
          if (block.proposal.target) checkExpr(block.proposal.target, scope, block.line);
          if (block.proposal.score) checkExpr(block.proposal.score, scope, block.line);
          checkBlocks(block.body, scope, inLoop, sceneId);
        } else if (block.kind === "condition") {
          for (const branch of block.branches) {
            if (branch.condition) checkExpr(branch.condition, scope, branch.line);
            checkBlocks(branch.body, scope, inLoop, sceneId);
            for (const choice of branch.choices) {
              if (choice.condition) checkExpr(choice.condition, scope, choice.line);
              checkBlocks(choice.body, scope, inLoop, sceneId);
            }
          }
        } else if (block.kind === "effect") {
          checkEffect(block.effect, scope, block.line, inLoop);
        }
      }
    };

    const baseScope = new Set<string>();
    for (const handler of chapter.handlers ?? []) {
      if (handler.when) checkExpr(handler.when, baseScope, handler.line);
      checkBlocks(handler.body, baseScope, false);
    }
    for (const scene of chapter.scenes) {
      const scope = new Set(baseScope);
      checkBlocks(scene.body, scope, false, scene.id);
      for (const choice of scene.choices) {
        if (choice.condition) checkExpr(choice.condition, scope, choice.line);
        checkBlocks(choice.body, scope, false, scene.id);
        if (choice.outcomes) {
          for (const branch of Object.values(choice.outcomes)) {
            if (branch) checkBlocks(branch.body, scope, false, scene.id);
          }
        }
      }
    }
  }
}

export function validateScriptModule(chapter: ChapterAst, lookup?: StoryWorldLookup): StoryDiagnostic[] {
  const diagnostics = [...chapter.diagnostics];
  validateScriptDsl([chapter], diag => diagnostics.push(diag), lookup);
  return diagnostics;
}

export function validateStoryBundle(bundle: StoryBundle, lookup?: StoryWorldLookup): ValidatedStory {
  const chapters: ChapterAst[] = bundle.chapters.map(ch =>
    ch.source !== undefined ? parseChapter(ch.id, ch.source) : ch.ast!
  );
  const diagnostics: StoryDiagnostic[] = chapters.flatMap(ch => ch.diagnostics);
  const index = buildStoryIndex(chapters);
  const incomingCount = new Map<string, number>();

  const pushDiag = (diag: StoryDiagnostic): void => {
    diagnostics.push(diag);
  };

  // Duplicate scene IDs within a single chapter
  for (const ch of chapters) {
    const seen = new Set<string>();
    for (const scene of ch.scenes) {
      if (seen.has(scene.id)) {
        pushDiag({
          severity: "error",
          code: "DUPLICATE_SCENE_ID",
          message: `Duplicate scene id '${scene.id}' in chapter '${ch.id}'`,
          chapterId: ch.id,
          sceneId: scene.id,
          line: scene.line
        });
      }
      seen.add(scene.id);
    }
  }

  // Entry scene validation
  const entryTarget = parseEntryRef(bundle.meta.entryScene);
  const entryRes = resolveSceneTarget(index, chapters[0]?.id ?? "", entryTarget);
  if (entryRes.status === "missing") {
    pushDiag({
      severity: "error",
      code: "MISSING_ENTRY_SCENE",
      message: `Entry scene '${bundle.meta.entryScene}' does not exist`,
      chapterId: chapters[0]?.id ?? "manifest",
      line: 1
    });
  } else if (entryRes.status === "ambiguous") {
    pushDiag({
      severity: "error",
      code: "AMBIGUOUS_TARGET",
      message: `Entry scene '${bundle.meta.entryScene}' matches multiple chapters: ${entryRes.candidates.join(", ")}`,
      chapterId: chapters[0]?.id ?? "manifest",
      line: 1
    });
  } else {
    incomingCount.set(entryRes.entry.qualifiedId, 1);
  }

  const checkEntity = (
    ref: StoryEntityRef,
    chapterId: string,
    sceneId: string | undefined,
    line: number,
    ctx?: { systemBurgId?: number; bodyId?: string }
  ): void => {
    if (lookup && !lookup.hasEntity(ref, ctx)) {
      pushDiag({
        severity: "error",
        code: "MISSING_ENTITY",
        message: `Referenced map entity '${formatEntityRef(ref)}' does not exist`,
        chapterId,
        ...(sceneId ? { sceneId } : {}),
        line
      });
    }
  };

  const checkExpr = (expr: ConditionExpr, chapterId: string, sceneId: string, line: number): void => {
    switch (expr.kind) {
      case "not":
        checkExpr(expr.operand, chapterId, sceneId, line);
        return;
      case "logic":
      case "compare":
      case "arith":
        checkExpr(expr.left, chapterId, sceneId, line);
        checkExpr(expr.right, chapterId, sceneId, line);
        return;
      case "call":
        if (expr.fn === "visited" || expr.fn === "visit_count") {
          const targetArg = expr.args[0];
          if (typeof targetArg === "string") {
            const res = resolveSceneTarget(index, chapterId, parseEntryRef(targetArg));
            if (res.status !== "resolved") {
              pushDiag({
                severity: "error",
                code: "MISSING_TARGET",
                message: `Unknown scene '${targetArg}' in ${expr.fn}()`,
                chapterId,
                sceneId,
                line
              });
            }
          }
        } else if (expr.fn === "pointmap") {
          const markerArg = expr.args[0];
          if (markerArg && typeof markerArg !== "string") checkEntity(markerArg, chapterId, sceneId, line);
        }
        return;
      case "path": {
        const [root, sub, third] = expr.segments;
        if (root === "var" && sub && !(sub in bundle.declarations.vars)) {
          pushDiag({
            severity: "error",
            code: "UNKNOWN_VAR",
            message: `Undeclared variable 'var.${sub}'`,
            chapterId,
            sceneId,
            line
          });
        } else if (
          root === "clock" &&
          sub &&
          sub !== "phase" &&
          sub !== "cycle" &&
          !(sub in bundle.declarations.clocks)
        ) {
          pushDiag({
            severity: "error",
            code: "UNKNOWN_CLOCK",
            message: `Undeclared clock 'clock.${sub}'`,
            chapterId,
            sceneId,
            line
          });
        } else if (root === "pov" && sub) {
          if (!POV_BUILTINS.has(sub)) {
            pushDiag({
              severity: "error",
              code: "UNKNOWN_POV_FIELD",
              message: `Unknown POV property 'pov.${sub}'`,
              chapterId,
              sceneId,
              line
            });
          } else if (sub === "actions" && third && !ACTION_SET.has(third)) {
            pushDiag({
              severity: "error",
              code: "UNKNOWN_ACTION",
              message: `Unknown HeroSheet action 'pov.actions.${third}'`,
              chapterId,
              sceneId,
              line
            });
          }
        }
        return;
      }
      case "literal":
      case "die":
        return;
    }
  };

  const checkTarget = (target: TargetRef, chapterId: string, sceneId: string, line: number): void => {
    if (target.kind !== "scene") return;
    const res = resolveSceneTarget(index, chapterId, target);
    if (res.status === "missing") {
      pushDiag({
        severity: "error",
        code: "MISSING_TARGET",
        message: `Target scene '${target.chapterId ? `${target.chapterId}.` : ""}${target.sceneId}' does not exist`,
        chapterId,
        sceneId,
        line
      });
    } else if (res.status === "ambiguous") {
      pushDiag({
        severity: "error",
        code: "AMBIGUOUS_TARGET",
        message: `Target scene '${target.sceneId}' is ambiguous (${res.candidates.join(", ")})`,
        chapterId,
        sceneId,
        line
      });
    } else {
      incomingCount.set(res.entry.qualifiedId, (incomingCount.get(res.entry.qualifiedId) ?? 0) + 1);
    }
  };

  const checkStage = (stage: StageSpec, chapterId: string, sceneId: string | undefined, line: number): void => {
    if (stage.scale !== "pointmap" && stage.layers && lookup?.hasLayer) {
      for (const layerId of stage.layers) {
        if (!lookup.hasLayer(layerId)) {
          pushDiag({
            severity: "warning",
            code: "UNKNOWN_LAYER",
            message: `Unknown map layer '${layerId}' in @stage`,
            chapterId,
            ...(sceneId ? { sceneId } : {}),
            line
          });
        }
      }
    }
    if (stage.scale !== "follow_pov" && stage.scale !== "sector" && stage.systemBurgId !== undefined) {
      checkEntity({ kind: "system", id: stage.systemBurgId }, chapterId, sceneId, line);
      if (lookup?.isWorldStable && !lookup.isWorldStable(stage.systemBurgId, stage.bodyId)) {
        pushDiag({
          severity: "warning",
          code: "UNPINNED_WORLD_DEPENDENCY",
          message: `World '${stage.bodyId ?? "default"}' in system:${stage.systemBurgId} has unpinned non-journaled edits`,
          chapterId,
          ...(sceneId ? { sceneId } : {}),
          line
        });
      }
    }
    if (
      (stage.scale === "sector" || stage.scale === "world2d" || stage.scale === "globe3d") &&
      stage.target &&
      "kind" in stage.target
    ) {
      checkEntity(stage.target, chapterId, sceneId, line, stageContext(stage));
    }
    if (stage.scale === "pointmap") {
      checkEntity({ kind: "marker", id: stage.markerId }, chapterId, sceneId, line, stageContext(stage));
    }
  };

  const checkEffect = (
    effect: EffectOp,
    chapterId: string,
    sceneId: string,
    line: number,
    sceneCtx?: { systemBurgId?: number; bodyId?: string }
  ): void => {
    switch (effect.kind) {
      case "setVar":
        if (!(effect.name in bundle.declarations.vars)) {
          pushDiag({
            severity: "error",
            code: "UNKNOWN_VAR",
            message: `Undeclared variable 'var.${effect.name}'`,
            chapterId,
            sceneId,
            line
          });
        }
        checkExpr(effect.value, chapterId, sceneId, line);
        return;
      case "clock":
        if (!(effect.id in bundle.declarations.clocks)) {
          pushDiag({
            severity: "error",
            code: "UNKNOWN_CLOCK",
            message: `Undeclared clock 'clock.${effect.id}'`,
            chapterId,
            sceneId,
            line
          });
        }
        return;
      case "codexUnlock":
        if (bundle.declarations.codex && !(effect.entryId in bundle.declarations.codex)) {
          pushDiag({
            severity: "warning",
            code: "UNKNOWN_CODEX",
            message: `Undeclared codex entry '${effect.entryId}'`,
            chapterId,
            sceneId,
            line
          });
        }
        return;
      case "povSet":
        checkEntity(effect.ref, chapterId, sceneId, line, sceneCtx);
        return;
      case "charMove":
        if (effect.target !== "pov") checkEntity(effect.target, chapterId, sceneId, line, sceneCtx);
        checkStage(effect.location, chapterId, sceneId, line);
        return;
      case "charRelation":
        if (effect.actor !== "pov") checkEntity(effect.actor, chapterId, sceneId, line, sceneCtx);
        checkEntity(effect.target, chapterId, sceneId, line, sceneCtx);
        return;
      case "stage":
        checkStage(effect.stage, chapterId, sceneId, line);
        return;
      case "layers":
        if (lookup?.hasLayer) {
          for (const layerId of effect.layers) {
            if (!lookup.hasLayer(layerId)) {
              pushDiag({
                severity: "warning",
                code: "UNKNOWN_LAYER",
                message: `Unknown map layer '${layerId}'`,
                chapterId,
                sceneId,
                line
              });
            }
          }
        }
        return;
      case "revealMarker":
      case "pointmapNode":
      case "pointmapRoute":
        checkEntity(effect.marker, chapterId, sceneId, line, sceneCtx);
        return;
      case "journey":
        checkEntity(effect.journey, chapterId, sceneId, line, sceneCtx);
        return;
      case "world":
        for (const arg of effect.args) {
          if (typeof arg === "object" && arg !== null) checkEntity(arg, chapterId, sceneId, line, sceneCtx);
        }
        return;
      default:
        return;
    }
  };

  const checkBlocks = (
    blocks: BlockNode[],
    chapterId: string,
    sceneId: string,
    sceneCtx?: { systemBurgId?: number; bodyId?: string }
  ): void => {
    for (const block of blocks) {
      if (block.kind === "prose") {
        for (const inline of block.inlines) {
          if (inline.kind === "entity") checkEntity(inline.ref, chapterId, sceneId, block.line, sceneCtx);
        }
      } else if (block.kind === "speaker") {
        if (block.target !== "pov" && block.target !== "narrator")
          checkEntity(block.target, chapterId, sceneId, block.line, sceneCtx);
      } else if (block.kind === "effect") {
        checkEffect(block.effect, chapterId, sceneId, block.line, sceneCtx);
      } else if (block.kind === "jump") {
        checkTarget(block.target, chapterId, sceneId, block.line);
      } else if (block.kind === "condition") {
        for (const br of block.branches) {
          if (br.condition) checkExpr(br.condition, chapterId, sceneId, br.line);
          checkBlocks(br.body, chapterId, sceneId, sceneCtx);
          for (const ch of br.choices) checkChoice(ch, chapterId, sceneId, sceneCtx);
        }
      }
    }
  };

  const checkChoice = (
    choice: ChoiceAst,
    chapterId: string,
    sceneId: string,
    sceneCtx?: { systemBurgId?: number; bodyId?: string }
  ): void => {
    for (const inline of choice.label) {
      if (inline.kind === "entity") checkEntity(inline.ref, chapterId, sceneId, choice.line, sceneCtx);
    }
    if (choice.condition) checkExpr(choice.condition, chapterId, sceneId, choice.line);
    if (choice.check?.actor) checkEntity(choice.check.actor, chapterId, sceneId, choice.line, sceneCtx);
    checkBlocks(choice.body, chapterId, sceneId, sceneCtx);
    if (choice.target) checkTarget(choice.target, chapterId, sceneId, choice.line);
    if (choice.outcomes) {
      for (const outcome of Object.values(choice.outcomes)) {
        if (!outcome) continue;
        checkTarget(outcome.target, chapterId, sceneId, choice.line);
        checkBlocks(outcome.body, chapterId, sceneId, sceneCtx);
      }
    }
  };

  const checkTrigger = (
    trig: TriggerAst,
    chapterId: string,
    sceneId: string,
    sceneCtx?: { systemBurgId?: number; bodyId?: string }
  ): void => {
    if (trig.when) checkExpr(trig.when, chapterId, sceneId, trig.line);
    if (trig.kind === "tick") checkExpr(trig.expr, chapterId, sceneId, trig.line);
    else if (trig.kind === "clock") {
      if (!(trig.clockId in bundle.declarations.clocks)) {
        pushDiag({
          severity: "error",
          code: "UNKNOWN_CLOCK",
          message: `Undeclared clock '${trig.clockId}' in @trigger`,
          chapterId,
          sceneId,
          line: trig.line
        });
      }
    } else if (trig.kind === "enter") {
      if (typeof trig.target !== "string") checkEntity(trig.target, chapterId, sceneId, trig.line, sceneCtx);
    } else {
      checkEntity(trig.target, chapterId, sceneId, trig.line, sceneCtx);
    }
  };

  // Validate cast declarations
  for (const povId of bundle.declarations.cast.playablePovIds) {
    checkEntity({ kind: "character", id: povId }, chapters[0]?.id ?? "manifest", undefined, 1);
  }
  if (bundle.meta.coverStage) checkStage(bundle.meta.coverStage, chapters[0]?.id ?? "manifest", undefined, 1);

  // Walk every scene
  for (const ch of chapters) {
    for (const scene of ch.scenes) {
      const ctx = stageContext(scene.stage);
      if (scene.pov) checkEntity(scene.pov, ch.id, scene.id, scene.line, ctx);
      if (scene.stage) checkStage(scene.stage, ch.id, scene.id, scene.line);
      for (const trig of scene.triggers) checkTrigger(trig, ch.id, scene.id, ctx);
      checkBlocks(scene.body, ch.id, scene.id, ctx);
      for (const choice of scene.choices) checkChoice(choice, ch.id, scene.id, ctx);
    }
  }

  // Script DSL checks: locals, capabilities, portability and loop control
  validateScriptDsl(chapters, pushDiag, lookup);

  // Warn on unreachable scenes
  for (const ch of chapters) {
    for (const scene of ch.scenes) {
      const qid = `${ch.id}.${scene.id}`;
      if (!scene.triggers.length && !incomingCount.has(qid)) {
        pushDiag({
          severity: "warning",
          code: "UNREACHABLE_SCENE",
          message: `Scene '${qid}' has no incoming jumps or @trigger rules`,
          chapterId: ch.id,
          sceneId: scene.id,
          line: scene.line
        });
      }
    }
  }

  return { chapters, index, diagnostics };
}
