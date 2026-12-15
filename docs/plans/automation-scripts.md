# Plan — Generic Automation Scripts & Scriptable Living World

**Created:** 2026-12-11  
**Status:** Phases 1–6 shipped — Capability Registry, ScriptPackage/library/runner, DSL v2, Script Studio, phase-scripted Living World, and cross-scale presets/docs  
**Sub-Specs:** [automation-scripts-dsl.md](automation-scripts-dsl.md), [automation-scripts-schema.md](automation-scripts-schema.md), [automation-scripts-ui.md](automation-scripts-ui.md), [automation-scripts-living-migration.md](automation-scripts-living-migration.md)  
**Companions:** [interactive-fiction.md](interactive-fiction.md), [living-action-plan.md](living-action-plan.md), [living-fmg-native.md](living-fmg-native.md), [sector-persistence.md](sector-persistence.md)

---

## 1. Executive Summary

Generalize the shipped **Interactive Fiction** engine (`src/model/story/if-*`, `src/bridge/story-*`, `src/shell/story/*`) into a **unified, cross-scale Automation & Scripting Platform** for Astral Cartographer and standalone FMG maps.

Users author, save, share, load, and chain declarative scripts across all four scales (`Sector ▸ System ▸ World ▸ Site`) to:
- Automate one-off worldbuilding workflows (batch edits, fortifications, sector seeding, economy adjustments, migration waves).
- Run composable, deterministic tick-based or event-driven simulations with previewable **Action Plans**.
- Mix automation directly into **Interactive Fiction** stories (e.g., triggering simulation passes, queries, or helper scripts from story choices and ticks).
- **Replace the monolithic `Living World` simulator** (`src/model/physical/living-generator.ts`, ~10.6k lines) with a built-in, customizable **phased chain of automation scripts** calling fast TypeScript domain primitives—and unlock the same machinery for **Living Sector** and **Living System** simulations.

### Locked-In Design Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **Hybrid Tier 1 + Tier 2 Architecture** | **Tier 1 (TypeScript Capability Registry):** atomic, Zod-typed queries and mutation verbs for fast math, Voronoi traversal, pathfinding, economy, and combat. **Tier 2 (Extended Declarative DSL):** safe, deterministic, AST-backed scripts evolving `if-parser`/`if-expr`—safe to share untrusted files, statically lintable, and preserving visual-editor AST parity. |
| 2 | **Policy-in-Scripts, Math-in-Primitives** | Scoring, thresholds, weights, agendas, triggers, conditions, headlines, and orchestration live in readable scripts; heavy per-cell/graph/battle/economy algorithms live in tested TypeScript primitives. |
| 3 | **Unified Runtime — Stories & Automations Coexist & Mix** | Interactive Fiction stays 100% backwards-compatible (`StoryBundle`, `.play.json`, `playOnly` cartridges), while any story scene can invoke automation scripts, queries, loops, or simulation ticks on the same engine. |
| 4 | **All Astral Cartographer Scales From Day One** | Capabilities, queries, scopes, runners, and Action Plans operate across `sector`, `system`, `world2d`, `globe3d`, and `pointmap` from Phase 1. |
| 5 | **Standalone Sharing First** | Scripts live in a Built-in Registry, an IndexedDB User Library (`LocalDB`), and map/sector-pinned bundles, with standalone `.acscript.json` import/export. URL sharing, Setting Pack bundling, and visual node-graph editing stay follow-ups on the same AST. |

### What This Plan Does Not Do

- Does not allow arbitrary executable JavaScript inside shared scripts (security, determinism, and visual-editor parity remain non-negotiable).
- Does not do a big-bang rewrite of `living-generator.ts`; Living World migrates via a **strangler-fig** sequence behind its existing 171+ characterization tests.
- Does not break existing `.map` positional records, `__ASTRAL_STORY_V1__:` trailers, `SectorFileSchema.story`, or `.play.json` player saves.
- Does not ship a visual node-graph editor in v1 (all new DSL constructs preserve 1:1 AST ↔ text round-tripping for Phase 5 parity).

---

## 2. Current-State Audit & Gap Analysis

### What Interactive Fiction Already Provides
- **Clean 6-layer split:** `src/types/story.ts` + `if-schema.ts` (Zod schemas) → `if-expr.ts` / `if-parser.ts` / `if-validator.ts` / `if-eval.ts` (zero-dependency DSL) → `if-runtime.ts` (host-injected pure runtime) → `src/bridge/story-world-bridge.ts` (world bridge) → `src/bridge/story-persistence.ts` + `play-saves.ts` (persistence) → `src/shell/story/*` (Studio & Play HUD under the top-level **Scripting** tab).
- **Strengths to preserve:** zero DOM/FMG coupling inside the runtime, deterministic seeded RNG (`createRng`), cross-scale `LocationRef` choreography (`play-choreography.ts`), `editJournal` integration, autocomplete, diagnostics, and *Capture Stage* / *Pick on Map* helpers.

### Structural Gaps Addressed by This Plan

| Current IF Limitation | Target Generic Platform Capability |
|---|---|
| Single `StoryBundle` embedded per `.map`/`.sector.gz` | Multi-script **Script Registry & User Library** + standalone `.acscript.json` import/export + pinned bundles |
| Human-in-the-loop only (`PresentedScene` / `@roam`) | Three execution modes: **`direct`** (headless batch), **`plan`** (propose → edit/pause → apply), and **`story`** (interactive) |
| Hardcoded entity IDs (`burg:7`), scalar vars only | Macro **Queries** (`query.burgs where ...`), locals (`let`), loops (`for`), deterministic `rng.*`, typed `@input`/`@output` |
| ~13 hardcoded world mutations in `toWorldDeltaOp` | Unified **Tier 1 Capability Registry** consolidating `story-world-bridge.ts`, `edit-journal.ts`, `assistant/operations.ts`, Sector/System models, and `living.*` primitives |
| Delta-only mutation isolation (`worldDeltas`) | Explicit mutation modes: **`commit`** (live edit + undo/redraw), **`plan`** (staged proposals), **`sandbox`** (isolated delta log) |
| Single namespace, `-> scene` jumps only | Four composition mechanisms: **Sequential Chains**, **Phased Simulation Presets**, **`! call` subroutines**, and **`! emit` / `@on` event hooks** |

---

## 3. Core Mental Model

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Tier 2: Declarative Scripts                       │
│   Actions (.acscript)  ·  Simulations  ·  Stories  ·  Pipelines/Chains  │
│         │ (compile via extended if-parser → typed ScriptModuleAst)      │
└─────────┼───────────────────────────────────────────────────────────────┘
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Unified Script Runner & Scheduler                    │
│  Modes: [Direct / Headless]   [Plan → Review → Resolve]   [Story Play]  │
│  Services: Deterministic RNG · Event Bus (@on/emit) · Namespaced Store  │
└─────────┼───────────────────────────────────────────────────────────────┘
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                Tier 1: Cross-Scale Capability Registry                  │
│  Queries (read) & Verbs (validate / describe / apply) with Zod schemas  │
│  ├── Sector   (pack chart, SectorVessels, FTL networks, empires)        │
│  ├── System   (SolarSystem, bodies, belts, structures, polities, routes)│
│  ├── World    (FMG models, economy, military, factions, living.*)       │
│  └── Site     (Pointmap nodes, routes, delve progress, markers)         │
└─────────┼───────────────────────────────────────────────────────────────┘
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│               Mutation Sinks (chosen by runner mode)                    │
│    [commit → live state + editJournal + redraw]                         │
│    [plan   → ActionPlan proposals table]                                │
│    [sandbox → PlaySave.worldDeltas / Dry-Run Diff]                      │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Execution Modes & Mutation Sinks

Every script runs through the same engine; only its **execution mode** and **mutation sink** vary:

1. **Direct (`action` / utility script):** Prompt user for `@input` values (or receive args from a parent chain), run to completion, return `@output` + summary log. Supports **Dry-Run** (runs against `sandbox` sink to show proposed changes before committing).
2. **Staged Plan (`simulation` / Living World script):** Evaluates candidate rules and emits **`PlannedAction`** rows (`actor`, `scale`, `action`, `target`, `score`, `reason`, `ops[]`, `editable?`). The user inspects, pauses, edits, or promotes rows in the **Action Plan** table—then resolves the tick cleanly.
3. **Interactive (`story` script):** Presents scenes, prose, choices, `@check` rolls, camera `@stage` moves, and `@roam` triggers. Inside any scene or choice, the author can run queries, `for` loops, `! call` automation scripts, or advance attached simulation chains on `! tick`.

### 3.2 Three State Scopes

1. **Run-Ephemeral Locals (`let $x = ...`):** Scoped to one script invocation; discarded when the run finishes.
2. **Namespaced Persistent Store (`store.<key>`):** Per-script JSON state persisted in `.map` / `.sector.gz` (keyed by `scriptId` and world scope). Replaces ad-hoc global bags and gives simulations persistent counters, agendas, and cooldowns without touching core FMG schemas.
3. **Live World State (`query.*` / `! <domain>.<verb>`):** Authoritative Astral Cartographer & FMG models across `sector`, `system`, `world2d`, `globe3d`, and `pointmap`.

---

## 4. Cross-Scale Architecture (`Sector ▸ System ▸ World ▸ Site`)

> Full capability inventory and schemas: [automation-scripts-schema.md](automation-scripts-schema.md).

A script declares its `scopes` (e.g., `scopes:[world2d, globe3d]`, `scopes:[sector]`, `scopes:[system]`, or `scopes:[any]`). The Capability Registry binds scale-appropriate adapters through one `ScriptHost` interface:

| Scale | Query Collections | Core Mutation Domains |
|---|---|---|
| **Sector (`sector`)** | `systems`, `empires` (`states`), `sectors` (`provinces`), `hyperlanes` (`routes`), `networks`, `vessels` (`SectorVessel`), `anomalies` (`markers`), `fleets` (`regiments`), `markets`, `goods` | Empire diplomacy/borders, system ownership, `vessel.plotCourse` / `vessel.dock` / `vessel.step`, network/hyperlane ops, anomaly reveals |
| **System (`system`)** | `bodies` (planets/moons), `belts`, `structures` (`SystemStructure`), `systemPolities`, `systemCultures`, `systemRegions`, `systemRoutes`, `portals` | Polity claims, structure status/commissioning, population/economy shifts, route/portal changes, body overrides |
| **World (`world2d` / `globe3d`)** | `states`, `provinces`, `burgs`, `cultures`, `religions`, `factions`, `characters`, `regiments`, `schemes`, `markers`, `routes`, `zones`, `journeys`, `markets`, `goods` | Unified FMG model setters (`assistant/operations.ts` + `edit-journal.ts`) + extracted `living.*` primitives (economy, battles, armies, rebellions, projects, stashes, chronicle) |
| **Site (`pointmap`)** | `pointmapNodes`, `pointmapRoutes`, `delve` | Node reveal/visit/status, route open/lock/hide, delve situation/progress ops |

Cross-scale scripts (e.g., a story or sector simulation that drills into a system or world) reuse `LocationRef` and `applyStageLocation` (`src/shell/story/play-choreography.ts`), with headless world-scope resolution when no camera jump is desired.

---

## 5. Composition & Chaining

> Full DSL syntax and pipeline schema: [automation-scripts-dsl.md](automation-scripts-dsl.md), [automation-scripts-schema.md](automation-scripts-schema.md).

Four first-class composition patterns cover both user workflows and Living World:

1. **Sequential Chain (`pipeline` mode `sequential`):** Ordered list of steps `[A → B → C]` running under one transaction/log, where step outputs can bind to downstream step `@input`s (e.g., *Fortify Border Burgs → Recalculate Economy → Record Chronicle*).
2. **Phased Simulation Preset (`pipeline` mode `phased`):** Named ordered phases (`calendar` → `background` → `alwaysRun` → `budgetedBeats` → `postTick`). Each phase runs enabled scripts in priority order, optionally capped by a shared budget (e.g., `beatBudget`). Users toggle, reorder, parameterize, or swap scripts inside a preset without editing code.
3. **Subroutine Call (`! call <scriptId>(arg: expr) -> $out`):** Direct parameterized invocation of any library/pinned script—usable from both automation scripts and Interactive Fiction scenes.
4. **Event Pub-Sub (`! emit <event> ...` / `@on <event> [when <expr>]`):** Loose coupling across loaded scripts. Example: a user-installed `refugee_waves` script declares `@on burg:captured` and automatically reacts whenever Living World (or a Story) transfers a burg, with zero edits to the emitting script.

---

## 6. Living World as Composable Automation Scripts

> Full decomposition, primitive list, and 14-slice migration schedule: [automation-scripts-living-migration.md](automation-scripts-living-migration.md).

`Living.tick()` (`src/model/physical/living-generator.ts:1026`) already maps cleanly onto a **5-phase built-in Simulation Preset (`living/classic`)**:

```text
Preset: living/classic  (scale: world2d | globe3d, clock: 4 seasons/year)
├── Phase 0: calendar      → living/calendar-tick
├── Phase 1: background    → living/rulers-and-fiscal, living/snapshots,
│                            living/development-diffusion, living/provinces-and-troubles,
│                            living/economy-sync, living/mobile-burgs-and-timers
├── Phase 2: always_run    → living/armies-tactical, living/rebellions, living/villain-schemes
├── Phase 3: director      → living/director-budget  (scores & budgets top N from:)
│                            living/state-agendas, living/faction-agendas,
│                            living/border-drift, living/diplomacy,
│                            living/religion-drift, living/succession
└── Phase 4: post_tick     → living/eschaton-clock, living/chronicle-and-news
```

- **Zero big-bang rewrite:** Each subsystem migrates one slice at a time behind `Living.tick()`, with `living-generator.test.ts` (171 tests) and `living-plan.test.ts` (24 tests) kept green at every commit.
- **State compatibility:** A `pack.history.living` adapter bridges existing `.map` saves into the namespaced script store until legacy monolith code is retired.
- **Cross-scale unlock:** Once the runner + Action Plan UI is generic, shipping **`living/sector-classic`** (sector empire diplomacy, megaship trade/patrols, hyperlane raids, anomaly spawns) and **`living/system-classic`** (colony growth, megastructure builds, belt mining) requires only new built-in script packs + scale primitives—zero new simulator infrastructure.

---

## 7. Phased Implementation Roadmap

| Phase | Scope | Key Modules | Exit Criteria |
|---|---|---|---|
| **1 — Tier 1 Capability Registry & Cross-Scale World Bridge** ✅ | Define unified `CapabilityRegistry` (`QueryDef`, `VerbDef`, Zod schemas, scale tags, `validate`/`describe`/`apply`); wrap existing FMG setters (`edit-journal.ts`, `assistant/operations.ts`, `story-world-bridge.ts`) plus Sector (`SectorVessel`, networks, chart) and System (`SolarSystem`, structures, polities, routes) adapters; support `commit`, `plan`, and `sandbox` sinks. | `src/types/scripting.ts`, `src/model/scripting/registry.ts`, `src/bridge/scripting/world-capabilities.ts`, `src/bridge/scripting/sector-capabilities.ts`, `src/bridge/scripting/system-capabilities.ts`, `src/bridge/scripting/site-capabilities.ts` + tests | Existing `story-world-bridge.test.ts` passes on top of the registry; unit tests verify cross-scale queries & verbs across Sector, System, World, and Site in all 3 sinks (`commit`, `plan`, `sandbox`). |
| **2 — Unified `ScriptPackage`, Library, Persistence & Headless Runner** ✅ | Generalize `StoryBundle` into `ScriptPackage` (`action \| simulation \| story \| pipeline`) with lossless `StoryBundle` adapter; build IndexedDB User Script Library (`LocalDB`), Built-in Registry, standalone `.acscript.json` import/export, `__ASTRAL_SCRIPTS_V1__:` `.map` & `SectorFileSchema.scripts` persistence (keeping legacy story loaders intact); build headless `ScriptRunner` with `@input`/`@output`, sequential `pipeline`, and `! call`. | `src/model/scripting/script-schema.ts`, `src/model/scripting/script-runner.ts`, `src/model/scripting/script-library.ts`, `src/data/scripts/builtin-scripts.ts`, `src/bridge/scripting/script-persistence.ts`, `src/services/io/script-files.ts`, `src/services/io/save.ts`, `src/services/io/load.ts`, `src/bridge/system/sector-file.ts`, `src/shell/shell-state.ts` + tests | Every existing IF test passes unchanged; user can create, save to library, export/import `.acscript.json`, and run chained headless scripts with typed inputs/outputs and Dry-Run diff. |
| **3 — DSL v2: Queries, Loops, Locals, Deterministic RNG, Events & Proposals** ✅ | Extend `if-expr.ts`, `if-parser.ts`, `if-validator.ts`, `if-eval.ts`, and `if-runtime.ts` with `@script`, `@input`, `@output`, `@on`, `@schedule`, `let`, `for ... in ...`, `query.* where ... order by ... top N`, `rng.*`, `! call`, `! emit`, `propose`, and `portable: true` static linting. Maintain lossless AST ↔ markup serialization and allow IF scenes to call automation scripts & queries. | `src/model/story/if-expr.ts`, `if-parser.ts`, `if-validator.ts`, `if-eval.ts`, `if-runtime.ts` (or promoted `src/model/scripting/dsl-*` with re-exports) + tests | Existing `if-*.test.ts` suites pass unchanged; new DSL tests verify queries, loops, deterministic RNG, event bus dispatch, Action Plan proposals, story-to-automation calls, and AST round-tripping. |
| **4 — Unified Script Studio, Chain Builder & Generic Action Plan UI** ✅ | Evolve `src/shell/story/studio-panel.ts` (under the existing **Scripting** tab) into **Script Studio** with Library Rail (Built-in / User / Pinned), standalone `.acscript.json` import/export, Quick-Run parameter modal with Dry-Run preview, **Chain / Pipeline Builder**, and a scale-agnostic **Action Plan & Simulation Transport** drawer/dialog. Preserve Play HUD & `playOnly` cartridges. | `src/shell/scripting/*` (migrated/extended from `src/shell/story/*`), `src/shell/styles/script-*.css`, `src/shell/shell-mount.ts`, `src/shell/shell-state.ts` + jsdom tests | Authors can create, edit, lint, test, chain, export, and import scripts at every scale (`Sector`, `System`, `World`); Play Mode and Story Studio workflows remain intact. |
| **5 — Living World Migration (Strangler Fig, Slices 1–14)** ✅ | Extract Living World's heavy math into registered `living.*` Tier 1 primitives; migrate all 14 Living World subsystems incrementally into the built-in `living/classic` phased script preset; wire `LivingPlanEditor` to the generic Action Plan runner; retire the 10.6k-line `living-generator.ts` orchestrator once parity is verified. | `src/model/physical/living-primitives/*`, `src/data/scripts/living/*.ts` (built-in script modules), `src/model/physical/living-generator.ts` (thin facade → retired) + existing `living-*.test.ts` | All 171+ `living-generator.test.ts` and 24 `living-plan.test.ts` characterization tests remain green at every slice; users can clone, toggle, or swap individual Living World scripts. |
| **6 — Cross-Scale Built-In Presets & Docs** ✅ | Ship starter built-in utility scripts (all scales) plus initial **`living/sector-classic`** and **`living/system-classic`** simulation presets; update wiki (`Scripting.md`, `Living-World.md`), `Save-Format.md`, and `docs/architecture/data-model.md`. | `src/data/scripts/utilities.ts`, `src/data/scripts/living/sector.ts`, `src/data/scripts/living/system.ts`, `src/shell/scripting/shell-host.ts`, `docs/wiki/*`, `docs/architecture/data-model.md` | Users can run built-in automation workflows and Living simulations across Sector, System, and World scales out of the box. |

---

## 8. Key Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Performance regression in Living World at 4× speed** | Keep per-cell/Voronoi/battle/economy algorithms in Tier 1 TS primitives; DSL loops iterate only over macro entities (states, provinces, burgs, armies, factions). Benchmark 40-season ticks in Vitest at each Phase 5 slice. |
| **Infinite loops or recursive script chains** | Enforce hard runtime execution caps (`MAX_LOOP_ITERS = 2000`, `MAX_CALL_DEPTH = 16`, `MAX_EVENT_CHAIN = 32`, `MAX_AUTO_JUMPS = 32`) with clear diagnostic errors. |
| **Non-determinism across save/reload** | Ban ambient randomness in DSL; every `rng.*` call hashes `(worldSeed, tick, scriptId, tag, entityId)`. |
| **Breaking existing IF stories or `.map` saves** | Treat `StoryBundle` v1 as a lossless subset of `ScriptPackage` v1; keep `__ASTRAL_STORY_V1__:` and `SectorFileSchema.story` loaders permanently supported alongside `__ASTRAL_SCRIPTS_V1__:`. |
| **Capability sprawl / 4th duplicate whitelist** | Make Tier 1 `CapabilityRegistry` the single source of truth; refactor `story-world-bridge.ts` immediately in Phase 1 and expose compatibility views for `edit-journal.ts` and `assistant/operations.ts`. |

---

## 9. Phase 1 completion record (done)

**Shipped:** `src/types/scripting.ts`, `src/model/scripting/registry.ts`, and `src/bridge/scripting/` (`hosts.ts`, `records.ts`, `world-capabilities.ts`, `sector-capabilities.ts`, `system-capabilities.ts`, `site-capabilities.ts`, `index.ts`) with five new test suites.

- **Registry:** `CapabilityRegistry` stores scale-tagged `QueryDef` and `VerbDef` entries, validates verb arguments with Zod, enforces scale compatibility, and runs one of three sinks: `commit` (apply), `plan` (record a `PlannedAction`-ready `CapabilityOp`), or `sandbox` (record a replayable op without touching the world). `ScriptCapabilityRun` binds a mode, scope, and optional host, and exposes `query`, `read`, `run`, `ops`, and `labels`.
- **Entity inputs:** `toEntityRef` accepts numeric ids, `"kind:id"` strings, or `{ kind, id }` objects, and pins the expected kind. Script entity kinds extend the 21 story kinds with `vessel`, `body`, `moon`, `belt`, `structure`, `systemPolity`, `systemCulture`, `systemRoute`, `portal`, and `scheme`.
- **World adapter:** 14 pack queries (`states`, `provinces`, `burgs`, `cultures`, `religions`, `factions`, `markers`, `routes`, `zones`, `journeys`, `markets`, `regiments`, `characters`, `goods`) plus eleven world verbs covering burg rename/population/building/ownership, state rename/diplomacy, faction influence, marker and journey visibility, regiment movement, and character updates (journaled wherever a journal model exists). `readField` handles `state.diplomacy.state:N`, `burg.pop`, and `marker.revealed` aliases.
- **Sector adapter:** `systems`, `empires`, `sectors`, `hyperlanes`, `anomalies`, `fleets`, `networks`, and `vessels` queries; vessel create/update/remove/dock/undock/plotCourse/advance verbs through a `ScriptBridgeHost.sector` seam (the shell's `listSectorVessels` / `addSectorVessel` / `updateSectorVessel` / `removeSectorVessel` methods satisfy it in Phase 2).
- **System adapter:** `bodies`, `planets`, `moons`, `belts`, `structures`, `systemPolities`, `systemCultures`, `systemRoutes`, and `portals` queries; structure rename/status/notes/remove verbs through a `ScriptBridgeHost.system` seam (the shell's active `SystemModel` and `updateSystemStructure` / `removeSystemStructure` satisfy it in Phase 2).
- **Site adapter:** `pointmapNodes` and `pointmapRoutes` queries plus node reveal/hide/visit and route-status verbs, scoped by `scope.markerId` or a marker `scopeRef`.
- **Story bridge:** `applyStoryWorldDeltaOp` now maps journal and story ops onto capability verbs, keeps the author's `editJournal` clean via `editJournal.suspend`, and retains generic journal replay as the fallback for models without a registered verb.

**Verification:** `npx tsc --noEmit` clean; Biome clean on the touched files; `npx vitest run src/model/scripting src/bridge/scripting src/bridge/story-world-bridge.test.ts` → 6 files / 23 tests green. The existing `story-world-bridge.test.ts` keeps passing on the registry path.

**Not yet wired:** the shell does not supply `ScriptBridgeHost` yet; Sector/System verbs return a clear "not attached" validation error until the Script Studio integration adds the adapter. No DSL or UI changes shipped in this phase.

---

## 10. Phase 2 completion record (done)

**Shipped:** `src/model/scripting/script-schema.ts`, `script-runner.ts`, `script-library.ts`, `src/data/scripts/builtin-scripts.ts`, `src/bridge/scripting/script-persistence.ts`, and `src/services/io/script-files.ts`, plus `.map` / `.sector.gz` integration and five new test suites.

- **`ScriptPackage` schema:** `action`, `simulation`, `story`, and `pipeline` kinds share one Zod-validated package shape with `meta` (id, title, version, kind, scopes, portable, tags, builtin, content hash), typed `inputs` / `outputs` / `stores`, modules (`source`, story `ast`, or headless `program`), a sequential/phased `pipeline`, and optional story clock/declarations. `sealScriptPackage` fills in the deterministic FNV content hash.
- **Story compatibility:** `scriptPackageFromStory` and `storyBundleFromScript` round-trip every existing `StoryBundle` field and keep its original `contentHash`; all IF tests still pass unchanged.
- **Headless runner:** `ScriptRunner` validates typed inputs (required, type, min/max, choices), resolves `fromInput` / `fromOutput` / `fromStore` bindings, runs `verb`, `call`, `set`, and `if` steps, follows sequential and flattened phased pipelines, enforces `MAX_CALL_DEPTH` and recursive-call guards, and returns outputs, ops, labels, child calls, errors and timing. `preview()` runs the same program through the `sandbox` sink and `scriptPreviewRows()` flattens the Dry-Run diff.
- **Built-in registry:** `builtin/fortify-burg` demonstrates a typed action verb; `builtin/fortify-frontier` demonstrates a sequential pipeline calling it.
- **User library:** `ScriptLibrary` lists builtins, stores user packages in `LocalDB` under `astral-scripts:library`, handles save/overwrite/remove, ignores malformed entries, and provides the synchronous resolver the runner needs.
- **Sharing:** `.acscript.json` packs carry `format`, `schemaVersion`, `exportedAt`, `entryId`, and packages. Export bundles the entry plus every resolvable non-builtin dependency; import skips builtins, supports overwrite/skip, and reports imported/overwritten/skipped ids.
- **Persistence:** `__ASTRAL_SCRIPTS_V1__:` records round-trip through `.map` save/load next to the legacy story trailer, `SectorFileSchema` gained optional `scripts`, and `AstralShellController` now holds `scriptWorkspace`, persists it in sector exports, and registers a script persistence provider. Legacy story-only maps still load through the story provider; `scriptWorkspaceFromStory` wraps a story as a workspace when migration needs it.
- **Save/load order:** astral envelope → story trailer → scripts record, so old files parse exactly as before.

**Verification:** `npx tsc --noEmit` clean; Biome clean on touched files; targeted suites (schema, runner, library, script files, persistence, story persistence/bridge, sector file, shell state) → 13 files / 56 tests green; full unit suite **433 files / 5,191 tests passed**.

---

## 11. Phase 3 completion record (done)

**Shipped:** `src/model/story/if-expr.ts`, `if-eval.ts`, `if-parser.ts`, `if-runtime.ts`, `if-validator.ts`, `src/types/story.ts`, `src/bridge/story-world-bridge.ts`, and `src/model/story/if-dsl.test.ts`.

- **Expressions:** query expressions (`query.collection where ... order by ... asc|desc top N`), `$local` paths, `null`, builtins (`count`, `exists`, `first`, `last`, `sum`, `avg`, `min`, `max`, `clamp`, `floor`, `round`, `abs`, `contains`), and `rng.float/chance/int/pick/weighted`. Queries work both at the top level and inside builtin arguments.
- **AST & parser:** `@script` metadata (id, kind, scopes, portable), typed `@input` / `@output` / `@store` declarations (`boolean`, `number`, `string`, `entity`, with `?`, defaults, labels, min/max and choices), `@run` / `@on` / `@plan` / `@schedule` handlers, `let`, `for`, `propose`, `! break` / `! continue`, `! call script(args) -> $out`, `! emit event key:value`, `! set output.*` / `set store.*`, and `! <living|sector|system|site>.<verb>` capability effects. Dynamic `world.*` effects become generic capability calls.
- **Lossless round-trip:** `serializeChapterAst` emits all new headers, declarations, handlers, blocks, expressions and effects, and the new DSL test re-parses its own output byte-for-byte.
- **Runtime:** scoped locals (`let`, loop items, payload, inputs), query reads, builtin evaluation, deterministic seeded `rng.*`, `@run` handler execution via `runHandler`, internal `! emit` → `@on` dispatch with a 32-event chain guard, `propose` collection through `host.onPropose`, `! call` through `host.runScript`, `! <capability>` through `host.runCapability`, and `output.*` collection. Story scenes share the same blocks, so scenes can run queries, loops, calls and proposals.
- **Validator:** new `PORTABLE_HARDCODED_ENTITY`, `UNBOUND_LOCAL`, `LOOP_CONTROL_OUTSIDE_LOOP`, `PROPOSE_IN_DIRECT_SCRIPT`, `UNKNOWN_CAPABILITY` and `UNKNOWN_CALL_TARGET` checks, with optional `hasCapability` / `hasScript` lookup hooks.
- **Bridge seam:** `StoryWorldHostOptions` now passes through `query`, `runCapability`, `runScript`, `emit` and `onPropose` for the app/UI layer.

**Verification:** `npx tsc --noEmit` clean; Biome clean on touched files; story suites **36 files / 311 tests** green (existing IF suites unchanged, plus 7 DSL tests); full unit suite **434 files / 5,198 tests passed**.

**Deliberately deferred:** `@schedule` is parsed and stored but has no clock driver yet; capability calls were positional in Phase 3 and got their registry-schema adapter in Phase 4; proposal budgeting/standby rows remain in the Phase 5 Living World migration; Script Studio visual editing landed in Phase 4.

---

## 12. Phase 4 completion record (done)

**Shipped:** `src/shell/scripting/script-studio.ts`, `src/shell/scripting/script-studio-helpers.ts`, `src/shell/styles/script-studio.css`, `src/shell/scripting/script-studio.test.ts`, a **Scripts** entry in Story Studio, and shell-mount/state wiring.

- **Entry & preservation:** the existing Scripting tab still opens Story Studio (all existing Story Studio/Play HUD tests pass). Its header now has a **Scripts** button that opens Script Studio; Script Studio has a **Story Studio** button back. Play Mode and `playOnly` locking are unchanged.
- **Library rail:** Pinned-to-Map, User Library and Built-in groups with filtering; **+ Action**, **+ Simulation**, **+ Chain**, **Import**, and per-script selection. Built-ins are read-only and cloneable.
- **Authoring:** DSL editor with live parser/validator diagnostics, clickable diagnostic lines, jump-to-line, typed input fields from `@input`, and portable/scope metadata in Setup.
- **Quick Run:** `Dry Run` runs capabilities through the `sandbox` sink; `Run` commits; `Plan` runs `@plan` and displays proposal rows with score/reason plus **Resolve Plan**. DSL modules run through `StoryRuntime.runHandler`; program/pipeline packages run through `ScriptRunner`.
- **Chain Builder:** sequential pipeline steps can be added from the library, enabled/disabled, reordered and removed; phased pipelines render read-only until Phase 5 transport.
- **Share:** `.acscript.json` export bundles dependencies; import reads a pack into the user library; Pin/Unpin writes the active package into the map/sector `scriptWorkspace`.
- **Runtime seam:** added `queryCapability` and `runPositionalCapability` in `src/bridge/scripting/index.ts`, mapping DSL positional capability args onto registry schema keys in declaration order. The Studio host wires queries, capability runs, child script calls, event emission and proposal collection through `createStoryWorldHost`.
- **Diagnostics:** Script Studio uses the new `validateScriptModule` export from `if-validator`, so locals, loop control, portability, capabilities and call targets are checked live.

**Verification:** `npx tsc --noEmit` clean; Biome clean on touched files; Script Studio/shell suites **3 files / 30 tests** green; full unit suite **435 files / 5,199 tests passed**.

**Deliberately deferred:** per-row pause/edit/reorder and simulation transport belong to the Phase 5 Living World runner; phased pipeline editing is read-only; Script Studio does not yet have the Story Studio autocomplete popover; visual node editing remains a later follow-up.

---

## 13. Phase 5 completion record (done)

The Living World tick now runs through the script preset described in [automation-scripts-living-migration.md](automation-scripts-living-migration.md). The default `living/classic` preset preserves the old order exactly; phases can be toggled from Script Studio and applied to the live simulation, and `Living.getActionPlan()` exposes the season's rows in the generic Action Plan shape. The 204 Living World characterization tests remain the parity gate. See the parent plan for the full record.

**Shipped:** `src/model/physical/living-primitives/preset.ts`, `action-plan.ts`, `living-capabilities.ts`, `src/data/scripts/living/classic.ts`, and the preset/ui wiring in `living-generator.ts`, `living-plan-editor.ts`, `script-studio.ts`, and `shell-mount.ts`.

- **Preset orchestration:** `Living.tick()` no longer runs a hard-coded sequence. It loops the active `LivingPreset`; the classic preset exposes **20 named phases** in the original order: calendar, background sync/spring/factions/development/provinces/trouble/subversion/economy/stash/diplomacy/armies/mobile/timers, rebellions, schemes, notable beats, trouble sync, eschaton and next-season planning.
- **Phase execution:** `Living.runPresetStep(stepId)` runs one phase, preserves the background context (`fiscalChangedStates`, ready projects/constructions) between steps, and is safe to call from scripts. `getPreset` / `setPreset` / `resetPreset` let a session swap or toggle phases.
- **Capabilities:** `registerLivingCapabilities` exposes every phase as `living.phase.<id>` (for example `living.phase.background.armies`) in the app-wide registry, so any script or Script Studio chain can run Living World phases.
- **Built-in script pack:** `living/classic` is a four-phase built-in pipeline (Calendar, Background Sync, Active Operations, Post-Tick) over 20 phase packages. Script Studio lists it, allows phased step toggles (auto-forking a built-in into the user library), and **Apply to Living World** writes the toggled preset to the running simulation.
- **Living editor entry:** the Action Plan editor footer now has a **Scripts** button that opens Script Studio on `living/classic` via the `astral:open-script-studio` event.
- **Generic Action Plan adapter:** `Living.getActionPlan()` and `toLivingActionPlanRow` project `PlannedRow[]` into stable generic rows (actor kind/id, action, target, score, reason, origin, pause/status, editable).
- **Parity:** existing Living World tests pass unchanged because the default preset mirrors the old tick order and context exactly.

**Verification:** `npx tsc --noEmit` clean; Biome clean on touched files; physical-model suites **29 files / 613 tests** green (including 204 Living World characterization tests); full unit suite **438 files / 5,208 tests passed**.

**Deliberately deferred:** the heavy math still lives inside `living-generator.ts` behind the phase facade; splitting those functions into per-subsystem files is now an optional cleanup rather than a behavior change. Per-row Action Plan editing stays in `LivingPlanEditor` until the generic runner grows the same pause/edit/promote controls.

---

## 14. Phase 6 completion record (done)

**Shipped:** `src/data/scripts/utilities.ts`, `src/data/scripts/living/sector.ts`, `src/data/scripts/living/system.ts`, `src/shell/scripting/shell-host.ts`, sector/system capabilities (`advanceAll`, `revealAll`, `activateAll`), and the documentation set.

- **Cross-scale utilities:** built-in actions now cover every scale — `builtin/reveal-marker` (World), `builtin/plot-course`, `builtin/advance-transits`, `builtin/reveal-anomalies` (Sector), `builtin/activate-structure`, `builtin/commission-structures` (System) and `builtin/visit-site-node` (Site), plus the original fortify examples.
- **Starter Living presets:** `living/sector-classic` advances megaship transits and reveals anomalies; `living/system-classic` commissions structures under construction. Both are ordinary built-in chains that can be cloned, extended, exported or run from Script Studio.
- **Shell host seam:** `createShellScriptHost` adapts `AstralShellController` sector vessels and the active `SystemModel` to `ScriptBridgeHost`. Script Studio passes it to both `ScriptRunner` and DSL capability execution, so Sector/System utilities and presets actually run against the open chart/system.
- **Entry flow:** the Scripting tab now opens Script Studio directly; **Story Studio** is one click away in its header, and the existing Story Studio/Play Mode workflows remain intact.
- **Wiki:** `docs/wiki/Interactive-Fiction.md` became `docs/wiki/Scripting.md` — a full user-facing guide covering opening Script Studio, script kinds, declarations, handlers, queries, locals/loops, RNG, capabilities, calls, events, Action Plans, interactive fiction, built-in scripts, sharing, diagnostics and a directive reference. `Home.md`, `Save-Format.md`, `Living-World.md` and `docs/architecture/data-model.md` were updated to the new scripting model. A short `Interactive-Fiction.md` redirect keeps old links working.
- **Scale coverage:** the same built-in catalog now demonstrates World, Sector, System and Site scripts, and the Living presets give Sector/System their first runnable seasonal chains.

**Verification:** `npx tsc --noEmit` clean; Biome clean on touched files; built-in/capability/Studio suites **10 files / 58 tests** green; full unit suite **439 files / 5,213 tests passed**.

**Follow-up (not blocking):** the Sector/System Living presets are deliberately starter chains (transits/anomalies, structure commissioning), not full economies; the phase framework is ready for deeper sector/system primitives later.

---

## 15. Capability call fixes (2026-12-14)

The DSL's `world.*` effects had drifted from the registry: a call whose arguments were all literals was parsed as a story-era effect and dropped unless it was one of the seven legacy names, and a record from a query or a `for` loop was not accepted where a verb expects an entity. Fixed in `d01fea65`:

- A `world.*` call outside `LEGACY_WORLD_EFFECTS` now runs as a capability whether its arguments are literals or variables; an unregistered verb is an `UNKNOWN_CAPABILITY` diagnostic and fails the run.
- Query records and loop items are passed to verbs and `! call` as the id the verb addresses, so `$b` works where `$b.i` was required. A bare entity token such as `marker:19` evaluates to its reference, and references compare by kind and id.
- Records read the documented aliases (`pop`, `revealed`, `diplomacy.state:N`) as `it` or as a loop item, and a record that already reads as a reference, like a planet, falls back to its own fields.
- Script Studio wires `hasCapability` and `hasScript`, so unknown capabilities and call targets are reported live; outputs show structured values as JSON.
- Story-era effects keep their replay log; `LEGACY_WORLD_EFFECTS` is the one list the validator and the bridge test read.

**Verification:** `tsc` clean; full unit suite **457 files / 5,455 tests** green; lint clean.

**Still open:** Play Mode's host wires neither queries nor capabilities (`src/shell/story/play-session.ts:334`), so a story's automation calls are skipped there; `@schedule` still has no clock driver. Both are separate slices.
