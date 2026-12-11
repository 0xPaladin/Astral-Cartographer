# Plan — Interactive Fiction Authoring & Play Engine

**Created:** 2026-12-08  
**Updated:** 2026-12-09  
**Status:** Phases 1–4 shipped (schema/parser/validator, runtime/clock/POV/delta engine, Play Mode HUD/Story Dock/choreography, Story Studio authoring workspace, Playtest Debug Strip, and `.map`/`.sector.gz` persistence); Phase 5 (Visual Editor Parity) planned  
**Sub-Specs:** [interactive-fiction-markup.md](interactive-fiction-markup.md), [interactive-fiction-schema.md](interactive-fiction-schema.md), [interactive-fiction-ui.md](interactive-fiction-ui.md)  
**Companions:** [sector-focus-redesign.md](sector-focus-redesign.md), [sector-persistence.md](sector-persistence.md), [characters.md](characters.md), [Save-Format.md](../wiki/Save-Format.md)

---

## 1. Executive Summary

Turn **Astral Cartographer** (and standalone FMG worlds) into a **playable interactive-novel stage and authoring studio** packed directly inside `.map` and `.sector.gz` files.

An author writes a multi-chapter story in a structured **markup-first script** bound directly to the map's entities, characters, layers, and scales. Anyone opening the resulting cartridge can experience it as a hybrid **choice-driven and map-driven** interactive novel across all four Astral Cartographer scales (`Sector ▸ System ▸ World ▸ Site`), with scenes that bounce between POV characters, choreograph camera moves, read and mutate live world state, advance an author-controlled story clock, and optionally lock the file into **Play Mode Only**.

### Locked-In Design Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **Hybrid Navigation** | Scenes advance both via narrative choice links and by clicking eligible pins/locations on the map during free-roam beats. Both feed one trigger/transition evaluator. |
| 2 | **Cross-Scale From Day One** | Scenes target any scale (`sector`, `system`, `world2d`, `globe3d`, `pointmap`) via a unified `LocationRef`, preserving world state across jumps. |
| 3 | **Narrative + Live Simulation Mutations** | Scenes read and mutate both story state (flags, clocks, inventory) and live FMG world state (diplomacy, burg ownership, markers, journeys, characters) via validated setters. |
| 4 | **Markup-First With Visual Parity** | Authors write modular plain-text chapters compiled to a typed AST designed so a future node-graph/card editor can round-trip the same AST cleanly. |
| 5 | **Modular Chapters / Files** | Stories organize into ordered chapter modules sharing one manifest, clock, cast, and global variable namespace. |
| 6 | **Author-Controlled Story Clock (No Living World Dependency)** | `Living World` stays independent/disabled during authored stories; time advances strictly via explicit story `ticks` and author-configured triggers/countdowns. |
| 7 | **Multi-POV Interactive Novel** | `activePov` dynamically tracks any character in `pack.history.figures`, carrying their location, `HeroSheet` stats/inventory, relations, and optional per-POV map knowledge. |
| 8 | **Play-Mode Lock** | Authors can export a locked cartridge (`playOnly`) that boots straight into Play Mode and hides all GM/studio editors and spoilers. |
| 9 | **Cartridge vs. Savegame Separation** | Shared `.map`/`.sector.gz` files remain immutable cartridges; player progress and world mutations persist separately as runtime deltas. |

### What This Plan Does Not Do

- Does not couple story pacing to `Living World`'s autonomous seasonal simulation (`pack.history.living`).
- Does not embed arbitrary executable JavaScript in story scripts (expressions stay within a small, deterministic, serializable AST).
- Does not ship the visual node-graph editor in v1 (though the AST and markup grammar are strictly designed for lossless round-tripping in a follow-up).
- Does not alter vanilla FMG's positional `.map` slots below existing records without preserving backwards compatibility.

---

## 2. Core Mental Model: "Cartridge + Runtime Delta"

A story-enabled `.map` or `.sector.gz` acts as an **immutable world cartridge**. Playing a story must never corrupt the author's master file or leak state between playthroughs.

```text
Authored Cartridge (.map / .sector.gz)
  ├── World / Sector Base (recipes, pinned chunks, chart, figures, pointmaps)
  └── StoryBundle (manifest + chapters + lock settings)
          │
          ▼  (loaded into Play Runtime)
StoryRuntimeSession (saved separately in IndexedDB / .play.json)
  ├── Story State (currentScene, activePov, tick, clocks, vars, visited, log)
  └── Per-World Runtime Deltas (edit-journal operations keyed by world scope)
```

1. **Global Story State** lives above individual maps so jumping from Planet A → Sector → Planet B preserves `tick`, `activePov`, `vars`, clocks, and character overrides.
2. **Per-World Mutations** execute through FMG's validated model setters (mirroring `src/bridge/edit-journal.ts` and `src/controllers/assistant/operations.ts`) and append to a per-world runtime delta log (`"sector"` or `${systemKey}/${bodyId}`).
3. **Cross-Scale Re-entry:** Returning to a previously mutated world unpacks or rebuilds the cartridge world and replays its runtime delta log automatically, keeping every border change, revealed marker, or shifted regiment intact.

---

## 3. Story Bundle & Modular Chapter Model

A `StoryBundle` holds:

- **`meta`:** `id`, `title`, `author`, `version`, `blurb`, `coverStage` (`LocationRef`), `entryScene`, `playOnly` (`boolean`), `stripSourceOnPublish` (`boolean`, optional AST-only export).
- **`clock`:** Unit definition (`unitSingular`, `unitPlural`, `startTick`, `ticksPerCycle?`, `phases?: string[]`, `format?: string`) plus optional author-configured `travelCosts` (e.g., hyperlane jump or `pack.journeys` segment cost).
- **`declarations`:** Typed initial `vars`, named `clocks` (`{ id, label, max, initial, visible }`), and `cast` config (which `pack.history.figures` ids are playable POVs and whether per-POV fog-of-war is active).
- **`chapters`:** Ordered array of chapter modules:
  - `{ id, title, defaultPov?, source, ast? }`
  - Scenes are addressable by unique `sceneId` or qualified `chapterId.sceneId` (`-> 02_vance.fleet_briefing`).

---

## 4. Markup-First Grammar & Visual-Editor AST Parity

> Full grammar, AST types, and linter rules: [interactive-fiction-markup.md](interactive-fiction-markup.md).

To guarantee that a future visual node/form editor can open any script without losing data or rewriting prose, the markup avoids free-form imperative code. Every construct compiles cleanly to typed AST nodes (`SceneNode`, `StageDirective`, `TriggerRule`, `BeatNode`, `ChoiceNode`, `ConditionExpr`, `EffectOp`).

### Proposed Syntax Sketch

```text
=== kessel_arrival ===
@pov char:14
@stage system systemBurgId:12 bodyId:"planet-2" layers:[orbits,labels]
@trigger arrival system:12 when tick >= 4 & !flag.kessel_warned

@speaker char:14 (tense)
The relay beacon above [[planet:planet-2]] blinks red against the dust sheet.
[[burg:7|Port Haven]] has gone dark on all civilian bands.

? hero.actions.sensors >= d8
  A faint transponder echo pulses behind the inner moon.
  ! reveal marker:19 for pov
-
  Static drowns the short-range array.

* [Burn for Port Haven] -> port_haven_docking
  ! tick +2
  ! journey.advance "Exodus" segment:2
* ?pov.inventory has "Imperial Cipher" [Broadcast override codes] -> secret_berth
* ?tick < 10 [Hold orbit and scan the wreckage] -> @roam
```

### Core Directives

| Directive | Role | Maps to Visual Editor Widget |
|---|---|---|
| `=== id ===` | Declares a scene beat | Graph node card |
| `@pov <figureRef>` | Switches `activePov` to a `pack.history.figures` entry | POV dropdown on node header |
| `@stage <LocationRef>` | Sets scale, target entity/coords, zoom, and visible `Layers` | "Captured Stage" badge + thumbnail |
| `@trigger <kind> <target> [when <expr>]` | Registers map-click, arrival, or tick trigger | Trigger rule row on node |
| `@speaker <figureRef> [(mood)]` | Sets speaker card (portrait, culture/faction, tone) | Dialogue block header |
| `[[kind:id\|fallback]]` | Live entity reference; pulses on map hover | Inline entity chip |
| `? <ConditionExpr>` / `-` | Conditional prose or effect block | Condition branch wrapper |
| `* [?cond] [label] -> target` | Player choice (target may be `sceneId`, `chapter.sceneId`, or `@roam`) | Outgoing wire + choice row |
| `! <EffectOp>` | Narrative, clock, POV, visual, or world mutation | Effect action row |
| `@roam` | Exits dialogue into map-driven exploration with active triggers lit | Terminal "Open Map" state |

---

## 5. Cross-Scale Stage & Hybrid Navigation

### 5.1 Unified `LocationRef`

All `@stage` directives, `@trigger` bindings, and character locations use one scale-aware address:

- **Sector (`"sector"`):** `{ scale: "sector", target?: EntityRef | [x, y], zoom?, layers? }`
- **System (`"system"`):** `{ scale: "system", systemBurgId, bodyId?, focus? }`
- **World (`"world2d" | "globe3d"`):** `{ scale, systemBurgId?, bodyId?, target?: EntityRef | cell | [lat, lon], zoom?, layers? }`
- **Site (`"pointmap"`):** `{ scale: "pointmap", ...worldContext, markerId, nodeId? }`

Standalone single-world `.map` stories omit `systemBurgId` / `bodyId` and operate across `world2d`, `globe3d`, and `pointmap`.

### 5.2 Hybrid Flow (`Directed` ↔ `@roam`)

- **Directed Beats:** Choices advance scenes directly. If a choice moves across scales (e.g., `sector` → `system` → `globe3d` → `world2d`), the runtime executes the scale transition via `AstralShellController` (`src/shell/shell-state.ts`) and zooms cleanly to the target before presenting prose.
- **Map-Driven Beats (`@roam`):**
  - The Story Dock minimizes into a compact **Lead / Objective Bar** showing current goals, active POV, and clock readout.
  - Locations with satisfied `@trigger` conditions pulse gently on the active view (using transient overlays in `src/renderers/overlays/`).
  - If active leads exist at *other* scales, subtle badges appear on the `Sector ▸ System ▸ World` scale bar (e.g., *"2 leads in Kessel System"*), guiding the player where to zoom.
  - Clicking a pulsing star, burg, anomaly, or `pointmap` node runs the highest-priority matching `@trigger` scene.

---

## 6. Author-Controlled Story Clock (`Ticks`)

Because `Living World` simulation does not run autonomously in story cartridges, the **Story Clock** gives authors exact control over pacing and deadlines:

1. **Explicit Advancement:** Only `! tick +N`, `! tick set N`, or author-opted transit costs (`@travel_cost`) change `tick`.
2. **Named Phases & Calendar Display:** `phases` (e.g., `Dawn / Noon / Dusk / Night`) and unit formatting turn integer ticks into readable narrative time in the HUD.
3. **Progress Clocks:** Independent `0..max` segmented clocks (`! clock.<id> +1`) track suspicion, reactor heat, or faction pressure.
4. **Tick Triggers:**
   - **Interrupt / Scheduled Scenes:** After any `! tick` mutation, the engine evaluates global `@trigger tick ...` rules (e.g., `tick >= 12` or `clock.alert == 4`) and fires matching world events cleanly—before handing control back to the player.
   - **Time-Gated Availability:** Choices and map triggers can test `tick` or `clock.phase` to model curfews, arrival windows, or expiring leads.

---

## 7. Multi-POV System & Character Integration

The story engine binds directly to `pack.history.figures` (and `Characters` in `src/model/society/characters.ts`):

- **POV Switching (`@pov` + Optional Player Switcher):**
  - Scripts can switch `activePov` per scene, or enable an optional **POV Switcher Strip** in the Story Dock during ensemble chapters so players can hop between unlocked characters.
  - Switching POV optionally triggers `@stage follow_pov`, flying across Sector/System/World to that character's current `LocationRef`.
- **Per-Character State:**
  - `HeroSheet` checks (`attributes`, `actions` dice `d4–d12`, `abilities`, `inventory`, `condition.resolve/stamina/injuries`) evaluate against the active POV character.
  - Character positions (`cell` + cross-scale `LocationRef`), relationships (`relations`), and personal inventory persist across POV switches.
- **Per-POV Map Knowledge (Optional):**
  - Visibility of hidden markers, `pointmap` nodes/routes, and codex entries can be scoped `for pov` or `for all`, letting characters hold asymmetric information until they share it.

---

## 8. Live World Mutations & Safety Boundaries

Scenes read and mutate live FMG world state through a curated whitelist of deterministic operations (parallel to `src/controllers/assistant/operations.ts` and `src/bridge/edit-journal.ts`):

- **Allowed Reads:** `states` (diplomacy, treasury, form), `burgs` (owner, population, installations, realm flags), `factions` (influence, allegiance, relations), `markers` (existence, delve status, `pointmap` node/route state), `journeys`, `figures` (`HeroSheet`, location, relations), `cultures`, `religions`, `cells` (biome, development, owner).
- **Allowed Mutations (`! world.*`):**
  - **Political & Military:** Flip burg ownership, update state diplomacy (`Ally`, `Enemy`, etc.), adjust faction influence, relocate/spawn regiments.
  - **Cartographic & Site:** Reveal/hide markers or zones, unlock/reveal `marker.pointmap` nodes and routes, create or advance `pack.journeys` segments, move `pack.history.figures`.
  - **Presentation:** Override layer visibility (`Layers`) or apply temporary map highlights.
- **Spoiler & GM Protection:** In Play Mode, raw GM `note` tooltips, full map-editor dialogs, and unrevealed markers/pointmap nodes are suppressed unless explicitly surfaced through story prose or codex entries.

---

## 9. UI Architecture (`src/shell/` & Play Mode)

> Full layout, mode matrix, and component specs: [interactive-fiction-ui.md](interactive-fiction-ui.md).

All UI components follow `src/shell/AGENTS.md` (`.astral-*` BEM CSS components, `--ac-*` tokens in `src/shell/styles/tokens.css`, no `src/shell/` imports into `model/`).

### 9.1 Story Studio (Authoring Workspace)
Added as a dedicated **Story** workspace inside the `Editors` tab / drawer (keeping the map canvas live beside it):
- **Chapter Tree & Manifest Panel:** Add/reorder chapters, configure Story Clock units, declare `vars`/clocks, and designate POV cast from `pack.history.figures`.
- **Markup Editor Pane:** Syntax-highlighted editor with `@` / `[[` entity autocomplete (`burgs`, `stars`, `figures`, `factions`, `markers`) and live AST/reference linter (flags broken scene targets, unknown vars, or missing map IDs).
- **Map-Assist Toolbar:**
  - **Capture Stage:** Reads current scale (`sector` / `system` / `globe3d` / `world2d` / `pointmap`), camera zoom/center, and active `Layers`, inserting `@stage ...` at the cursor.
  - **Pick on Map:** Eyedropper mode for clicking any entity on the live map/orrery/pointmap to insert its reference or `@trigger`.
- **Playtest & Debug Strip:** "Play from Here" button on any scene plus a collapsible state inspector (live `tick`, clocks, `vars`, `activePov`, and condition pass/fail badges).

### 9.2 Play Mode & "Play Mode Only" Lock
- **Runtime Shell:** Toggleable via **Play** in Studio mode, or booted automatically on load when `story.meta.playOnly === true`.
- **Locked Cartridge Enforcement (`playOnly`):**
  - Extends the `viewOnly` pattern in `Save-Format.md`: hides `Create`, `Editors`, `Scripting`, and raw GM notes/inspectors, presenting a clean **Title / Cover Card** over `coverStage` (*New Story*, *Continue*, *Import `.play.json`*).
  - Optional **"Publish Compiled Cartridge"** export strips raw chapter script comments/drafts and packs only compiled AST JSON + `playOnly: true`.
- **Player HUD:**
  - **Story Dock:** Dark-glass narrative card showing POV badge, location breadcrumb, Clock/Progress pips, speaker portrait, prose with interactive map-link hover pulses, and choice buttons (with stat-check odds/dice indicators).
  - **Player Modals:** *POV / Cast Sheet*, *Codex & Travel Log*, and *Save / Load / Restart*.

---

## 10. Serialization & Packaging

> Full `StoryBundle`, packaging, and `.play.json` contracts: [interactive-fiction-schema.md](interactive-fiction-schema.md).

### 10.1 Single-World `.map`
- Stored inside a dedicated **story payload** in the `.map` container:
  - For Astral/Orogen worlds: inside the `__ASTRAL_OROGEN_V1__:` envelope so Orogen/skin recipes and determinism remain intact.
  - For standalone 2D FMG maps: an optional self-delimiting `__ASTRAL_STORY_V1__:` trailer (never renumbering existing positional records, keeping `auto-update.ts` and legacy loads intact per `Save-Format.md`).

### 10.2 Multi-World `.sector.gz`
- Stored as an optional top-level `story: StoryBundle` field in `SectorFileSchema` (`src/bridge/system/sector-file.ts`), alongside `chart`, `systems`, and `worlds`.
- **Export Dependency Audit:** Before exporting a story `.sector.gz`, the packager scans all `@stage` and `@trigger` `LocationRef`s across all chapters and flags any referenced system/world that has unpinned or unsaved edits so the author never ships a broken location.

### 10.3 Player Save Files (`.play.json`)
- Stored automatically in IndexedDB keyed by `storyId` + `mapId`, and exportable/importable as a lightweight `.play.json` containing `{ storyId, storyVersion, currentScene, activePov, tick, clocks, vars, povStates, worldDeltas, log }`.

---

## 11. Suggested Phased Implementation Roadmap

1. **Phase 1 — Story Schema, Markup Parser & Validation Linter (`src/model/story/`, `src/types/story.ts`) — shipped**
   - Defined `StoryBundle`, `LocationRef`, `StoryClockConfig`, `ConditionExpr`, `EffectOp`, `PlaySave`, and AST types (`src/types/story.ts`, `src/model/story/if-schema.ts`).
   - Implemented zero-dependency expression/markup parser, AST serializer (`src/model/story/if-expr.ts`, `src/model/story/if-parser.ts`), cross-chapter linker, and reference validator (`src/model/story/if-validator.ts`) with unit tests (`if-schema.test.ts`, `if-parser.test.ts`, `if-validator.test.ts`).
2. **Phase 2 — Story Runtime, Clock & World Delta Engine (`src/model/story/` + `src/bridge/`) — shipped**
   - Implemented pure expression evaluator, clock phase/template formatter, and inline entity interpolation (`src/model/story/if-eval.ts`).
   - Implemented `StoryRuntime` (`src/model/story/if-runtime.ts`) for scene/choice execution, `tick` & progress-clock trigger dispatch, `HeroSheet` `actionCheck` roll integration, multi-POV overlays/fog, `@roam` trigger queries, and `.play.json` save/restore.
   - Implemented `src/bridge/story-world-bridge.ts` (`createPackWorldLookup`, `createStoryWorldHost`, `applyStoryWorldDeltaOp`, `replayStoryWorldDeltas`, `syncStoryWorldDeltas`) keeping player mutations isolated from the author's `editJournal` across scale transitions, with unit tests (`if-eval.test.ts`, `if-runtime.test.ts`, `story-world-bridge.test.ts`).
3. **Phase 3 — Play Mode HUD & Cross-Scale Choreography (`src/shell/` + `src/ui/map/`) — shipped**
   - Implemented `.play.json` IndexedDB autosaves/slots and file import/export (`src/services/io/play-saves.ts`).
   - Implemented transient trigger rings & entity pulse overlays (`src/renderers/overlays/story-triggers.ts`) and map entity click interception & `playOnly` locks (`src/ui/map/story-navigation.ts`, `src/ui/map/viewbox-events.ts`).
   - Implemented `StoryPlayController` and cross-scale stage choreography (`src/shell/story/play-session.ts`, `src/shell/story/play-choreography.ts`) integrated with `AstralShellController` (`src/shell/shell-state.ts`, `src/shell/shell-mount.ts`).
   - Built Cover Card, Top Story Clock & progress-clock HUD, Story Dock with POV switcher strip, speaker cards, `[[entity]]` hover/focus, `@check` roll banners, `@roam` Explore Bar, cross-scale lead badges on scalebar, and Cast/Codex/Saves modals (`src/shell/story/play-hud.ts`, `src/shell/styles/story-hud.css`, `src/shell/styles/story-dock.css`), with tests (`play-saves.test.ts`, `story-navigation.test.ts`, `play-session.test.ts`, `play-hud.test.ts`).
4. **Phase 4 — Story Studio Authoring Workspace & Persistence (`src/shell/` + `src/services/io/`) — shipped**
   - Implemented `__ASTRAL_STORY_V1__:` `.map` persistence provider and `.sector.gz` `story` bundling + `compileStoryBundleForExport` (`playOnly` / `compiledOnly` AST stripping) and `auditStoryBundleDependencies` (`src/bridge/story-persistence.ts`, `src/bridge/system/sector-file.ts`, `src/services/io/save.ts`, `src/services/io/load.ts`, `src/shell/shell-state.ts`).
   - Added interactive Playtest Debug Strip (`tick` / progress-clock nudge, `vars` overrides, runtime delta count, Reset, Back to Studio) to `StoryRuntime`, `StoryPlayController`, and `play-hud.ts`.
   - Built Story Studio drawer (`Write`, `Setup`, `Outline`, `Publish`) with Chapter Rail, `@`/`[[`/`var.`/`clock.`/`pov.actions.` autocomplete, live diagnostics, *Capture Stage*, *Pick on Map*, *Preview Stage*, *Play from Here*, and scale-agnostic `Scripting` tab entry (`src/shell/story/studio-helpers.ts`, `src/shell/story/studio-panel.ts`, `src/shell/styles/story-studio.css`, `src/shell/tabs/editors-tab.ts`, `src/shell/shell-mount.ts`), with tests (`story-persistence.test.ts`, `studio-panel.test.ts`).
5. **Phase 5 — Visual Editor Parity (Follow-Up)**
   - Build a node-graph / card editor directly on top of the Phase 1 AST with lossless AST → markup serialization so authors can switch freely between visual wiring and text.
