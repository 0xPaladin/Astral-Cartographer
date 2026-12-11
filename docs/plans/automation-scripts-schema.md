# Spec — Capability Registry, `ScriptPackage`, Pipelines & Persistence

**Created:** 2026-12-11  
**Status:** Phase 2 shipped — `ScriptPackage`, headless runner, library, `.acscript.json` and `.map` / `.sector.gz` persistence; DSL and UI planned  
**Parent Plan:** [automation-scripts.md](automation-scripts.md)  
**Companion Specs:** [automation-scripts-dsl.md](automation-scripts-dsl.md), [interactive-fiction-schema.md](interactive-fiction-schema.md)

---

## 1. Tier 1: Unified Capability Registry (`src/model/scripting/registry.ts`)

Today, validated world mutations are duplicated across four separate places:
1. `src/bridge/story-world-bridge.ts` (~13 story mutations)
2. `src/bridge/edit-journal.ts` (`EDIT_JOURNAL_MODELS` — 11 models)
3. `src/controllers/assistant/operations.ts` (`MODELS` & `METHODS` — 24 models, ~150+ setters)
4. `src/model/physical/living-generator.ts` (direct internal mutations)

The **Capability Registry** establishes **one typed registry** for all read queries and write verbs across all four Astral Cartographer scales (`sector`, `system`, `world2d`, `globe3d`, `pointmap`).

### 1.1 Capability Contracts

```ts
export type ScriptScale = "sector" | "system" | "world2d" | "globe3d" | "pointmap";
export type MutationSinkMode = "commit" | "plan" | "sandbox";

export interface QueryDef<TItem = unknown> {
  id: string;                          // e.g. "burgs", "states", "vessels", "bodies", "structures"
  scopes: readonly ScriptScale[];
  entityKind: string;
  description: string;
  fields: Record<string, "boolean" | "number" | "string" | "entity" | "list">;
  list: (ctx: CapabilityContext, scopeRef?: LocationRef) => readonly TItem[];
  getById?: (ctx: CapabilityContext, id: number | string) => TItem | undefined;
  readField: (item: TItem, segments: readonly string[], ctx: CapabilityContext) => unknown;
}

export interface VerbDef<TArgs extends Record<string, unknown> = Record<string, unknown>> {
  id: string;                          // e.g. "world.burg.setBuilding", "sector.vessel.plotCourse", "living.battle.resolve"
  scopes: readonly ScriptScale[];
  description: string;
  argsSchema: z.ZodType<TArgs>;
  mutates: boolean;                    // false for pure helpers / queries
  journalable?: boolean;               // true if replayable via editJournal / WorldDeltaOp
  affectedLayers?: readonly string[];  // layers to redraw after commit
  validate?: (args: TArgs, ctx: CapabilityContext) => { ok: boolean; reason?: string };
  describe?: (args: TArgs, ctx: CapabilityContext) => string; // human-readable diff / Action Plan label
  apply: (args: TArgs, ctx: CapabilityContext) => unknown;
}
```

### 1.2 Scale Adapter Registration (`src/bridge/scripting/`)

| Module | Scale(s) | Wraps / Exposes |
|---|---|---|
| `world-capabilities.ts` | `world2d`, `globe3d` | All `assistant/operations.ts` & `edit-journal.ts` setters (`Burgs`, `States`, `Provinces`, `Cultures`, `Religions`, `Biomes`, `Zones`, `Routes`, `Features`, `Markers`, `AddedLabels`, `Military`, `Factions`, `Characters`, `Journeys`, `Markets`, `Goods`, `Development`, `Notes`, `Lore`) + `Layers` + `Chronicle`. |
| `living-capabilities.ts` | `world2d`, `globe3d` | Extracted Tier 1 Living World primitives (`living.economy.*`, `living.fiscal.*`, `living.army.*`, `living.battle.*`, `living.rebellion.*`, `living.scheme.*`, `living.project.*`, `living.stash.*`, `living.religion.*`, `living.cells.*`). |
| `sector-capabilities.ts` | `sector` | Sector chart entities (`systems`, `empires`, `sectors`, `hyperlanes`, `anomalies`, `fleets`) + `src/model/astral/sector-vessels.ts` (`sector.vessel.plotCourse`, `dock`, `undock`, `step`, `create`) + `src/model/astral/networks.ts` + `sector-autarky.ts`. |
| `system-capabilities.ts` | `system` | `src/model/system/solar-system.ts`, `system-structures.ts`, `system-society.ts`, `planetary-polity.ts`, `system-population.ts`, `system-economy.ts`, `system-routes.ts`, `world-regions.ts` (`bodies`, `belts`, `structures`, `systemPolities`, `systemRoutes`, `portals`). |
| `site-capabilities.ts` | `pointmap` | `src/model/story/pointmap.ts` (`node.reveal`, `node.visit`, `route.setStatus`) + `src/model/story/delve/*`. |

### 1.3 Mutation Sinks

Every verb execution passes through the active `MutationSink`:

| Sink | Behavior | Primary Use |
|---|---|---|
| **`commit`** | Validates args → runs `verb.apply()` inside one `editJournal` group → collects `affectedLayers` → triggers single batched redraw at end of run. | Utility automations, Living World tick resolution. |
| **`plan`** | Validates args → records `{ verbId, args, description }` into the active `PlannedAction` without mutating world state. | Living World planning pass, staged approval workflows. |
| **`sandbox`** | Records a serialized `CapabilityOp` into `worldDeltas[scopeKey]` (or dry-run diff buffer). In Play Mode, applies inside `editJournal.suspend()` just like `applyStoryWorldDeltaOp` today. | Interactive Fiction Play Mode (`playOnly` / `.play.json`), Quick-Run Dry-Run preview. |

---

## 2. `ScriptPackage` Schema (v1)

Supersedes single-purpose `StoryBundle` while remaining 100% lossless-compatible with it.

```ts
export type ScriptKind = "action" | "simulation" | "story" | "pipeline";

export interface ScriptPackageMeta {
  id: string;                          // unique slug/UUID, e.g. "living/rebellions" or "user/fortify-borders"
  title: string;
  author?: string;
  version: string;                     // semver or display string
  description?: string;
  kind: ScriptKind;
  scopes: ScriptScale[];               // e.g. ["world2d", "globe3d"] or ["sector"]
  portable: boolean;                   // true = lint warns on hardcoded entity IDs
  tags: string[];
  builtin?: boolean;                   // true for app-shipped scripts (read-only; clone to customize)
  contentHash: string;                 // deterministic digest over AST + config
}

export interface ScriptPackage {
  schemaVersion: 1;
  meta: ScriptPackageMeta;
  /** Optional clock config (used by simulation presets and stories). */
  clock?: StoryClockConfig;
  /** Shared declarations (vars, progress clocks, cast/codex/spoilers for stories). */
  declarations?: Partial<StoryDeclarations>;
  /** One or more script/chapter modules (single module for most actions/sims, multiple for stories). */
  modules: ScriptModuleRecord[];       // { id, title?, source?, ast? }
  /** Present when kind === "pipeline" (or when a story attaches simulation phases). */
  pipeline?: ScriptPipelineConfig;
  /** Story-specific presentation flags (entryScene, coverStage, playOnly, compiledOnly). */
  story?: Pick<StoryMeta, "entryScene" | "coverStage" | "playOnly" | "compiledOnly">;
}
```

### Lossless Adapter for Existing `StoryBundle`
- `fromStoryBundle(bundle: StoryBundle): ScriptPackage` wraps `bundle` as `{ kind: "story", portable: false, story: { entryScene, coverStage, playOnly, compiledOnly }, clock: bundle.clock, declarations: bundle.declarations, modules: bundle.chapters }`.
- `toStoryBundle(pkg: ScriptPackage): StoryBundle` projects any `kind: "story"` package back to `StoryBundle` so existing Play HUD, `.play.json`, and `story-persistence.test.ts` continue working unchanged.

---

## 3. Chaining & Pipelines (`ScriptPipelineConfig`)

A `pipeline` script wires existing scripts together without duplicating their code:

```ts
export interface PipelineStepRef {
  id: string;                          // unique step instance id within the pipeline
  scriptId: string;                    // references Built-in, User Library, or Pinned script
  enabled: boolean;
  priority?: number;
  /** Literal parameter overrides or bindings to previous step outputs ("$prev.<stepId>.<output>"). */
  inputs?: Record<string, StoryScalar | { fromStep: string; output: string }>;
  /** Optional conditional guard evaluated before running this step. */
  when?: string;                       // ConditionExpr source
}

export interface PipelinePhase {
  id: string;                          // e.g. "calendar", "background", "always_run", "director", "post_tick"
  label: string;
  mode: "direct" | "plan";             // "direct" runs immediately; "plan" collects PlannedActions
  budgetVar?: string;                  // optional beat budget cap (e.g. "beatBudget")
  standbyLimit?: number;               // deferred rows kept as promotable standby (e.g. 6)
  steps: PipelineStepRef[];
}

export interface ScriptPipelineConfig {
  mode: "sequential" | "phased";
  /** For sequential chains (one-shot workflows). */
  steps?: PipelineStepRef[];
  /** For phased simulation presets (Living World, Living Sector, etc.). */
  phases?: PipelinePhase[];
  /** Default tunable preset variables (e.g. beatBudget: 2, snapshotIntervalYears: 10). */
  defaults?: Record<string, StoryScalar>;
}
```

---

## 4. Generic Action Plan Schema (`ActionPlan` & `PlannedAction`)

Generalizes `PlannedRow` (`src/types/living.ts:100`) so **any** simulation script at **any** scale can emit inspectable, pausable, editable rows:

```ts
export interface PlannedAction {
  id: string;                          // deterministic `${tick}:${scriptId}:${actorKey}:${slot}`
  tick: number;
  phaseId: string;
  scriptId: string;
  scale: ScriptScale;
  actor?: StoryEntityRef;              // state:1, faction:2, regiment:1-0, vessel:v1, structure:s3, etc.
  actorLabel: string;
  actorType: string;                   // "State · Monarchy", "Sector Vessel", "Province", etc.
  actionId: string;                    // e.g. "conquer", "rebellion_ignite", "vessel_trade"
  actionLabel: string;
  target?: StoryEntityRef | LocationRef;
  targetLabel?: string;
  progress?: { current: number; required: number };
  score: number;
  reason: string;
  origin: "director" | "user" | "standby";
  notable: boolean;
  paused: boolean;
  pausedBy?: string;                   // cascade pause link (e.g. state pauses its armies)
  status?: "done" | "failed" | "skipped";
  editable?: {
    optionsQueryId: string;            // Tier 1 query returning valid actions/targets
    originalPayload?: Record<string, unknown>;
  };
  /** Serialized bindings & deferred body reference to execute when resolved. */
  payload: Record<string, unknown>;
  opsPreview?: { verbId: string; description: string }[];
}

export interface ActionPlan {
  presetId: string;
  tick: number;
  rows: PlannedAction[];
  lastRows: PlannedAction[];
  dispatches: { tick: number; text: string; actor?: StoryEntityRef; scriptId: string }[];
}
```

---

## 5. Persistent Script State, Library & Standalone Sharing

### 5.1 Three Storage Tiers

1. **Built-in Script Registry (In-Memory / Bundled):**
   - App-shipped scripts (`living/classic` + its ~14 sub-scripts, `living/sector-classic`, `living/system-classic`, starter utility scripts, starter IF template).
   - Marked `meta.builtin = true`; immutable in place, one-click **Clone to Library** to fork and customize.
2. **User Script Library (IndexedDB via `src/services/local-db.ts`):**
   - Stored under `astral-scripts:library:index` and `astral-scripts:library:pkg:<id>`.
   - Available across all open maps, systems, and sectors in the browser/Electron app.
   - Supports CRUD, tags, versioning, enable/disable for global `@on` hooks, and clone/fork.
3. **World / Sector-Pinned Workspace (`ScriptWorkspaceBundle`):**
   - Embedded inside `.map` and `.sector.gz` files so a world carries its own custom scripts, active simulation preset overrides, pinned copies of required scripts, namespaced `store` state, and active `ActionPlan`.

### 5.2 Standalone Export / Import File Format (`.acscript.json`)

```jsonc
{
  "format": "astral-script-pack",
  "schemaVersion": 1,
  "exportedAt": "2026-12-11T18:00:00.000Z",
  "entryId": "user/frontier-fortifier",
  "packages": [
    /* Entry ScriptPackage + any non-builtin dependent scripts referenced by ! call or pipeline steps */
  ]
}
```

- **Export:** Exporting a single script or pipeline automatically bundles any local non-builtin dependencies referenced by `! call` or `pipeline.steps` (and records expected `builtin` IDs) so sharing a single `.acscript.json` file "just works" on another user's machine.
- **Import:** Validates via Zod (`ScriptPackFileSchema`), inspects `meta.id` collisions against the User Library (offering *Skip*, *Overwrite*, or *Import as Copy*), runs the static linter against the Tier 1 Capability Registry, and summarizes capabilities used (`reads`, `writes`) before saving.

### 5.3 `.map` and `.sector.gz` Persistence (Backwards Compatible)

- **`.map` files (`src/services/io/save.ts`, `load.ts`):**
  - Append an optional self-delimiting trailer `__ASTRAL_SCRIPTS_V1__:{...ScriptWorkspaceBundle...}` (never renumbering vanilla positional slots `0..58+`).
  - Keep `extractStoryBundleFromMapLines` reading legacy `__ASTRAL_STORY_V1__:` trailers automatically and adapting them into `ScriptWorkspaceBundle`.
  - When a map contains *only* a `story` package with `playOnly: true`, optionally keep writing `__ASTRAL_STORY_V1__:` or `__ASTRAL_SCRIPTS_V1__:` cleanly so old/new tooling stay predictable.
- **`.sector.gz` files (`src/bridge/system/sector-file.ts`):**
  - Add optional top-level `scripts?: ScriptWorkspaceBundleSchema` alongside existing `story?: StoryBundleSchema`.
  - On load, if `scripts` is absent and `story` is present, adapt `story` losslessly via `fromStoryBundle`.
- **Namespaced Persistent Store (`ScriptWorkspaceBundle.stores`):**
  - Shape: `Record<worldScopeKey, Record<scriptId, Record<string, unknown>>>`.
  - Keeps per-script state cleanly separated per planet/system/sector and isolated from FMG's core `pack` records.
- **Player Saves (`.play.json`):**
  - Unchanged contract (`PlaySaveSchema` v1) for `story` cartridges; `worldDeltas` accepts both legacy `WorldDeltaOp` and generalized `{ kind: "capability", verbId, args }` entries.
