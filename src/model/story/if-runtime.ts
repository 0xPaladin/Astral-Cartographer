import { type ActionCheckResult, actionCheck } from "@/data/character-actions";
import type { CharacterRelations, HeroCondition, HeroSheet } from "@/types/character";
import type { ActionId, Die } from "@/types/character-actions";
import type { FactionRelation } from "@/types/factions";
import type {
  BlockNode,
  ChoiceAst,
  EffectOp,
  LocationRef,
  PlaySave,
  PovRuntimeState,
  SceneAst,
  ScriptHandlerAst,
  ScriptProposalAst,
  StageSpec,
  StoryBundle,
  StoryEntityRef,
  StoryScalar,
  StoryScale,
  TargetRef,
  TranscriptEntry,
  TriggerAst,
  WorldDeltaOp
} from "@/types/story";
import { createRng, type Rng } from "@/utils/rng";
import {
  entityArg,
  evaluateConditionExpr,
  type FormattedClock,
  formatStoryClock,
  isTruthy,
  type RenderedInline,
  renderInlineNodes,
  renderInlineText,
  type StoryEvalContext
} from "./if-eval";
import { parseChapter } from "./if-parser";
import { buildStoryIndex, type IndexedScene, resolveSceneTarget, type StorySceneIndex } from "./if-validator";

const MAX_TRANSCRIPT = 200;
const MAX_AUTO_JUMPS = 32;
const MAX_EVENT_CHAIN = 32;

export interface StoryProposal {
  id: string;
  chapterId: string;
  line: number;
  actor?: StoryEntityRef;
  kind?: string;
  action: string;
  target?: unknown;
  score?: number;
  reason?: string;
  budget?: string;
  editable?: boolean;
}

export interface HandlerRunOptions {
  event?: string;
  inputs?: Record<string, StoryScalar>;
  payload?: Record<string, unknown>;
}

export interface HandlerRunResult {
  ok: boolean;
  outputs: Record<string, StoryScalar>;
  proposals: StoryProposal[];
  emitted: Array<{ event: string; payload: Record<string, unknown> }>;
  error?: string;
}

export interface StoryRuntimeHost {
  mapId: string;
  worldScopeKey: () => string;
  readEntityField: (ref: StoryEntityRef, segments: readonly string[]) => unknown;
  readEntityName: (ref: StoryEntityRef) => string | undefined;
  readPointmap?: (markerRef: StoryEntityRef, targetRef: StoryEntityRef, prop: string) => unknown;
  readCharacterHero?: (charId: number) => HeroSheet | undefined;
  readCharacterRelations?: (charId: number) => CharacterRelations | undefined;
  applyWorldMutation?: (op: WorldDeltaOp) => void;
  onStageChange?: (stage: LocationRef) => void;
  onLayersChange?: (action: "show" | "hide", layers: string[]) => void;
  onToast?: (message: string) => void;
  createRng?: (seed: string) => Rng;
  query?: (collection: string) => readonly unknown[];
  runCapability?: (verb: string, args: unknown[]) => unknown;
  runScript?: (
    scriptId: string,
    inputs: Record<string, StoryScalar>
  ) => { ok: boolean; outputs?: Record<string, StoryScalar>; error?: string } | undefined;
  emit?: (event: string, payload: Record<string, unknown>) => void;
  onPropose?: (proposal: StoryProposal) => boolean | undefined;
}

export type PresentedBlock =
  | { kind: "prose"; inlines: RenderedInline[]; quote?: boolean; divider?: boolean }
  | { kind: "speaker"; target: "pov" | StoryEntityRef | "narrator"; name?: string; mood?: string; alias?: string };

export interface PresentedChoice {
  id: string;
  sticky: boolean;
  label: RenderedInline[];
  locked: boolean;
  lockedReason?: string;
  check?: ChoiceAst["check"];
}

export interface PresentedScene {
  mode: "scene" | "roam" | "ended";
  qualifiedId: string;
  title?: string;
  activePov: number;
  stage: LocationRef;
  clock: FormattedClock;
  blocks: PresentedBlock[];
  choices: PresentedChoice[];
  endingTitle?: string;
}

export interface ChoiceResolution {
  checkResult?: ActionCheckResult & { outcome: "crit" | "success" | "complication" | "fail" };
  scene: PresentedScene;
}

export interface EligibleMapTrigger {
  qualifiedId: string;
  title?: string;
  priority: number;
  target: StoryEntityRef;
  scale?: StoryScale;
  systemBurgId?: number;
  bodyId?: string;
}

function defaultStage(bundle: StoryBundle): LocationRef {
  return bundle.meta.coverStage ?? { scale: "world2d" };
}

function resolveInitialVars(bundle: StoryBundle): Record<string, StoryScalar> {
  const vars: Record<string, StoryScalar> = {};
  for (const [k, decl] of Object.entries(bundle.declarations.vars)) vars[k] = decl.initial;
  return vars;
}

function resolveInitialClocks(bundle: StoryBundle): Record<string, number> {
  const clocks: Record<string, number> = {};
  for (const [k, decl] of Object.entries(bundle.declarations.clocks)) clocks[k] = decl.initial;
  return clocks;
}

function resolveInitialPovs(bundle: StoryBundle, fallbackStage: LocationRef): Record<number, PovRuntimeState> {
  const map: Record<number, PovRuntimeState> = {};
  const initLocs = bundle.declarations.cast.initialLocations ?? {};
  for (const id of bundle.declarations.cast.playablePovIds) {
    map[id] = { location: initLocs[id] ?? fallbackStage };
  }
  return map;
}

function toDeltaArgs(args: (StoryEntityRef | StoryScalar)[]): (string | number | boolean | null)[] {
  return args.map(arg => {
    if (typeof arg === "object" && arg !== null) return typeof arg.id === "number" ? arg.id : String(arg.id);
    return arg;
  });
}

function toWorldDeltaOp(effect: EffectOp): WorldDeltaOp | null {
  switch (effect.kind) {
    case "revealMarker":
      return {
        kind: "journal",
        entry: { model: "Markers", method: "setHidden", args: [Number(effect.marker.id), effect.action === "hide"] }
      };
    case "pointmapNode":
      return {
        kind: "storyOp",
        domain: "Pointmap",
        method: effect.action === "reveal" ? "revealNode" : "visitNode",
        args: [Number(effect.marker.id), effect.nodeId]
      };
    case "pointmapRoute":
      return {
        kind: "storyOp",
        domain: "Pointmap",
        method: "setRouteStatus",
        args: [Number(effect.marker.id), effect.routeId, effect.status]
      };
    case "journey":
      return {
        kind: "storyOp",
        domain: "Journeys",
        method: effect.action === "reveal" ? "reveal" : "advance",
        args: [Number(effect.journey.id), effect.segment ?? null]
      };
    case "world": {
      const { domain, method, args } = effect;
      if (domain === "burg" && method === "owner") {
        return { kind: "journal", entry: { model: "Burgs", method: "setOwner", args: toDeltaArgs(args) } };
      }
      if (domain === "burg" && method === "rename") {
        return { kind: "journal", entry: { model: "Burgs", method: "rename", args: toDeltaArgs(args) } };
      }
      if (domain === "burg" && method === "pop") {
        return { kind: "journal", entry: { model: "Burgs", method: "setPopulation", args: toDeltaArgs(args) } };
      }
      if (domain === "burg" && method === "building") {
        return { kind: "journal", entry: { model: "Burgs", method: "setBuilding", args: toDeltaArgs(args) } };
      }
      if (domain === "state" && method === "diplomacy") {
        return { kind: "journal", entry: { model: "States", method: "setRelation", args: toDeltaArgs(args) } };
      }
      if (domain === "faction" && method === "influence") {
        return { kind: "storyOp", domain: "Factions", method: "setInfluence", args: toDeltaArgs(args) };
      }
      if (domain === "regiment" && method === "move") {
        return { kind: "storyOp", domain: "Military", method: "moveRegiment", args: toDeltaArgs(args) };
      }
      return null;
    }
    default:
      return null;
  }
}

export class StoryRuntime {
  private readonly index: StorySceneIndex;
  private cursor: PlaySave["cursor"];
  private state: PlaySave["state"];
  private povStates: Record<number, PovRuntimeState>;
  private worldDeltas: Record<string, WorldDeltaOp[]>;
  private transcript: TranscriptEntry[];
  private activeChoiceMap = new Map<string, ChoiceAst>();
  private lastScene: PresentedScene | null = null;
  private readonly handlers: Array<{ chapterId: string; handler: ScriptHandlerAst }>;
  private sceneLocals: Record<string, unknown> = {};
  private scriptOutputs: Record<string, StoryScalar> = {};
  private scriptStores: Record<string, StoryScalar> = {};
  private proposals: StoryProposal[] = [];
  private emitted: Array<{ event: string; payload: Record<string, unknown> }> = [];
  private eventDepth = 0;
  private rngCounter = 0;

  constructor(
    private readonly bundle: StoryBundle,
    private readonly host: StoryRuntimeHost,
    save?: PlaySave
  ) {
    const chapters = bundle.chapters.map(ch => ch.ast ?? parseChapter(ch.id, ch.source ?? ""));
    this.index = buildStoryIndex(chapters);
    this.handlers = chapters.flatMap(chapter =>
      (chapter.handlers ?? []).map(handler => ({ chapterId: chapter.id, handler }))
    );
    for (const chapter of chapters) {
      for (const [name, decl] of Object.entries(chapter.stores ?? {})) {
        if (decl.initial !== undefined) this.scriptStores[name] = decl.initial;
      }
    }
    const fallbackStage = defaultStage(bundle);

    if (save) {
      this.cursor = structuredClone(save.cursor);
      this.state = structuredClone(save.state);
      this.povStates = structuredClone(save.povStates);
      this.worldDeltas = structuredClone(save.worldDeltas);
      this.transcript = structuredClone(save.transcript);
    } else {
      const initialPov = bundle.declarations.cast.playablePovIds[0] ?? 1;
      this.cursor = {
        mode: "scene",
        currentScene: bundle.meta.entryScene,
        activePov: initialPov,
        activeStage: fallbackStage,
        endingTitle: null
      };
      this.state = {
        tick: bundle.clock.startTick,
        clocks: resolveInitialClocks(bundle),
        vars: resolveInitialVars(bundle),
        visitedScenes: {},
        visitedChoices: [],
        unlockedCodex: [],
        revealedGlobal: {
          markers: [],
          pointmapNodes: {},
          pointmapRoutes: {},
          journeys: []
        }
      };
      this.povStates = resolveInitialPovs(bundle, fallbackStage);
      this.worldDeltas = {};
      this.transcript = [];
    }
  }

  getBundle(): StoryBundle {
    return this.bundle;
  }

  getState(): Readonly<PlaySave["state"]> {
    return this.state;
  }

  getCursor(): Readonly<PlaySave["cursor"]> {
    return this.cursor;
  }

  getClock(): FormattedClock {
    return formatStoryClock(this.bundle.clock, this.state.tick);
  }

  getWorldDeltas(scopeKey = this.host.worldScopeKey()): readonly WorldDeltaOp[] {
    return this.worldDeltas[scopeKey] ?? [];
  }

  getTranscript(): readonly TranscriptEntry[] {
    return this.transcript;
  }

  getUnlockedCodex(charId = this.cursor.activePov): readonly string[] {
    if (!this.bundle.declarations.cast.perPovKnowledge) return this.state.unlockedCodex;
    return this.povStates[charId]?.revealedForPov?.codex ?? [];
  }

  exportSave(slotName?: string): PlaySave {
    return {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      ...(slotName ? { slotName } : {}),
      storyMeta: {
        storyId: this.bundle.meta.id,
        storyVersion: this.bundle.meta.version,
        contentHash: this.bundle.meta.contentHash,
        mapId: this.host.mapId
      },
      cursor: structuredClone(this.cursor),
      state: structuredClone(this.state),
      povStates: structuredClone(this.povStates),
      worldDeltas: structuredClone(this.worldDeltas),
      transcript: structuredClone(this.transcript.slice(-MAX_TRANSCRIPT))
    };
  }

  start(): PresentedScene {
    return this.enterTarget({ kind: "scene", ...this.splitSceneRef(this.bundle.meta.entryScene) });
  }

  resume(): PresentedScene {
    if (this.cursor.mode === "roam" || this.cursor.mode === "ended") {
      return this.buildNonSceneView();
    }
    return this.enterTarget({ kind: "scene", ...this.splitSceneRef(this.cursor.currentScene) });
  }

  getProposals(): readonly StoryProposal[] {
    return this.proposals;
  }

  getScriptOutputs(): Readonly<Record<string, StoryScalar>> {
    return this.scriptOutputs;
  }

  getScriptStores(): Readonly<Record<string, StoryScalar>> {
    return this.scriptStores;
  }

  /** Run a headless module handler (`@run`, `@on`, `@plan`) without presenting a scene. */
  runHandler(kind: ScriptHandlerAst["kind"], opts: HandlerRunOptions = {}): HandlerRunResult {
    const inputs = opts.inputs ?? {};
    const payload = opts.payload ?? {};
    const locals: Record<string, unknown> = {
      ...inputs,
      ...payload,
      input: { ...inputs },
      payload: { ...payload }
    };
    const previous = this.sceneLocals;
    this.sceneLocals = locals;
    this.scriptOutputs = {};
    this.proposals = [];
    this.emitted = [];

    try {
      for (const { handler } of this.handlers) {
        if (handler.kind !== kind) continue;
        if (kind === "on" && handler.event !== opts.event) continue;
        if (handler.when && !isTruthy(evaluateConditionExpr(handler.when, this.evalContext(locals)))) continue;
        this.executeBlocks(handler.body, [], [], locals);
      }
      return {
        ok: true,
        outputs: this.scriptOutputs,
        proposals: this.proposals,
        emitted: this.emitted
      };
    } catch (error) {
      return {
        ok: false,
        outputs: this.scriptOutputs,
        proposals: this.proposals,
        emitted: this.emitted,
        error: error instanceof Error ? error.message : String(error)
      };
    } finally {
      this.sceneLocals = previous;
    }
  }

  private dispatchEvent(event: string, payload: Record<string, unknown>, locals: Record<string, unknown>): void {
    this.emitted.push({ event, payload });
    if (this.eventDepth >= MAX_EVENT_CHAIN) return;
    this.eventDepth += 1;
    try {
      for (const { handler } of this.handlers) {
        if (handler.kind !== "on" || handler.event !== event) continue;
        const eventLocals = { ...locals, ...payload, payload };
        if (handler.when && !isTruthy(evaluateConditionExpr(handler.when, this.evalContext(eventLocals)))) continue;
        this.executeBlocks(handler.body, [], [], eventLocals);
      }
    } finally {
      this.eventDepth -= 1;
    }
    this.host.emit?.(event, payload);
  }

  private evalRng(fn: string, args: unknown[]): unknown {
    const rng = (this.host.createRng ?? createRng)(`${this.bundle.meta.id}:${this.state.tick}:${this.rngCounter++}`);
    switch (fn) {
      case "float":
        return rng.next();
      case "chance":
        return rng.chance(Number(args[0] ?? 0));
      case "int":
        return rng.int(Number(args[0] ?? 0), Number(args[1] ?? 0));
      case "pick": {
        const list = Array.isArray(args[0]) ? args[0] : [];
        return list.length ? rng.choice(list) : undefined;
      }
      case "weighted": {
        const list = Array.isArray(args[0]) ? args[0] : [];
        const weighted = list
          .map(entry => (Array.isArray(entry) ? { value: entry[0], weight: Number(entry[1] ?? 1) } : null))
          .filter((entry): entry is { value: unknown; weight: number } => Boolean(entry) && entry!.weight > 0);
        if (!weighted.length) return list.length ? rng.choice(list) : undefined;
        const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
        let roll = rng.next() * total;
        for (const entry of weighted) {
          roll -= entry.weight;
          if (roll <= 0) return entry.value;
        }
        return weighted[weighted.length - 1]!.value;
      }
      default:
        return undefined;
    }
  }

  debugNudgeTick(delta: number): PresentedScene {
    this.state.tick += delta;
    const trig = this.findTimeTrigger("tick");
    return trig ? this.enterResolvedScene(trig) : this.resume();
  }

  debugNudgeClock(clockId: string, delta: number): PresentedScene {
    const max = this.bundle.declarations.clocks[clockId]?.max ?? Number.MAX_SAFE_INTEGER;
    const next = Math.max(0, Math.min(max, (this.state.clocks[clockId] ?? 0) + delta));
    this.state.clocks[clockId] = next;
    const trig = this.findTimeTrigger("clock");
    return trig ? this.enterResolvedScene(trig) : this.resume();
  }

  debugSetVar(name: string, value: StoryScalar): PresentedScene {
    this.state.vars[name] = value;
    return this.resume();
  }

  getEffectiveHero(charId = this.cursor.activePov): HeroSheet {
    const base = this.host.readCharacterHero?.(charId);
    const overlay = this.povStates[charId]?.heroOverlay;
    const baseActions = base?.actions ?? ({} as Record<ActionId, Die>);
    const defaultCondition: HeroCondition = base?.condition ?? {
      resolve: 4,
      stamina: 4,
      maxResolve: 4,
      maxStamina: 4,
      injuries: []
    };
    return {
      ...(base?.archetype ? { archetype: base.archetype } : {}),
      attributes: {
        might: base?.attributes?.might ?? 0,
        agility: base?.attributes?.agility ?? 0,
        wits: base?.attributes?.wits ?? 0,
        presence: base?.attributes?.presence ?? 0,
        ...(overlay?.attributes ?? {})
      },
      actions: { ...baseActions, ...(overlay?.actions ?? {}) },
      abilities: overlay?.abilities ?? [...(base?.abilities ?? [])],
      inventory: overlay?.inventory ?? [...(base?.inventory ?? [])],
      xp: overlay?.xp ?? base?.xp ?? 0,
      condition: {
        ...defaultCondition,
        ...(overlay?.condition ?? {})
      }
    };
  }

  isMarkerRevealed(markerId: number): boolean {
    const hiddenByPolicy = this.bundle.declarations.spoilerPolicy.hiddenMarkers.includes(markerId);
    if (!hiddenByPolicy) return true;
    if (this.state.revealedGlobal.markers.includes(markerId)) return true;
    if (this.bundle.declarations.cast.perPovKnowledge) {
      return Boolean(this.povStates[this.cursor.activePov]?.revealedForPov?.markers.includes(markerId));
    }
    return false;
  }

  isPointmapNodeRevealed(markerId: number, nodeId: number): boolean {
    const hidden = this.bundle.declarations.spoilerPolicy.hiddenPointmapNodes?.[markerId]?.includes(nodeId) ?? false;
    if (!hidden) return true;
    if (this.state.revealedGlobal.pointmapNodes[markerId]?.includes(nodeId)) return true;
    if (this.bundle.declarations.cast.perPovKnowledge) {
      return Boolean(this.povStates[this.cursor.activePov]?.revealedForPov?.pointmapNodes[markerId]?.includes(nodeId));
    }
    return false;
  }

  switchPov(charId: number, fireTrigger = true): PresentedScene | null {
    this.ensurePovState(charId);
    this.cursor.activePov = charId;
    const loc = this.povStates[charId]!.location;
    this.cursor.activeStage = loc;
    this.host.onStageChange?.(loc);

    if (fireTrigger) {
      const trigScene = this.findMatchingTrigger(trig => trig.kind === "pov" && Number(trig.target.id) === charId);
      if (trigScene) return this.enterResolvedScene(trigScene);
    }
    if (this.cursor.mode === "roam" || this.cursor.mode === "ended") return this.buildNonSceneView();
    return this.lastScene;
  }

  advanceTravelTicks(kind: "sectorJump" | "systemBodyHop" | "journeyHours", units = 1): PresentedScene | null {
    const costs = this.bundle.clock.travelCosts;
    if (!costs) return null;
    const rate =
      kind === "sectorJump"
        ? (costs.sectorJump ?? 0)
        : kind === "systemBodyHop"
          ? (costs.systemBodyHop ?? 0)
          : (costs.journeyPerHour ?? 0);
    const delta = Math.round(rate * units);
    if (delta <= 0) return null;
    this.state.tick += delta;
    const trig = this.findTimeTrigger("tick");
    return trig ? this.enterResolvedScene(trig) : null;
  }

  triggerMapClick(ref: StoryEntityRef): PresentedScene | null {
    const match = this.findMatchingTrigger(
      trig => trig.kind === "click" && trig.target.kind === ref.kind && String(trig.target.id) === String(ref.id)
    );
    return match ? this.enterResolvedScene(match) : null;
  }

  triggerArrival(target: StoryEntityRef | string): PresentedScene | null {
    const match = this.findMatchingTrigger(trig => {
      if (trig.kind !== "enter") return false;
      if (typeof trig.target === "string" || typeof target === "string") return trig.target === target;
      return trig.target.kind === target.kind && String(trig.target.id) === String(target.id);
    });
    return match ? this.enterResolvedScene(match) : null;
  }

  triggerJourney(journeyRef: StoryEntityRef, segment?: number): PresentedScene | null {
    const match = this.findMatchingTrigger(
      trig =>
        trig.kind === "journey" &&
        trig.target.kind === journeyRef.kind &&
        String(trig.target.id) === String(journeyRef.id) &&
        (trig.segment === undefined || trig.segment === segment)
    );
    return match ? this.enterResolvedScene(match) : null;
  }

  getEligibleMapTriggers(scaleFilter?: StoryScale): EligibleMapTrigger[] {
    const ctx = this.evalContext();
    const out: EligibleMapTrigger[] = [];

    for (const entry of this.index.byQualifiedId.values()) {
      if (entry.scene.once && (this.state.visitedScenes[entry.qualifiedId] ?? 0) > 0) continue;
      for (const trig of entry.scene.triggers) {
        if (trig.kind !== "click") continue;
        if (trig.when && !isTruthy(evaluateConditionExpr(trig.when, ctx))) continue;
        const stage = entry.scene.stage;
        const scale = stage && stage.scale !== "follow_pov" ? stage.scale : undefined;
        if (scaleFilter && scale && scale !== scaleFilter) continue;
        out.push({
          qualifiedId: entry.qualifiedId,
          ...(entry.scene.title ? { title: entry.scene.title } : {}),
          priority: entry.scene.priority,
          target: trig.target,
          ...(scale ? { scale } : {}),
          ...(stage && stage.scale !== "follow_pov" && stage.scale !== "sector" && stage.systemBurgId !== undefined
            ? { systemBurgId: stage.systemBurgId }
            : {}),
          ...(stage && stage.scale !== "follow_pov" && stage.scale !== "sector" && stage.bodyId
            ? { bodyId: stage.bodyId }
            : {})
        });
      }
    }

    return out.sort((a, b) => b.priority - a.priority);
  }

  choose(choiceId: string): ChoiceResolution {
    const choice = this.activeChoiceMap.get(choiceId);
    if (!choice) throw new Error(`Choice '${choiceId}' is not active`);
    if (!choice.sticky && !this.state.visitedChoices.includes(choice.id)) {
      this.state.visitedChoices.push(choice.id);
    }

    const labelText = renderInlineText(choice.label, this.evalContext());
    this.recordTranscript(this.cursor.currentScene, labelText);

    if (choice.check && choice.outcomes) {
      const actorId = choice.check.actor ? Number(choice.check.actor.id) : this.cursor.activePov;
      const hero = this.getEffectiveHero(actorId);
      const visits = this.state.visitedScenes[this.cursor.currentScene] ?? 1;
      const seed = `${this.bundle.meta.id}:${this.state.tick}:${choice.id}:${visits}`;
      const rng = this.host.createRng?.(seed) ?? createRng(seed);
      const raw = actionCheck(rng, hero, {
        action: choice.check.action,
        dc: choice.check.dc,
        advantage: choice.check.advantage,
        disadvantage: choice.check.disadvantage,
        modifiers: choice.check.modifier
      });

      const outcome: "crit" | "success" | "complication" | "fail" =
        raw.critical && raw.success && choice.outcomes.crit
          ? "crit"
          : raw.complication && !raw.success && choice.outcomes.complication
            ? "complication"
            : raw.success
              ? "success"
              : "fail";

      const branch = choice.outcomes[outcome]!;
      const res = this.runBlocksAndTransition(branch.body, branch.target, this.sceneLocals);
      return { checkResult: { ...raw, outcome }, scene: res };
    }

    return { scene: this.runBlocksAndTransition(choice.body, choice.target, this.sceneLocals) };
  }

  private runBlocksAndTransition(
    blocks: readonly BlockNode[],
    explicitTarget?: TargetRef,
    locals: Record<string, unknown> = this.sceneLocals
  ): PresentedScene {
    const preBlocks: PresentedBlock[] = [];
    const { jump, tickChanged, clockChanged } = this.executeBlocks(blocks, preBlocks, [], locals);

    const interrupt =
      (tickChanged ? this.findTimeTrigger("tick") : null) ?? (clockChanged ? this.findTimeTrigger("clock") : null);
    if (interrupt) {
      return this.enterResolvedScene(interrupt, preBlocks);
    }

    const nextTarget = jump ?? explicitTarget;
    if (!nextTarget) throw new Error("Choice completed without a target");
    return this.enterTarget(nextTarget, preBlocks);
  }

  private enterTarget(target: TargetRef, preamble: PresentedBlock[] = [], depth = 0): PresentedScene {
    if (depth > MAX_AUTO_JUMPS) throw new Error("Exceeded maximum automatic scene jump limit");
    if (target.kind === "roam") {
      this.cursor.mode = "roam";
      this.cursor.endingTitle = null;
      this.activeChoiceMap.clear();
      return this.buildNonSceneView(preamble);
    }
    if (target.kind === "end") {
      this.cursor.mode = "ended";
      this.cursor.endingTitle = target.title ?? null;
      this.activeChoiceMap.clear();
      return this.buildNonSceneView(preamble);
    }

    const currentChapter = this.splitSceneRef(this.cursor.currentScene).chapterId ?? this.bundle.chapters[0]?.id ?? "";
    const resolved = resolveSceneTarget(this.index, currentChapter, target);
    if (resolved.status !== "resolved") {
      throw new Error(
        `Unable to resolve scene target '${target.chapterId ? `${target.chapterId}.` : ""}${target.sceneId}'`
      );
    }
    return this.enterResolvedScene(resolved.entry, preamble, depth);
  }

  private enterResolvedScene(entry: IndexedScene, preamble: PresentedBlock[] = [], depth = 0): PresentedScene {
    const { scene, qualifiedId } = entry;
    this.cursor.mode = "scene";
    this.cursor.currentScene = qualifiedId;
    this.cursor.endingTitle = null;
    this.state.visitedScenes[qualifiedId] = (this.state.visitedScenes[qualifiedId] ?? 0) + 1;
    this.recordTranscript(qualifiedId);

    if (scene.pov) {
      this.cursor.activePov = Number(scene.pov.id);
      this.ensurePovState(this.cursor.activePov);
    }

    if (scene.stage) {
      const resolvedStage = this.resolveStage(scene.stage);
      this.cursor.activeStage = resolvedStage;
      this.host.onStageChange?.(resolvedStage);
    }

    const blocks: PresentedBlock[] = [...preamble];
    const choices: ChoiceAst[] = [];
    this.sceneLocals = {};
    const locals = this.sceneLocals;
    const { jump, tickChanged, clockChanged } = this.executeBlocks(scene.body, blocks, choices, locals);

    const interrupt =
      (tickChanged ? this.findTimeTrigger("tick") : null) ?? (clockChanged ? this.findTimeTrigger("clock") : null);
    if (interrupt && interrupt.qualifiedId !== qualifiedId) {
      return this.enterResolvedScene(interrupt, blocks, depth + 1);
    }

    if (jump) {
      return this.enterTarget(jump, blocks, depth + 1);
    }

    choices.push(...scene.choices);
    const presentedChoices = this.presentChoices(choices, locals);

    this.lastScene = {
      mode: "scene",
      qualifiedId,
      ...(scene.title ? { title: scene.title } : {}),
      activePov: this.cursor.activePov,
      stage: this.cursor.activeStage,
      clock: this.getClock(),
      blocks,
      choices: presentedChoices
    };
    return this.lastScene;
  }

  private executeBlocks(
    blocks: readonly BlockNode[],
    outBlocks: PresentedBlock[],
    outChoices: ChoiceAst[],
    locals: Record<string, unknown>,
    it?: unknown
  ): { jump?: TargetRef; tickChanged: boolean; clockChanged: boolean; loop?: "break" | "continue" } {
    let tickChanged = false;
    let clockChanged = false;

    for (const block of blocks) {
      const ctx = this.evalContext(locals, it);
      if (block.kind === "prose") {
        outBlocks.push({
          kind: "prose",
          inlines: block.divider ? [] : renderInlineNodes(block.inlines, ctx),
          ...(block.quote ? { quote: true } : {}),
          ...(block.divider ? { divider: true } : {})
        });
      } else if (block.kind === "speaker") {
        if (block.target === "narrator") {
          outBlocks.push({ kind: "speaker", target: "narrator" });
        } else {
          const ref: StoryEntityRef =
            block.target === "pov" ? { kind: "character", id: this.cursor.activePov } : block.target;
          const name = block.alias ?? this.host.readEntityName(ref);
          outBlocks.push({
            kind: "speaker",
            target: block.target,
            ...(name ? { name } : {}),
            ...(block.mood ? { mood: block.mood } : {}),
            ...(block.alias ? { alias: block.alias } : {})
          });
        }
      } else if (block.kind === "let") {
        locals[block.name] = evaluateConditionExpr(block.value, ctx);
      } else if (block.kind === "for") {
        const iterable = evaluateConditionExpr(block.iterable, ctx);
        for (const item of Array.isArray(iterable) ? iterable : []) {
          const loopLocals = { ...locals, [block.item]: item };
          const sub = this.executeBlocks(block.body, outBlocks, outChoices, loopLocals, item);
          if (sub.tickChanged) tickChanged = true;
          if (sub.clockChanged) clockChanged = true;
          if (sub.jump) return { jump: sub.jump, tickChanged, clockChanged };
          if (sub.loop === "break") break;
        }
      } else if (block.kind === "propose") {
        const proposal = this.toStoryProposal(block.proposal, block.line, ctx);
        this.proposals.push(proposal);
        if (!this.host.onPropose?.(proposal)) {
          const sub = this.executeBlocks(block.body, outBlocks, outChoices, locals, it);
          if (sub.tickChanged) tickChanged = true;
          if (sub.clockChanged) clockChanged = true;
          if (sub.jump) return { jump: sub.jump, tickChanged, clockChanged };
        }
      } else if (block.kind === "effect") {
        const res = this.applyEffect(block.effect, locals, it);
        if (res.tickChanged) tickChanged = true;
        if (res.clockChanged) clockChanged = true;
        if (res.loop) return { tickChanged, clockChanged, loop: res.loop };
      } else if (block.kind === "jump") {
        return { jump: block.target, tickChanged, clockChanged };
      } else if (block.kind === "condition") {
        for (const br of block.branches) {
          if (!br.condition || isTruthy(evaluateConditionExpr(br.condition, ctx))) {
            const sub = this.executeBlocks(br.body, outBlocks, outChoices, locals, it);
            if (sub.tickChanged) tickChanged = true;
            if (sub.clockChanged) clockChanged = true;
            outChoices.push(...br.choices);
            if (sub.jump) return { jump: sub.jump, tickChanged, clockChanged };
            if (sub.loop) return { tickChanged, clockChanged, loop: sub.loop };
            break;
          }
        }
      }
    }

    return { tickChanged, clockChanged };
  }

  private toStoryProposal(proposal: ScriptProposalAst, line: number, ctx: StoryEvalContext): StoryProposal {
    const actor = proposal.actor ? evaluateConditionExpr(proposal.actor, ctx) : undefined;
    return {
      id: proposal.id,
      chapterId: this.splitSceneRef(this.cursor.currentScene).chapterId ?? this.bundle.chapters[0]?.id ?? "",
      line,
      ...(actor && typeof actor === "object" && "kind" in actor && "id" in actor
        ? { actor: actor as StoryEntityRef }
        : {}),
      ...(proposal.kind ? { kind: proposal.kind } : {}),
      action: proposal.action,
      ...(proposal.target ? { target: evaluateConditionExpr(proposal.target, ctx) } : {}),
      ...(proposal.score ? { score: Number(evaluateConditionExpr(proposal.score, ctx)) } : {}),
      ...(proposal.reason ? { reason: proposal.reason } : {}),
      ...(proposal.budget ? { budget: proposal.budget } : {}),
      ...(proposal.editable ? { editable: true } : {})
    };
  }

  private presentChoices(
    choices: readonly ChoiceAst[],
    locals: Record<string, unknown> = this.sceneLocals
  ): PresentedChoice[] {
    const ctx = this.evalContext(locals);
    this.activeChoiceMap.clear();
    const out: PresentedChoice[] = [];

    for (const ch of choices) {
      if (!ch.sticky && this.state.visitedChoices.includes(ch.id)) continue;
      const passes = !ch.condition || isTruthy(evaluateConditionExpr(ch.condition, ctx));
      if (!passes && !ch.lockedText) continue;

      this.activeChoiceMap.set(ch.id, ch);
      out.push({
        id: ch.id,
        sticky: ch.sticky,
        label: renderInlineNodes(ch.label, ctx),
        locked: !passes,
        ...(passes || !ch.lockedText ? {} : { lockedReason: ch.lockedText }),
        ...(ch.check ? { check: ch.check } : {})
      });
    }

    return out;
  }

  private applyEffect(
    effect: EffectOp,
    locals: Record<string, unknown> = this.sceneLocals,
    it?: unknown
  ): { tickChanged: boolean; clockChanged: boolean; loop?: "break" | "continue" } {
    const ctx = this.evalContext(locals, it);
    switch (effect.kind) {
      case "setOutput":
      case "setStore": {
        const target = effect.kind === "setOutput" ? this.scriptOutputs : this.scriptStores;
        const rhs = evaluateConditionExpr(effect.value, ctx);
        const cur = target[effect.name];
        if (effect.op === "=") target[effect.name] = rhs as StoryScalar;
        else if (effect.op === "+=") target[effect.name] = Number(cur ?? 0) + Number(rhs ?? 0);
        else target[effect.name] = Number(cur ?? 0) - Number(rhs ?? 0);
        return { tickChanged: false, clockChanged: false };
      }
      case "callScript": {
        const args: Record<string, StoryScalar> = {};
        for (const [name, expr] of Object.entries(effect.args)) {
          args[name] = entityArg(evaluateConditionExpr(expr, ctx)) as StoryScalar;
        }
        const result = this.host.runScript?.(effect.scriptId, args);
        if (result && !result.ok)
          throw new Error(`Script '${effect.scriptId}' failed: ${result.error ?? "unknown error"}`);
        if (effect.output) locals[effect.output] = result?.outputs ?? {};
        return { tickChanged: false, clockChanged: false };
      }
      case "emit": {
        const payload: Record<string, unknown> = {};
        for (const [name, expr] of Object.entries(effect.payload)) payload[name] = evaluateConditionExpr(expr, ctx);
        this.dispatchEvent(effect.event, payload, locals);
        return { tickChanged: false, clockChanged: false };
      }
      case "capability": {
        const args = effect.args.map(expr => entityArg(evaluateConditionExpr(expr, ctx)));
        this.host.runCapability?.(effect.verb, args);
        return { tickChanged: false, clockChanged: false };
      }
      case "loopControl":
        return { tickChanged: false, clockChanged: false, loop: effect.action };
      case "setVar": {
        const rhs = evaluateConditionExpr(effect.value, ctx);
        const cur = this.state.vars[effect.name];
        if (effect.op === "=") this.state.vars[effect.name] = rhs as StoryScalar;
        else if (effect.op === "+=") this.state.vars[effect.name] = Number(cur ?? 0) + Number(rhs ?? 0);
        else this.state.vars[effect.name] = Number(cur ?? 0) - Number(rhs ?? 0);
        return { tickChanged: false, clockChanged: false };
      }
      case "tick": {
        this.state.tick = effect.op === "+" ? this.state.tick + effect.value : effect.value;
        return { tickChanged: true, clockChanged: false };
      }
      case "clock": {
        const decl = this.bundle.declarations.clocks[effect.id];
        const max = decl?.max ?? Number.MAX_SAFE_INTEGER;
        const cur = this.state.clocks[effect.id] ?? 0;
        const next = effect.op === "+" ? cur + effect.value : effect.op === "-" ? cur - effect.value : effect.value;
        this.state.clocks[effect.id] = Math.max(0, Math.min(max, next));
        return { tickChanged: false, clockChanged: true };
      }
      case "codexUnlock": {
        if (this.bundle.declarations.cast.perPovKnowledge) {
          const pov = this.ensurePovKnowledge(this.cursor.activePov);
          if (!pov.codex.includes(effect.entryId)) pov.codex.push(effect.entryId);
        } else if (!this.state.unlockedCodex.includes(effect.entryId)) {
          this.state.unlockedCodex.push(effect.entryId);
        }
        return { tickChanged: false, clockChanged: false };
      }
      case "toast":
        this.host.onToast?.(effect.message);
        return { tickChanged: false, clockChanged: false };
      case "povSet":
        this.ensurePovState(Number(effect.ref.id));
        this.cursor.activePov = Number(effect.ref.id);
        return { tickChanged: false, clockChanged: false };
      case "charMove": {
        const charId = effect.target === "pov" ? this.cursor.activePov : Number(effect.target.id);
        this.ensurePovState(charId).location = effect.location;
        return { tickChanged: false, clockChanged: false };
      }
      case "povItem": {
        const hero = this.ensureHeroOverlay(this.cursor.activePov);
        const list = [...(hero.inventory ?? this.getEffectiveHero().inventory ?? [])];
        if (effect.action === "give") list.push(effect.item);
        else {
          const idx = list.indexOf(effect.item);
          if (idx !== -1) list.splice(idx, 1);
        }
        hero.inventory = list;
        return { tickChanged: false, clockChanged: false };
      }
      case "povAbility": {
        const hero = this.ensureHeroOverlay(this.cursor.activePov);
        const list = [...(hero.abilities ?? this.getEffectiveHero().abilities ?? [])];
        if (effect.action === "add" && !list.includes(effect.id)) list.push(effect.id);
        if (effect.action === "remove") {
          const idx = list.indexOf(effect.id);
          if (idx !== -1) list.splice(idx, 1);
        }
        hero.abilities = list;
        return { tickChanged: false, clockChanged: false };
      }
      case "povMeter": {
        const hero = this.ensureHeroOverlay(this.cursor.activePov);
        const curHero = this.getEffectiveHero(this.cursor.activePov);
        const delta = effect.op === "+" ? effect.value : -effect.value;
        if (effect.meter === "xp") {
          hero.xp = Math.max(0, curHero.xp + delta);
        } else {
          const cond = { ...curHero.condition!, ...(hero.condition ?? {}) };
          const max = effect.meter === "resolve" ? cond.maxResolve : cond.maxStamina;
          cond[effect.meter] = Math.max(0, Math.min(max, cond[effect.meter] + delta));
          hero.condition = cond;
        }
        return { tickChanged: false, clockChanged: false };
      }
      case "povInjury": {
        const hero = this.ensureHeroOverlay(this.cursor.activePov);
        const cond = { ...this.getEffectiveHero(this.cursor.activePov).condition!, ...(hero.condition ?? {}) };
        const kind = effect.injury as HeroCondition["injuries"][number]["kind"];
        const injuries = [...cond.injuries];
        if (effect.action === "injure") injuries.push({ kind });
        else {
          const idx = injuries.findIndex(entry => entry.kind === kind);
          if (idx !== -1) injuries.splice(idx, 1);
        }
        hero.condition = { ...cond, injuries };
        return { tickChanged: false, clockChanged: false };
      }
      case "charRelation": {
        const actorId = effect.actor === "pov" ? this.cursor.activePov : Number(effect.actor.id);
        const povState = this.ensurePovState(actorId);
        povState.relationsOverlay ??= {};
        const bucketKey =
          effect.target.kind === "state" ? "states" : effect.target.kind === "faction" ? "factions" : "characters";
        povState.relationsOverlay[bucketKey] ??= {};
        povState.relationsOverlay[bucketKey]![Number(effect.target.id)] = effect.relation as FactionRelation;
        return { tickChanged: false, clockChanged: false };
      }
      case "stage": {
        const resolved = this.resolveStage(effect.stage);
        this.cursor.activeStage = resolved;
        this.host.onStageChange?.(resolved);
        return { tickChanged: false, clockChanged: false };
      }
      case "layers":
        this.host.onLayersChange?.(effect.action, effect.layers);
        return { tickChanged: false, clockChanged: false };
      case "revealMarker": {
        const markerId = Number(effect.marker.id);
        if (effect.scope === "pov" && this.bundle.declarations.cast.perPovKnowledge) {
          const k = this.ensurePovKnowledge(this.cursor.activePov);
          if (effect.action === "reveal" && !k.markers.includes(markerId)) k.markers.push(markerId);
          if (effect.action === "hide") k.markers = k.markers.filter(id => id !== markerId);
        } else {
          if (effect.action === "reveal" && !this.state.revealedGlobal.markers.includes(markerId)) {
            this.state.revealedGlobal.markers.push(markerId);
          }
          if (effect.action === "hide") {
            this.state.revealedGlobal.markers = this.state.revealedGlobal.markers.filter(id => id !== markerId);
          }
        }
        this.recordAndApplyDelta(effect);
        return { tickChanged: false, clockChanged: false };
      }
      case "pointmapNode": {
        const markerId = Number(effect.marker.id);
        this.state.revealedGlobal.pointmapNodes[markerId] ??= [];
        const bucket = this.state.revealedGlobal.pointmapNodes[markerId]!;
        if (effect.action === "reveal" && !bucket.includes(effect.nodeId)) bucket.push(effect.nodeId);
        this.recordAndApplyDelta(effect);
        return { tickChanged: false, clockChanged: false };
      }
      case "pointmapRoute": {
        const markerId = Number(effect.marker.id);
        this.state.revealedGlobal.pointmapRoutes[markerId] ??= [];
        const bucket = this.state.revealedGlobal.pointmapRoutes[markerId]!;
        if (effect.status === "open" && !bucket.includes(effect.routeId)) bucket.push(effect.routeId);
        this.recordAndApplyDelta(effect);
        return { tickChanged: false, clockChanged: false };
      }
      case "journey": {
        const journeyId = Number(effect.journey.id);
        if (effect.action === "reveal" && !this.state.revealedGlobal.journeys.includes(journeyId)) {
          this.state.revealedGlobal.journeys.push(journeyId);
        }
        this.recordAndApplyDelta(effect);
        return { tickChanged: false, clockChanged: false };
      }
      case "world":
        this.recordAndApplyDelta(effect);
        return { tickChanged: false, clockChanged: false };
    }
  }

  private recordAndApplyDelta(effect: EffectOp): void {
    const op = toWorldDeltaOp(effect);
    if (!op) {
      // a world effect outside the story-era set is a capability call written with literal arguments
      if (effect.kind === "world") this.host.runCapability?.(`world.${effect.domain}.${effect.method}`, effect.args);
      return;
    }
    const scope = this.host.worldScopeKey();
    this.worldDeltas[scope] ??= [];
    this.worldDeltas[scope]!.push(op);
    this.host.applyWorldMutation?.(op);
  }

  private findTimeTrigger(kind: "tick" | "clock"): IndexedScene | null {
    return this.findMatchingTrigger(trig => trig.kind === kind);
  }

  private findMatchingTrigger(predicate: (trig: TriggerAst, scene: SceneAst) => boolean): IndexedScene | null {
    const ctx = this.evalContext();
    const matches: IndexedScene[] = [];

    for (const entry of this.index.byQualifiedId.values()) {
      if (entry.scene.once && (this.state.visitedScenes[entry.qualifiedId] ?? 0) > 0) continue;
      for (const trig of entry.scene.triggers) {
        if (!predicate(trig, entry.scene)) continue;
        if (trig.kind === "tick" && !isTruthy(evaluateConditionExpr(trig.expr, ctx))) continue;
        if (trig.kind === "clock") {
          const val = this.state.clocks[trig.clockId] ?? 0;
          const ok =
            (trig.op === "==" && val === trig.value) ||
            (trig.op === "!=" && val !== trig.value) ||
            (trig.op === "<" && val < trig.value) ||
            (trig.op === "<=" && val <= trig.value) ||
            (trig.op === ">" && val > trig.value) ||
            (trig.op === ">=" && val >= trig.value);
          if (!ok) continue;
        }
        if (trig.when && !isTruthy(evaluateConditionExpr(trig.when, ctx))) continue;
        matches.push(entry);
        break;
      }
    }

    if (!matches.length) return null;
    matches.sort((a, b) => b.scene.priority - a.scene.priority);
    return matches[0]!;
  }

  private evalContext(locals: Record<string, unknown> = this.sceneLocals, it?: unknown): StoryEvalContext {
    return {
      tick: this.state.tick,
      clock: this.bundle.clock,
      vars: this.state.vars,
      clocks: this.state.clocks,
      activePovId: this.cursor.activePov,
      povName: this.host.readEntityName({ kind: "character", id: this.cursor.activePov }),
      locals,
      ...(it !== undefined ? { it } : {}),
      stores: this.scriptStores,
      query: collection => this.host.query?.(collection) ?? [],
      rng: (fn, args) => this.evalRng(fn, args),
      readPovField: (charId, segments) => this.readPovField(charId, segments),
      readEntityField: (ref, segments) => this.host.readEntityField(ref, segments),
      readEntityName: ref => this.host.readEntityName(ref),
      readPointmap: this.host.readPointmap,
      getVisitCount: sceneId => this.getSceneVisitCount(sceneId)
    };
  }

  private readPovField(charId: number, segments: readonly string[]): unknown {
    const [head, second] = segments;
    if (!head) return undefined;
    const hero = this.getEffectiveHero(charId);

    if (head === "might" || head === "agility" || head === "wits" || head === "presence") {
      return hero.attributes[head];
    }
    if (head === "actions" && second) return hero.actions[second as ActionId] ?? "d4";
    if (head === "inventory") return hero.inventory ?? [];
    if (head === "abilities") return hero.abilities ?? [];
    if (head === "xp") return hero.xp;
    if (head === "resolve") return hero.condition?.resolve ?? 0;
    if (head === "stamina") return hero.condition?.stamina ?? 0;
    if (head === "injuries") {
      return second === "length" ? (hero.condition?.injuries.length ?? 0) : (hero.condition?.injuries ?? []);
    }
    if (head === "relations" && second) {
      const colon = second.indexOf(":");
      if (colon <= 0) return undefined;
      const kind = second.slice(0, colon);
      const id = Number(second.slice(colon + 1));
      const overlay = this.povStates[charId]?.relationsOverlay;
      const base = this.host.readCharacterRelations?.(charId);
      const bucket = kind === "state" ? "states" : kind === "faction" ? "factions" : "characters";
      return overlay?.[bucket]?.[id] ?? base?.[bucket]?.[id] ?? "Neutral";
    }
    return undefined;
  }

  private getSceneVisitCount(sceneRef: string): number {
    if (sceneRef in this.state.visitedScenes) return this.state.visitedScenes[sceneRef] ?? 0;
    const currentChapter = this.splitSceneRef(this.cursor.currentScene).chapterId ?? this.bundle.chapters[0]?.id ?? "";
    const resolved = resolveSceneTarget(this.index, currentChapter, this.splitSceneRef(sceneRef));
    if (resolved.status !== "resolved") return 0;
    return this.state.visitedScenes[resolved.entry.qualifiedId] ?? 0;
  }

  private splitSceneRef(ref: string): { chapterId?: string; sceneId: string } {
    const dot = ref.indexOf(".");
    return dot > 0 ? { chapterId: ref.slice(0, dot), sceneId: ref.slice(dot + 1) } : { sceneId: ref };
  }

  private resolveStage(stage: StageSpec): LocationRef {
    if (stage.scale !== "follow_pov") return stage;
    const povLoc = this.ensurePovState(this.cursor.activePov).location;
    if (stage.layers && "layers" in povLoc) return { ...povLoc, layers: stage.layers };
    return povLoc;
  }

  private ensurePovState(charId: number): PovRuntimeState {
    if (!this.povStates[charId]) {
      const initLoc = this.bundle.declarations.cast.initialLocations?.[charId] ?? defaultStage(this.bundle);
      this.povStates[charId] = { location: initLoc };
    }
    return this.povStates[charId]!;
  }

  private ensureHeroOverlay(charId: number): NonNullable<PovRuntimeState["heroOverlay"]> {
    const pov = this.ensurePovState(charId);
    pov.heroOverlay ??= {};
    return pov.heroOverlay;
  }

  private ensurePovKnowledge(charId: number): NonNullable<PovRuntimeState["revealedForPov"]> {
    const pov = this.ensurePovState(charId);
    pov.revealedForPov ??= { markers: [], pointmapNodes: {}, codex: [] };
    return pov.revealedForPov;
  }

  private recordTranscript(sceneId: string, choiceLabel?: string): void {
    this.transcript.push({
      sceneId,
      povId: this.cursor.activePov,
      tick: this.state.tick,
      ...(choiceLabel ? { choiceLabel } : {})
    });
    if (this.transcript.length > MAX_TRANSCRIPT) {
      this.transcript.splice(0, this.transcript.length - MAX_TRANSCRIPT);
    }
  }

  private buildNonSceneView(blocks: PresentedBlock[] = []): PresentedScene {
    return {
      mode: this.cursor.mode,
      qualifiedId: this.cursor.currentScene,
      activePov: this.cursor.activePov,
      stage: this.cursor.activeStage,
      clock: this.getClock(),
      blocks,
      choices: [],
      ...(this.cursor.endingTitle ? { endingTitle: this.cursor.endingTitle } : {})
    };
  }
}
