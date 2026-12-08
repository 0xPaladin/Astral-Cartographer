# Merging Upstream — Touch-Points Checklist

This document tracks all intentional touch-points where this fork modifies stock FMG files.
When rebasing or merging `upstream/master`, consult this checklist to ensure fork-specific additions remain intact and upstream changes integrate smoothly.

The `upstream` remote points at Azgaar's repository:

```sh
git fetch upstream && git merge upstream/master
```

## Touch-Points by Feature

### History generator & Legends browser

- **`src/types/PackedGraph.ts`**: `pack.history` added to the pack interface.
- **`src/types/history.ts`**: new file — the chronicle's data model (`HistoryEvent`, `Realm`, `Era`, `HistRef`).
- **`src/generators/history-generator.ts`**: new file — the `Chronicle` model; runs as the last pipeline step.
- **`src/generators/generation-pipeline.ts`**: one step appended to the generation and erase pipelines (`{ id: "history", run: () => Chronicle.generate() }`).
- **`src/generators/index.ts`**: one import appended (`./history-generator`).
- **`src/generators/states-generator.ts`**: `getChronicle()` made defensive about a missing state 0.
- **`src/generators/markers-generator.ts`**: `generateTypes()` skips the random `ruins` and `battlefields` rolls when the chronicle's echoes are on.
- **`src/generators/lore.ts`**: `Lore.setHistory(config)` — the chronicle's settings, validated.
- **`src/components/options-schema.ts`**: `lore.history` added to the lore schema (`span`, `realms`, `density`, `echoes`, `renames`).
- **`src/components/options-model.ts`**: the same defaults added to `getDefaultOptions()`.
- **`src/controllers/lore-editor.ts`**: a history section in the Lore dialog.
- **`src/controllers/history-overview.ts`**: new file — the Legends browser.
- **`src/controllers/index.ts`**: one registry entry (`LegendsOverview`).
- **`src/components/map-commands.ts`**: one command appended (`openLegendsBrowser`).
- **`src/components/options/tabs/tools-tab.ts`**: one button appended (`openLegendsBrowser`).
- **`src/services/io/save.ts` / `load.ts`**: `.map` record **53** carries the chronicle; older files load with an empty one.
- **`src/services/io/export-json.ts`**: the chronicle added to both JSON exports.
- *Conflict resolution strategy*: keep the record index — upstream may claim 53 for its own feature, in which case the chronicle moves to 54 and the load path must read the new index.

### Core battle engine (formerly OpenConquest)

- **`src/model/battle/**`**: combined-arms Lanchester battle engine, garrisons and reporting types.
- **`src/data/roster-content.ts`, `roster-store.ts`, `battle-config.ts`, `tiers.ts`**: roster parsing, content store and battle configuration.
- **`src/data/rosters/**`, `bundled.ts`, `docs/{events,victory}`**: shipped roster content.
- **`src/controllers/political/military/battle-screen.ts`**: steppable Lanchester combat simulator with round-by-round tactical commands, odds calculations, and map troop loss sync.
- **`src/model/political/military-generator.ts`**: roster-native unit allocation (`ArmyUnit[]`) and composition calculation for state military forces.
- **`src/model/political/states-generator.ts`**: deterministic roster assignment (`state.rosterId`) with culture/state auto-inference.
- **`src/renderers/draw-burg-icons.ts`**: renders circled stars for state capitals and smaller stars for province capitals.
- **`src/app/map-commands.ts`**: `MAP_COMMANDS` published on `window`.
- *Conflict resolution strategy*: reconcile imports and registry additions; the battle engine is now part of the core model and follows the normal layering.

### Tactical battles

- **`src/model/political/battle/**`**: port of upstream's tactical engine (v1.161.0). `battle.ts` uses the fork's `BattleUnit` (`battle-unit.ts`) instead of `@/types/military`; `battle-site.ts` is ported with a culture-name fallback where upstream imports semantic names. `replay.ts` and upstream's controller are deliberately not ported yet (Phase 7 TBD).
- **`src/model/battle/tactical/**`**: the fork seam — `mapping.ts`, `type.ts`, `adapter.ts`, `magic.test.ts`, `parity.test.ts`. `toTacticalSetup` maps rosters and fills magic; `applyTacticalResult` writes losses back.
- **`src/renderers/battle/**`**: ported field, battalion, light, weather, overlay, camera and scene renderers. `draw-battle-scene.ts` adds `data-id` to battalion groups for selection.
- **`src/controllers/political/battle/tactical-battle.ts`**: the watched viewer (pre-battle tactics/stance/weather/hour, battalion orders, side orders, morale, pause-on-events, step-back script).
- **`src/controllers/political/military/battle-screen.ts`**: **Watch battle** and **Auto-resolve** actions; `WATCHED_BATTLES` is the rollout switch. Seasonal AI always uses `resolveBattle`.
- **`src/data/battle-options.ts`**: upstream battle settings.
- **`src/model/political/military-units.ts`**: `FOOT_SPEED`, `UnitTraits`, `getUnitPower`.
- **`src/model/units.ts`**, **`src/utils/path-utils.ts`**, **`src/utils/logger.ts`**, **`src/app/chrome/advanced-options.ts`**, **`src/data/id-labels.ts`**: length/speed helpers, `walkLine`, the `battle` diagnostics mode and battle labels.
- **`src/model/political/battle/battle.ts`**: fork additions — `magic`, `getWallCover`, `ward`/`hex`/`terror`/`heal`/`arcaneSiege` and `MATCHUP` in `fight()`.
- *Conflict resolution strategy*: the engine and renderers are fork-owned ports. Keep the `BattleUnit` import, the `battle-site` shim, the `magic` field and the `draw-battle-scene` `data-id` on rebase; upstream's controller, `battle-site.ts` names import and `replay.ts` stay out until their dependencies are adopted.

### Phase A: Astral Cartographer Content in Core (Bases + Culture Sets)

- **`src/data/name-bases.ts`**
  - **Interface extension**: `NameBase` interface includes optional `groups?: Record<string, string[]>`.
  - **Appended array entries**: Appended 20 Astral name bases (indices 43..62) after stock bases in `getDefaultNameBases()`.
    - AstralTrek (Trek Core, Trek Terran, Trek Continental, Trek Synthetic)
    - Grimdark (Grimdark Core, Grimdark Gothic, Grimdark Iron, Grimdark Machine)
    - Verse (Verse Archilect, Verse Archon, Verse Elysian, Verse Solari, Verse Hegemony, Verse Mi-Go, Verse Huijhoh, Verse Crysik, Verse Echani, Verse Syndicate, Verse Xothian, Verse Frontier)
  - *Conflict resolution strategy*: If upstream adds new name bases, ensure Astral bases remain appended after upstream bases and culture generator base lookups continue resolving by id.

- **`src/generators/cultures-generator.ts`**
  - **`CULTURE_SETS` additions**: Appended `astralTrek`, `grimdark`, and `verse` to `CULTURE_SETS`.
  - **`CulturesGenerator.getDefault()`**: Added `case "astralTrek"`, `case "grimdark"`, and `case "verse"` branches returning each set's cultures with habitat scoring callbacks.
  - *Conflict resolution strategy*: Preserve these case branches and `CULTURE_SETS` entries.

- **`src/components/options-schema.ts`**
  - Uses dynamic enumeration from `Object.keys(CULTURE_SETS)`. No direct stock modifications needed; automatically validates and pins the Astral sets.

- **`src/components/options/tabs/options-tab.ts`**
  - `<select id="culturesSet">` renders options dynamically from `CULTURE_SETS` so all core and mod culture sets appear in the Options tab dropdown automatically.

- **`src/components/configuration-schema.test.ts`**
  - Added unit test: validates astral culture-set ids and accepts them in schema and pins.

- **`src/data/name-bases.test.ts`**
  - Dedicated test suite for content rules, culture set generation, placement scoring, and Phase A acceptance.

### Phase D: Astral mapping (polities, sectors, star systems)

- **`src/data/name-bases.ts`**
  - **Interface extension**: `NameBase` includes optional `groups?: Record<string, string[]>`.
  - **New helper**: `isAstralBase(base)` — the bases that carry name groups, and so are ours.
  - *Conflict resolution strategy*: the Astral bases stay appended after upstream bases; the helper
    reads the live array, so a user-edited base without groups is treated as a stock one.

- **`src/generators/astral-naming.ts`** (new)
  - The mapping: the polity words, the sector words, the star classes, the traits, and
    `applyNaming()` — the action the tool button runs.

- **`src/controllers/astral-names.ts`** (new) — the action: a confirmation, the apply, and a tip.
- **`src/controllers/astral-systems.ts`** (new) — the read-only Star Systems overview.
- **`src/controllers/index.ts`**: two registry entries (`AstralNames`, `AstralSystems`).
- **`src/components/map-commands.ts`**: two commands appended (`applyAstralNaming`, `openStarSystems`).
- **`src/components/options/tabs/tools-tab.ts`**: two buttons appended.
- **`src/generators/index.ts`**: one import appended (`./astral-naming`).
- *Note*: the mapping is **not** a generation step. A world stays a fantasy world until the author
  applies the naming, so the pipeline is untouched by it.

### Astral visual overhaul — Phase 1 (Astral view)

- **`src/components/options/tabs/layers-tab.ts`**: fourth `#viewMode` button (`viewAstral`), the
  mode-aware layer toggle map, and the standard/Astral preset options in one select.
- **`src/components/options/view-mode.ts`**: the Astral flag, its subscription, and the
  `viewAstral` branch; standard/3D leave the mode first.
- **`src/components/layers.ts`**: three placeholder layer ids — `nebulae`, `starDensity`, `systems`
  — at their z-positions. Their renderers land in Phase 3/4.
- **`src/components/options-schema.ts`** / **`src/components/options-model.ts`**: `map.astral`
  (default `false`, carried across regeneration).
- **`src/components/lifecycle.ts`**: `AstralMode.hydrate()` after the options are restored.
- **`src/controllers/astral-mode.ts`** (new): enter/exit/toggle/hydrate, the layer snapshot and the
  cross-reload fallback.
- **`src/controllers/index.ts`**: one registry entry (`AstralMode`).
- **`src/components/map-commands.ts`**: `viewAstral`, and the 3D commands leave Astral first.
- **`src/data/astral-layers.ts`** / **`src/data/astral-layer-labels.ts`** (new): presets and the
  Astral button table.
- **`src/data/layer-labels.ts`**: `layerLabel` falls back to the Astral table for Astral-only ids.
- *Conflict resolution strategy*: the three layer entries are append-only at fixed z-positions; the
  new option has a schema default, so older maps load as Standard.

### Astral visual overhaul — Phase 2 (style)

- **`src/generators/styles-schema.ts`**: `nebulae`, `starDensity` and `systems` elements, with their
  grouped children and field meta.
- **`src/generators/default-styles.json`**: the same three sections' defaults.
- **`public/styles/astral.json`** (new): the complete sector-chart preset. The other shipped presets
  gain the three new sections through the converter.
- **`src/data/textures.ts`** / **`src/data/ocean-patterns.ts`**: the starfield image in the texture
  and ocean-pattern choices.
- **`public/images/textures/starfield.png`** (new): the tiled starfield used by sector dust and the
  void.
- **`src/services/style-presets.ts`** / **`scripts/render-style-thumbnails.mjs`**: `astral` in the
  system preset list.
- **`public/images/style-presets/astral.avif`** (new): the preset card thumbnail.
- *Conflict resolution strategy*: the schema additions are one contiguous block; old maps and
  presets repair the missing sections from defaults.

### Astral visual overhaul — Phase 3 (nebulae and density)

- **`src/components/layers.ts`**: the `nebulae` and `starDensity` placeholder layers gain their
  renderers (`draw-nebulae`, `draw-star-density`); the `systems` layer stays a placeholder until
  Phase 4.
- **`src/renderers/astral/draw-nebulae.ts`** / **`nebula-shapes.ts`** (new): seeded ellipse
  clusters, one turbulence filter per cluster, fade gradients in the `speed` performance preset.
- **`src/renderers/astral/draw-star-density.ts`** / **`star-density-field.ts`** (new): a
  population-weighted sparse kernel banded through `getIsolines` into the six `bandN` groups.
- *Conflict resolution strategy*: the renderers are new files; the registry edits stay inside the
  appended Astral layer entries.

### Astral visual overhaul — Phase 4 (systems and interaction)

- **`src/renderers/astral/draw-systems.ts`** (new): the star markers — one per live burg, recreated
  per reconcile as one `data-group` per spectral class, sized on a log population ladder, with
  capital rings, port orbit ticks and a style-gated halo. A `ViewportLayers` layer, so it culls and
  follows zoom like `burgIcons`.
- **`src/renderers/astral/system-markers.ts`** (new): the pure geometry — class grouping and the
  size ladder.
- **`src/generators/astral-naming.ts`**: `StarSystem` gains `x`/`y` (the renderer places markers by
  them); new `systemTip()` writes the class/traits tooltip line.
- **`src/components/layers.ts`**: the `systems` layer entry gains its renderer.
- **`src/components/viewport.ts`**: `systems` added to `ZOOM_CURVES` (the burgIcons near-natural
  curve) — a second stock touch point in the zoomed-layer list.
- **`src/components/map-tooltip.ts`**: `#systems [data-id]` joins the burg tooltip targets; in
  Astral the tooltip names the class and traits.
- **`src/components/map-entities.ts`**: `/^system(\d+)$/` maps to the burg ref, the
  `#burgIcons` target special case extends to `#systems`, the burg reveal layers are mode-aware
  (`systems` in Astral), and the burg highlight covers `#burg{id}` and `#system{id}`.
- **`src/components/viewbox-events.ts`**: a `systems` entry opens the System Editor for the
  marker's burg (the Burg Editor at the time; the routing since became the System Editor's — see
  _The system dialog_ below).
- *Conflict resolution strategy*: the renderer seams mirror the `burgIcons` paths — if upstream
  changes how burgs resolve, click or highlight, re-apply the same change to the `system{id}`
  element path.

### Astral visual overhaul — Phase 5 (polish and docs)

- **`src/controllers/astral-mode.ts`**: `hintNaming()` — a one-per-session "apply Astral naming" tip
  shown on entering the mode, gated on the map having Astral peoples (`groupsOf`). Purely additive.
- **`src/services/style-presets.ts`** / **`scripts/render-style-thumbnails.mjs`**: `astralSchematic`
  added to the system preset list (the second Astral style, a cyan/green phosphor blueprint).
- **`public/styles/astralSchematic.json`** (new): the complete schematic preset, authored from
  `astral.json`.
- **`public/images/style-presets/astralSchematic.avif`** (new): the preset card thumbnail.
- **`tests/e2e/astral-mode.spec.ts`** / **`astral-systems.spec.ts`** / **`astral-round-trip.spec.ts`**
  (new): the mode enter/exit/3D-exclusivity and export smoke, the systems hit-testing parity
  (tooltip, click, reveal, zoom culling) and the save/reload/exit round trip.
- **`src/generators/styles-legacy.test.ts`**: the shipped-preset count (15→16 presets, 16→17 files).
- **`docs/wiki/User-Interface.md`** / **`docs/wiki/Astral-Cartographer.md`** / **`README.md`** /
  **`docs/plans/astral-ui-overhaul.md`**: the Astral view section, the preset list and the roadmap.
- *Conflict resolution strategy*: the preset entries are two one-line additions in the existing
  lists; the e2e specs are new files and carry no upstream conflict surface.

### Astral terrain layers — Dust Density, Composition, Remnants, Core–Rim, Currents

- **`src/components/layers.ts`**: four Astral layer ids at their z-positions — `coreRim` (after
  `landmass`), `composition` (after `texture`), `dustDensity` (after `starDensity`) and `remnants`
  (after `systems`) — plus their renderer imports.
- **`src/renderers/draw-routes.ts`**: the currents call and the reconcile skip were removed on
  2026-10-26 — the route scene owns only trails/roads/searoutes; the Astral chart draws no rivers.
- **`src/components/viewport.ts`**: the `remnants` zoom curve in `ZOOM_CURVES` (near-natural, like
  `systems`).
- **`src/components/map-tooltip.ts`**: the path-depth guard runs before `tip("")`, so stale detached
  targets no longer blank the tooltip.
- **`src/components/tooltips.ts`**: a timed tip expiry clears only its own message, so a hover tip
  that replaced it stays up.
- **`src/utils/registry.ts`**: `trackLoad` clears only its own "Loading…" message (the load-vs-hover
  race that blanked tooltips after a load).
- **`src/generators/styles-schema.ts`**: four elements — `coreRim`, `composition`, `dustDensity`,
  `remnants`. `routes.groups` stays an open record; the shipped Astral presets no longer carry a
  `currents` group (removed 2026-10-26).
- **`src/generators/default-styles.json`**: the same four elements' defaults.
- **`public/styles/*.json`**: the converter injects the four elements into every shipped preset.
- **`scripts/convert-style-presets.mjs`**: the icon-owning models (relief, burgs, goods) are
  imported before `normalizeStyles` runs, so references resolve during conversion.
- **New**: `src/renderers/astral/{dust-bands, draw-dust-density, biome-classes, draw-composition,
  remnants, draw-remnants, core-rim, draw-core-rim}.ts`, the Astral button
  and preset rows in `src/data/astral-layer-labels.ts` / `astral-layers.ts`, and the plan at
  `docs/plans/astral-terrain-layers.md`.
- *Conflict resolution strategy*: the four layer entries sit at fixed z-positions between stock
  entries — re-place them if upstream reorders the registry; the tooltip fixes are small guards,
  keep them even if upstream rewrites the functions.

### Sector colors (provinces/sectors hue rotation)

- **`src/utils/colorUtils.ts`**: `getSectorColor(polityColor, index)` — a sector keeps the polity's
  chroma and lightness but the hue spins 75°–285° away, sequenced by the sector's index within its
  polity (with a lightness ladder and a small deterministic jitter); achromatic polities fall back
  to `getMixedColor`.
- **`src/generators/provinces-generator.ts`** / **`src/generators/states-generator.ts`**: all five
  province color sites use the rotation instead of `getMixedColor(state.color)` — the old mix sat
  within ~20% of the state color, so every sector read as its polity.
- **`public/styles/astral.json` / `astralSchematic.json`**: `provinces` opacity 0.2 → 0.5 and
  0.06 → 0.15, so the rotation reads over the chart (standard presets keep 0.7).
- *Conflict resolution strategy*: keep the rotation at every site where upstream assigns a province
  color from its state; the index is the state's province count at assignment time.

### Semantic names and JSON name bases (FMG 1.160)

A name is now a **meaning** plus a base that renders it. Bases are identified by slugs, shipped one
module per slug, and saved in `options.map.nameBases`; old slot-31 files and five-letter ids migrate
on load.

- **`src/types/names.ts`** (new): `NameBase`, `WrittenNameBase`, `Meaning`, `Named`, `Corpus`,
  `SoundRule`, `Grammar`, `Template`, `Pattern`, `Token`.
- **`src/data/name-concepts.ts`**, **`name-patterns.ts`**, **`name-rules.ts`** (new): the concept
  vocabulary, ten patterns and shared sound rules.
- **`src/model/society/names/**`** (new): notation, sound rules, corpora, catalogue, lexicon,
  meanings, appropriation, sites, toponyms, the proper-name generator and the JSON file format.
- **`src/data/name-bases/index.ts`**: `NAME_BASES` (125 bases), display names, `BASE_ID_ALIASES`
  for the 82 old five-letter ids, `readNameBase` and `import.meta.glob` loading.
- **`src/data/name-bases/<slug>.ts`** (new): 80 upstream bases, 38 Astral bases and 7 fork-only
  RPG bases. Every Astral and RPG-only base writes a semantic lexicon; the Verse roots and their
  children use `extends` so a child overrides only its own vocabulary.
- **`src/controllers/society/name-editor.ts`**, **`named-places.ts`**, **`namesbases-overview.ts`**,
  **`namesbase-editor.ts`**, **`namesbase-analysis.ts`**, **`namesbase-file.ts`**: Name Editor,
  renaming across models, overview, four-tab editor and file I/O.
- **Generation**: `burgs`, `states`, `provinces`, `rivers`, `features` and `religions` call
  `Toponyms`; `meaning` is stored on those entities. `NameBases` loads used bases at boot.
- **Persistence**: `options.map.nameBases` and `options.map.names.mode` are in the schema;
  `auto-update.ts` migrates slot 31 and old ids; slot 31 is written empty; JSON export uses
  `NameBases.loaded()`.
- **Docs**: `docs/domain/semantic-names.md`, `docs/wiki/Names.md`, `docs/prd/semantic-names.md`.
- *Conflict resolution strategy*: keep the slug catalogue and the one-module-per-base layout. On an
  upstream merge, copy the changed base modules and update `NAME_BASES`/`BASE_ID_ALIASES`; keep the
  fork-only Astral/RPG modules and `groups`. Keep the Name Editor and `meaning` writeback; upstream's
  controller and Chronicle-dependent replay remain out of scope.

### RPG Fantasy culture set & polity naming

- **`src/data/name-bases/*.ts`**:
  - Appended 11 RPG Fantasy name bases with slugs `halfling`..`tribal`: Halfling, Fey, Infernal, Celestial, Grave, Merfolk, Beastfolk, Elemental, Construct/Robotic, Eldritch, Tribal. Four of them now use the upstream semantic modules.
  - Added `polities` and `provinces` groups to the fork-only bases for state government and province territorial titles.
- **`src/model/society/cultures-generator.ts`**:
  - Added `rpgFantasy` to `CULTURE_SETS`.
  - Kept the `rpgFantasy` branch defining its cultures across 7 thematic groups with habitat scoring callbacks (`forest`, `highland`, `arid`, `polar`, `coastal`, `underworld`, `open`).
- **`src/model/physical/polity-naming.ts`** (new):
  - Extracted shared group reading and word picking (`readGroup`, `pickFor`, `polityWordFor`, `provinceWordFor`) from `astral-naming.ts`.
- **`src/model/physical/astral-naming.ts`**:
  - Re-exports shared polity naming functions from `polity-naming.ts`.
- **`src/controllers/astral-names.ts`**:
  - Made register-aware: adjusts modal confirmation, alert messaging, and fallback vocabulary based on the active culture set ("Apply RPG naming" vs "Apply Astral naming").
- **`src/data/name-bases.test.ts`**, **`src/model/physical/polity-naming.test.ts`**, **`src/controllers/astral-names.test.ts`**:
  - Dedicated unit tests for schema validation, RPG namebase content rules, habitat scoring, acceptance, polity naming, and controller register selection.
- *Conflict resolution strategy*: keep the 11 bases appended with their permanent ids; keep the `case "rpgFantasy"` in `cultures-generator.ts` and the `rpgFantasy` entry in `CULTURE_SETS`.

### The system dialog (Astral System Editor)

- **`src/controllers/astral-system-editor.ts`** (new): the System Editor — a burg read as a star
  system, edited in the astral vocabulary. Every write goes through the `Burgs` model (rename,
  population, culture, installations, capital, treasury, lock, move, remove); the spectral class
  stays a readout derived from population; the star preview is emitted by the same shape code as
  the layer. In Astral it is the only dialog a system has.
- **`src/renderers/astral/system-markers.ts`**: `starShape()` and `writeAttrs()` moved here from
  `draw-systems.ts`, so the layer and the dialog emit identical markers.
- **`src/renderers/astral/draw-systems.ts`**: imports the shape emission from `system-markers.ts`.
- **`src/components/viewbox-events.ts`**: `#systems` marker clicks always open the System Editor;
  burg label and `#burgIcons` clicks open it in Astral (`isAstralView()`) and the Burg Editor in
  Standard; the label re-open trick (an editor already open for the same burg → LabelsEditor)
  covers both dialogs.
- **`src/controllers/index.ts`**: one registry entry (`AstralSystemEditor`).
- **`tests/e2e/astral-systems.spec.ts`**: the click seam expects the System Editor; editing
  coverage — label routing, rename, a class-threshold crossing, a capital toggle, removal.
- **`src/services/assistant/provider/context.generated.ts`**: regenerated (the snapshot carries the
  new controller).
- **`docs/wiki/Astral-Cartographer.md`** / **`docs/plans/astral-system-dialog.md`**: the editor section and
  the plan.
- *Conflict resolution strategy*: the routing seams stay mode-aware — if upstream reshapes the click
  dispatch, keep the Astral branch beside the stock Burg Editor branch; the marker emission must
  stay shared between the layer and the dialog; the class remains derived (no per-system state).

### The system readout (generated stars and planets)

- **`src/generators/astral-system/`** (new): the astro port, one file per source module — `rng`
  (the `createRng` surface over the repo's `alea`), `util`, `astrophysics`, `palette`, `layout`,
  `stars`, `planet`, `system`, plus `details` (the `SystemDetails`/`StarRow`/`PlanetRow` readout
  model, `generateSystemDetails(...)` and `systemDetailsFor(burg)`) and `index`. Stateless: the
  readout is generated when the dialog opens from
  `${options.map.seed}/astral/system/${burg.i}` and never stored — no burg field, no `.map`
  record. The chart's population-derived class forces the primary, with `lumClass` "V"; the astro
  pre-classification rides along as `planet.subtype`.
- **`src/generators/astral-naming.ts`**: `starClassFor(burg)` — the spectral class is a seeded roll
  from the astro spectral distribution (the standard table, minus the unstyled O, below the 10k
  core threshold; the habitable F/G/K 25/45/30 pick at or above it). Stable per burg and across
  save/load; an edit within a band changes nothing, crossing the threshold rerolls the star.
- **`src/controllers/astral-system-editor.ts`**: the readout block in `renderDialog()` (stars
  table, totals line, scrollable planets table) and `renderSystemDetails()`, called from
  `updateSystemValues()` and `changeName()`. Render-only: no listeners, no cache.
- **`tests/e2e/astral-systems.spec.ts`**: the readout coverage — tables on open, the class line and
  the star table agreeing, close/reopen stability, the class-threshold crossing updating the
  readout, and the no-new-burg-keys guard.
- **`docs/wiki/Astral-Cartographer.md`** / **`docs/plans/astral-system-dialog.md`** /
  **`docs/plans/astral-system-details.md`** (new): the editor section, the follow-up link beside
  the superseded "no generator changes" note, and the plan.
- *Conflict resolution strategy*: the port is leaf modules with no generation-path callers — keep
  it out of the pipeline; the editor seam is render-only, so an upstream dialog restyle only moves
  the block. The burg record must never gain a system field; a reroll on a class-threshold
  population edit is expected behaviour, not a bug.

### The anomalies (markers read and converted)

- **`src/data/astral-markers.ts`** (new): `MARKER_READINGS` — one astral name and icon per default
  marker config type; `ANOMALY_FAMILIES` and the seeded legend prose; `ANOMALY_DIVIDER`; `readingOf`.
  Readings are space phenomena or interstellar-scale concerns, never planetary micro-features.
- **`src/controllers/astral-markers.ts`** (new): the conversion action — rewrites each marker's
  legend (original kept below the divider) and sets its anomaly icon in the record. Names survive;
  applying twice is a no-op. Notes are written directly, like the generator's own notes, because
  dungeon and encounter legends carry iframes the notes editor subset rejects.
- **`src/renderers/draw-markers.ts`**: while Astral is on, a type's *default* icon draws as its
  reading icon; a user-picked icon wins in both views.
- **`src/components/map-tooltip.ts`**: the markers tip names the anomaly in Astral.
- **`src/controllers/markers-editor.ts`**: the type field's tip appends the reading in Astral; the
  field itself keeps the raw type string (the state key).
- **`src/components/map-commands.ts`** / **`src/components/options/tabs/tools-tab.ts`**: the
  `convertAstralAnomalies` command and its Tools button.
- **`src/controllers/index.ts`**: one registry entry (`AstralMarkers`).
- **`tests/e2e/astral-markers.spec.ts`** (new): the reading swaps and restores without touching the
  record; the conversion keeps the original legend and converts idempotently.
- **`docs/wiki/Astral-Cartographer.md`** / **`docs/plans/astral-anomalies.md`**: the anomalies section and the
  plan.
- *Conflict resolution strategy*: the reading is a view — keep `draw-markers` resolving default
  icons only; generation stays untouched, so a regenerated world needs the conversion re-applied.

### Vendored Orogen patch — per-run sun, rotation and year

The only intentional edits inside `vendor/orogen/`. Upstream does not take change requests, so the
fork carries the changes itself: a world in another orbit needs another sun, day and year than
Earth's fixed 1361 W/m², 24 h and 365.25 days.

- **`vendor/orogen/v2/js/climate/climate.js`**: `climateStages({ tiltDeg, solarConstantWm2,
  rotationPeriodHours, yearLengthDays })` forwards all four to the stages.
- **`vendor/orogen/v2/js/climate/temperature.js`**: `energyBalanceTemperature` takes the sun and
  `yearLengthDays` (default 365.25), derives its three sunlight thresholds and its seasonal
  harmonic, and passes the sun to `insolationTable` / `dailyInsolation`.
- **`vendor/orogen/v2/js/climate/circulation.js`** and **`ocean.js`**:
  `derivedCirculation({ rotationPeriodHours })` and `windDrivenOcean({ rotationPeriodHours })`
  compute the Coriolis terms from the run's rotation (default 24 h).
- **`vendor/orogen/v2/js/climate/rain.js`**: the convection thresholds become shares of
  `ctx.options.solarConstantWm2`, the Eady growth uses the run's rotation, and a "month" is a
  twelfth of the run's year.
- **Patch files**: `patches/orogen/0001-planet-solar-constant.patch` and
  `patches/orogen/0002-planet-rotation-and-year.patch`, with the rationale and the re-apply recipe
  in `patches/orogen/README.md` (apply in order).
- **Bridge side**: `OrogenClimateSpecSchema.solarConstantWm2/rotationPeriodHours/yearLengthDays`,
  `climateOptionsFor`, `bodySpec`, and `src/bridge/orogen-climate.test.ts`.
- *Conflict resolution strategy*: pull the subtree first, then re-apply the patch files in order;
  resolve conflicts by hand and regenerate them. Behaviour at the defaults must stay identical to
  upstream, so a default-spec world keeps its exact climate and cache key. The wide `radiusKm`
  patch (planets of another size) is still to come.

### Toolchain & Windows Environment Compatibility

- **`package.json`**:
  - Replaced upstream `vite: ^8.0.16` (which requires native Rolldown `.node` bindings blocked by Windows security policies in user directories) with `vite: ^6.0.0`.
  - Added package overrides mapping `rollup` to `@rollup/wasm-node` and `esbuild` to `esbuild-wasm` (pure WebAssembly, zero native C++ DLL bindings).
  - Added `scripts/patch-esbuild.mjs` running on `postinstall` to adapt Go WASM runtime process spawning for Windows `cmd.exe`.
  - Provided `dev.cmd` and `dev.ps1` dev server launchers.
  - **`scripts/generate-assistant-context.mjs`**: `read()` normalizes CRLF to LF, so a CRLF checkout
    (`git autocrlf`) matches the script's LF-only regexes instead of failing the `METHODS` lookup.
