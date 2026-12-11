import type { CharacterRelations, HeroCondition } from "./character";
import type { ActionId, Die } from "./character-actions";

export const STORY_ENTITY_KINDS = [
  "state",
  "province",
  "burg",
  "marker",
  "river",
  "route",
  "feature",
  "zone",
  "journey",
  "market",
  "regiment",
  "addedLabel",
  "culture",
  "religion",
  "biome",
  "good",
  "faction",
  "character",
  "system",
  "planet",
  "node"
] as const;

export type StoryEntityKind = (typeof STORY_ENTITY_KINDS)[number];

export interface StoryEntityRef {
  kind: StoryEntityKind;
  id: number | string;
}

export type TransitionKind = "none" | "pan" | "jump" | "descent";
export type StoryScale = "sector" | "system" | "world2d" | "globe3d" | "pointmap";

export type LocationRef =
  | {
      scale: "sector";
      target?: StoryEntityRef | [number, number];
      zoom?: number;
      layers?: string[];
      transition?: TransitionKind;
    }
  | {
      scale: "system";
      systemBurgId: number;
      bodyId?: string;
      focusBodyId?: string;
      layers?: string[];
      transition?: TransitionKind;
    }
  | {
      scale: "world2d";
      systemBurgId?: number;
      bodyId?: string;
      target?: StoryEntityRef | { cell: number } | [number, number];
      zoom?: number;
      layers?: string[];
      transition?: TransitionKind;
    }
  | {
      scale: "globe3d";
      systemBurgId?: number;
      bodyId?: string;
      target?: StoryEntityRef | { lat: number; lon: number };
      layers?: string[];
      transition?: TransitionKind;
    }
  | {
      scale: "pointmap";
      systemBurgId?: number;
      bodyId?: string;
      markerId: number;
      nodeId?: number;
      transition?: TransitionKind;
    };

export type StageSpec =
  | LocationRef
  | {
      scale: "follow_pov";
      zoom?: number;
      layers?: string[];
      transition?: TransitionKind;
    };

export type StoryScalar = boolean | number | string;

export interface StoryClockConfig {
  unitSingular: string;
  unitPlural: string;
  startTick: number;
  ticksPerCycle?: number;
  phases?: string[];
  displayTemplate?: string;
  travelCosts?: {
    sectorJump?: number;
    systemBodyHop?: number;
    journeyPerHour?: number;
  };
}

export interface StoryVarDecl {
  type: "boolean" | "number" | "string";
  initial: StoryScalar;
  label?: string;
}

export interface StoryClockDecl {
  label: string;
  max: number;
  initial: number;
  visible: boolean;
}

export interface StoryCastConfig {
  playablePovIds: number[];
  allowPlayerPovSwitch: boolean;
  perPovKnowledge: boolean;
  initialLocations?: Record<number, LocationRef>;
}

export interface StoryCodexEntry {
  title: string;
  category?: string;
  body: string;
  linkedEntity?: StoryEntityRef;
}

export interface StorySpoilerPolicy {
  hideRawEntityNotes: boolean;
  hiddenMarkers: number[];
  hiddenPointmapNodes?: Record<number, number[]>;
}

export interface StoryDeclarations {
  vars: Record<string, StoryVarDecl>;
  clocks: Record<string, StoryClockDecl>;
  cast: StoryCastConfig;
  codex?: Record<string, StoryCodexEntry>;
  spoilerPolicy: StorySpoilerPolicy;
}

export interface StoryMeta {
  id: string;
  title: string;
  author?: string;
  version: string;
  blurb?: string;
  entryScene: string;
  coverStage?: LocationRef;
  playOnly: boolean;
  compiledOnly: boolean;
  contentHash: string;
}

export interface SourceSpan {
  line: number;
  column: number;
}

export type CompareOp = "==" | "!=" | "<" | "<=" | ">" | ">=" | "has" | "in";
export type BinaryArithOp = "+" | "-" | "*" | "/" | "%";

export type BuiltinFn =
  | "count"
  | "exists"
  | "first"
  | "last"
  | "sum"
  | "avg"
  | "min"
  | "max"
  | "clamp"
  | "floor"
  | "round"
  | "abs"
  | "contains";

export type RngFn = "float" | "chance" | "int" | "pick" | "weighted";

export interface QueryExpr {
  kind: "query";
  collection: string;
  where?: ConditionExpr;
  orderBy?: ConditionExpr;
  direction?: "asc" | "desc";
  top?: ConditionExpr;
}

export type ConditionExpr =
  | { kind: "literal"; value: StoryScalar | null }
  | { kind: "die"; value: Die }
  | { kind: "path"; segments: string[] }
  | { kind: "local"; name: string; segments: string[] }
  | QueryExpr
  | { kind: "builtin"; fn: BuiltinFn; args: ConditionExpr[] }
  | { kind: "rng"; fn: RngFn; args: ConditionExpr[] }
  | { kind: "call"; fn: "visited" | "visit_count" | "pointmap"; args: (string | StoryEntityRef)[] }
  | { kind: "not"; operand: ConditionExpr }
  | { kind: "logic"; op: "&" | "|"; left: ConditionExpr; right: ConditionExpr }
  | { kind: "compare"; op: CompareOp; left: ConditionExpr; right: ConditionExpr }
  | { kind: "arith"; op: BinaryArithOp; left: ConditionExpr; right: ConditionExpr };

export type InlineNode =
  | { kind: "text"; text: string }
  | { kind: "entity"; ref: StoryEntityRef; label?: string }
  | { kind: "expr"; path: string[] };

export type EffectOp =
  | { kind: "setVar"; name: string; op: "=" | "+=" | "-="; value: ConditionExpr }
  | { kind: "setOutput"; name: string; op: "=" | "+=" | "-="; value: ConditionExpr }
  | { kind: "setStore"; name: string; op: "=" | "+=" | "-="; value: ConditionExpr }
  | { kind: "tick"; op: "+" | "set"; value: number }
  | { kind: "clock"; id: string; op: "+" | "-" | "set"; value: number }
  | { kind: "codexUnlock"; entryId: string }
  | { kind: "toast"; message: string }
  | { kind: "povSet"; ref: StoryEntityRef }
  | { kind: "charMove"; target: "pov" | StoryEntityRef; location: LocationRef }
  | { kind: "povItem"; action: "give" | "take"; item: string }
  | { kind: "povAbility"; action: "add" | "remove"; id: string }
  | { kind: "povMeter"; meter: "resolve" | "stamina" | "xp"; op: "+" | "-"; value: number }
  | { kind: "povInjury"; action: "injure" | "heal"; injury: string }
  | { kind: "charRelation"; actor: "pov" | StoryEntityRef; target: StoryEntityRef; relation: string }
  | { kind: "stage"; stage: StageSpec }
  | { kind: "layers"; action: "show" | "hide"; layers: string[] }
  | { kind: "revealMarker"; action: "reveal" | "hide"; marker: StoryEntityRef; scope: "pov" | "all" }
  | { kind: "pointmapNode"; marker: StoryEntityRef; nodeId: number; action: "reveal" | "visit" }
  | { kind: "pointmapRoute"; marker: StoryEntityRef; routeId: number; status: "open" | "hidden" | "locked" }
  | { kind: "journey"; action: "reveal" | "advance"; journey: StoryEntityRef; segment?: number }
  | { kind: "world"; domain: string; method: string; args: (StoryEntityRef | StoryScalar)[] }
  | { kind: "callScript"; scriptId: string; args: Record<string, ConditionExpr>; output?: string }
  | { kind: "emit"; event: string; payload: Record<string, ConditionExpr> }
  | { kind: "capability"; verb: string; args: ConditionExpr[] }
  | { kind: "loopControl"; action: "break" | "continue" };

export type TriggerAst =
  | { kind: "click"; target: StoryEntityRef; when?: ConditionExpr; line: number }
  | { kind: "enter"; target: StoryEntityRef | string; when?: ConditionExpr; line: number }
  | { kind: "journey"; target: StoryEntityRef; segment?: number; when?: ConditionExpr; line: number }
  | { kind: "tick"; expr: ConditionExpr; when?: ConditionExpr; line: number }
  | { kind: "clock"; clockId: string; op: CompareOp; value: number; when?: ConditionExpr; line: number }
  | { kind: "pov"; target: StoryEntityRef; when?: ConditionExpr; line: number };

export type TargetRef =
  | { kind: "scene"; sceneId: string; chapterId?: string }
  | { kind: "roam" }
  | { kind: "end"; title?: string };

export interface ScriptProposalAst {
  id: string;
  actor?: ConditionExpr;
  kind?: string;
  action: string;
  target?: ConditionExpr;
  score?: ConditionExpr;
  reason?: string;
  budget?: string;
  editable?: boolean;
}

export type BlockNode =
  | { kind: "prose"; inlines: InlineNode[]; quote?: boolean; divider?: boolean; line: number }
  | { kind: "speaker"; target: "pov" | StoryEntityRef | "narrator"; mood?: string; alias?: string; line: number }
  | { kind: "effect"; effect: EffectOp; line: number }
  | { kind: "jump"; target: TargetRef; line: number }
  | { kind: "let"; name: string; value: ConditionExpr; line: number }
  | { kind: "for"; item: string; iterable: ConditionExpr; body: BlockNode[]; line: number }
  | { kind: "propose"; proposal: ScriptProposalAst; body: BlockNode[]; line: number }
  | {
      kind: "condition";
      branches: { condition?: ConditionExpr; body: BlockNode[]; choices: ChoiceAst[]; line: number }[];
      line: number;
    };

export interface ActionCheckSpec {
  action: ActionId;
  dc: number;
  advantage?: boolean;
  disadvantage?: boolean;
  modifier?: number;
  actor?: StoryEntityRef;
}

export interface CheckOutcomeBranch {
  target: TargetRef;
  body: BlockNode[];
}

export interface ChoiceAst {
  id: string;
  sticky: boolean;
  label: InlineNode[];
  condition?: ConditionExpr;
  lockedText?: string;
  check?: ActionCheckSpec;
  body: BlockNode[];
  target?: TargetRef;
  outcomes?: {
    success: CheckOutcomeBranch;
    fail: CheckOutcomeBranch;
    crit?: CheckOutcomeBranch;
    complication?: CheckOutcomeBranch;
  };
  line: number;
}

export interface SceneAst {
  id: string;
  title?: string;
  pov?: StoryEntityRef;
  stage?: StageSpec;
  triggers: TriggerAst[];
  priority: number;
  once: boolean;
  tags: string[];
  body: BlockNode[];
  choices: ChoiceAst[];
  line: number;
}

export interface StoryDiagnostic {
  severity: "error" | "warning";
  code: string;
  message: string;
  chapterId: string;
  sceneId?: string;
  line: number;
}

export type ScriptModuleKind = "action" | "simulation" | "story" | "pipeline";
export type ScriptHandlerKind = "run" | "on" | "plan" | "schedule";
export type ScriptDeclType = "boolean" | "number" | "string" | "entity";

export interface ScriptHeaderAst {
  id?: string;
  kind?: ScriptModuleKind;
  scopes?: StoryScale[];
  portable?: boolean;
}

export interface ScriptInputAst {
  type: ScriptDeclType;
  required?: boolean;
  default?: StoryScalar;
  label?: string;
  min?: number;
  max?: number;
  choices?: StoryScalar[];
}

export interface ScriptOutputAst {
  type: ScriptDeclType;
  default?: StoryScalar;
  label?: string;
}

export interface ScriptStoreAst {
  type: ScriptDeclType;
  initial?: StoryScalar;
  label?: string;
}

export interface ScriptHandlerAst {
  kind: ScriptHandlerKind;
  event?: string;
  phase?: string;
  schedule?: string;
  when?: ConditionExpr;
  priority?: number;
  body: BlockNode[];
  line: number;
}

export interface ChapterAst {
  id: string;
  title?: string;
  defaultPov?: StoryEntityRef;
  tags: string[];
  scenes: SceneAst[];
  diagnostics: StoryDiagnostic[];
  script?: ScriptHeaderAst;
  inputs?: Record<string, ScriptInputAst>;
  outputs?: Record<string, ScriptOutputAst>;
  stores?: Record<string, ScriptStoreAst>;
  handlers?: ScriptHandlerAst[];
}

export interface StoryChapter {
  id: string;
  title?: string;
  defaultPov?: number;
  tags?: string[];
  source?: string;
  ast?: ChapterAst;
}

export interface StoryBundle {
  schemaVersion: 1;
  meta: StoryMeta;
  clock: StoryClockConfig;
  declarations: StoryDeclarations;
  chapters: StoryChapter[];
}

export type WorldDeltaOp =
  | {
      kind: "journal";
      entry: {
        model: string;
        method: string;
        args: (string | number | boolean | null)[];
      };
    }
  | {
      kind: "storyOp";
      domain: "Characters" | "Factions" | "Journeys" | "Military" | "Pointmap";
      method: string;
      args: (string | number | boolean | null)[];
    };

export interface PovRuntimeState {
  location: LocationRef;
  heroOverlay?: {
    xp?: number;
    inventory?: string[];
    abilities?: string[];
    condition?: Partial<HeroCondition>;
    attributes?: Record<string, number>;
    actions?: Partial<Record<ActionId, Die>>;
  };
  relationsOverlay?: CharacterRelations;
  revealedForPov?: {
    markers: number[];
    pointmapNodes: Record<number, number[]>;
    codex: string[];
  };
}

export interface TranscriptEntry {
  sceneId: string;
  povId: number;
  tick: number;
  choiceLabel?: string;
}

export interface PlaySave {
  schemaVersion: 1;
  savedAt: string;
  slotName?: string;
  storyMeta: {
    storyId: string;
    storyVersion: string;
    contentHash: string;
    mapId: string;
  };
  cursor: {
    mode: "scene" | "roam" | "ended";
    currentScene: string;
    activePov: number;
    activeStage: LocationRef;
    endingTitle?: string | null;
  };
  state: {
    tick: number;
    clocks: Record<string, number>;
    vars: Record<string, StoryScalar>;
    visitedScenes: Record<string, number>;
    visitedChoices: string[];
    unlockedCodex: string[];
    revealedGlobal: {
      markers: number[];
      pointmapNodes: Record<number, number[]>;
      pointmapRoutes: Record<number, number[]>;
      journeys: number[];
    };
  };
  povStates: Record<number, PovRuntimeState>;
  worldDeltas: Record<string, WorldDeltaOp[]>;
  transcript: TranscriptEntry[];
}
