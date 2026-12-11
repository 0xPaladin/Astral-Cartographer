# Spec — Unified Script Studio, Library & Action Plan Runner UI (`src/shell/`)

**Created:** 2026-12-11  
**Status:** Phase 4 implemented — Script Studio, library rail, Quick Run, Chain Builder and Action Plan preview; per-row Action Plan editing remains in the Living editor and the generic transport stays a follow-up  
**Parent Plan:** [automation-scripts.md](automation-scripts.md)  
**Companion Specs:** [automation-scripts-dsl.md](automation-scripts-dsl.md), [automation-scripts-schema.md](automation-scripts-schema.md), [interactive-fiction-ui.md](interactive-fiction-ui.md)

---

## 1. Design Principles & Shell Compliance

1. **Evolve the Existing `Scripting` Tab:** Do not add a second top-level scripting chrome. The scale-agnostic **Scripting** tab (`src/shell/shell-mount.ts:345`) evolves smoothly from Story Studio into **Script Studio** across `Sector`, `System`, and `World`.
2. **Strict `src/shell/AGENTS.md` Compliance:**
   - Modular BEM component CSS under `src/shell/styles/` imported in dependency order by `src/shell/shell.css`.
   - Reuse `--ac-*` tokens (`tokens.css`) and existing `.astral-panel`, `.astral-drawer`, `.astral-tabs`, `.astral-btn`, `.astral-chip`, `.astral-form`, `.astral-table`, and `.astral-modal` blocks.
   - Maintain `[hidden]` discipline and clean listener/overlay teardown on close or scale switch.
3. **Live Map Always Visible:** Authoring, parameter forms, dry-run previews, and the Action Plan table dock beside or below the live viewport (`Sector` chart, `System` 3D orrery, `World` 3D globe / 2D map, or `Site` pointmap) so every entity click, stage preview, and tick mutation is immediately visible.
4. **Preserve Story Play Mode & `playOnly`:** Opening a `playOnly` story cartridge still hides Studio/Create/Editors and boots straight to the Cover Card and Story Dock (`src/shell/story/play-hud.ts`).

---

## 2. Script Studio Workspace (`src/shell/scripting/`)

Opening the **Scripting** tab opens the resizable dark-glass **Script Studio** drawer (`500px–680px`, collapsible) with a persistent left **Script Library Rail** and a tabbed main workspace.

### 2.1 Script Library Rail (Left Column)
Grouped into three collapsible sections:
1. **Pinned to This Map / Sector:** Scripts saved inside the open `.map` or `.sector.gz` (including any active Interactive Fiction story and customized simulation chains).
2. **User Library:** Scripts stored in browser/Electron `LocalDB`, shared across all maps and sectors.
3. **Built-in Packs:** Read-only app-shipped scripts (`Living World (Classic)`, `Living Sector`, `Living System`, starter utility automations, starter Story template), each with a **Clone to Library** action.

Rail controls:
- Filter chips: `All` · `Actions` · `Simulations` · `Chains` · `Stories` + toggle **Current Scale Only**.
- Top buttons: **`+ New`** (choose template: *Action*, *Simulation Rule*, *Chain / Pipeline*, *Interactive Story*) and **`Import`** (`.acscript.json` file picker).
- Each script row shows its `kind` badge, scale badges (`Sec` / `Sys` / `Wld` / `Site`), quick **▶ Run** (or **Play**) button, and diagnostic error dot.

### 2.2 Studio Workspace Tabs (Context-Aware by Script `kind`)

| Tab | Visible For | Purpose |
|---|---|---|
| **`Write`** | `action`, `simulation`, `story` | Monospace DSL editor with syntax highlighting, autocomplete (`@`, `[[`, `query.`, `world.`, `living.`, `sector.`, `system.`, `var.`, `store.`, `input.`, `rng.`), live cross-module diagnostics bar, and **Map-Assist Toolbar** (*Capture Stage*, *Pick on Map*, *Preview Stage*, *Dry-Run*, *Run / Play*). |
| **`Chain`** | `pipeline` (and optional attachment on `story`) | Visual ordered list / phased pipeline builder (no heavy node-graph canvas needed in v1): add phases, drag/reorder script steps, toggle enabled checkboxes, bind `@input` overrides or `$prev.<step>.<output>` pipes, set `beatBudget`, and run the whole chain. |
| **`Setup`** | All kinds | Metadata (`id`, `title`, `scopes`, `portable` toggle), typed `@input` / `@output` / `@store` tables, clock config, and (for `story`) POV cast, codex, spoiler policy, and `playOnly` lock. |
| **`Outline`** | `story`, `simulation` | Card index of scenes / `@on` event handlers / `@plan` proposals with trigger badges, incoming/outgoing links, and jump-to-line. |
| **`Share / Publish`** | All kinds | **Export `.acscript.json`** (automatically bundles non-builtin dependencies + shows capability permissions summary), **Pin to Map / Sector**, and (for `story`) **Export Play Cartridge (`playOnly`)** + dependency audit. |

---

## 3. Quick-Run Sheet & Dry-Run Diff Preview (for `action` & Sequential Chains)

Clicking **▶ Run** on an `action` script or sequential `pipeline` (from Script Studio, a pinned toolbar chip, or the Omnibar):

1. If the script declares `@input` parameters, opens a compact `.astral-modal` / popover **Run Sheet** with auto-generated controls:
   - `number` / `string` / `boolean` inputs with min/max/choices
   - Entity inputs (`state`, `burg`, `system`, `body`, `vessel`, `character`, etc.) with a searchable dropdown **plus a "Pick on Map" eyedropper button**.
2. **Dry-Run Preview Button:** Executes the script against the `sandbox` sink and displays a compact **Preview Diff List** using each Tier 1 verb's `describe()` output (e.g., *"Add walls to Port Haven"*, *"Set diplomacy Aeloria ↔ Khazadia to Enemy"*, *"Plot course for Ark Hyperion → Kessel"*), plus returned `@output` values and any emitted events.
3. **Run (Commit) Button:** Executes against the `commit` sink inside one journal/undo batch, redraws affected layers, and posts a concise toast + entry in the Studio Run Log.

---

## 4. Generic Action Plan & Simulation Runner UI

Generalizes `Controllers.LivingPlanEditor` (`src/controllers/living-plan-editor.ts`) into a scale-agnostic **Simulation Runner** that works for `living/classic` (World), `living/sector-classic` (Sector), `living/system-classic` (System), or any custom user phased preset.

### 4.1 Layout (Preserving Everything Users Love About `LivingPlanEditor`)
1. **Header Strip:** Active Simulation Preset picker (e.g., *Living World (Classic)*, *Living Sector*, or a user clone) + **Configure Chain** button (jumps to the preset's `Chain` tab to toggle/reorder/add scripts) + **Clock Badge** (date/season/cycle + visible progress-clock pips like Eschaton).
2. **Action Plan Table** (built on the shared `.astral-table` / stock table toolkit):
   - Columns: **Locate (🔍)** · **Actor** · **Type** · **Action** · **Target** · **Progress** · **Priority** · **Script / Source** · **Origin** (`Director` / `Player` / `Standby`) · **Status** (`✓` / `✗` / `⏸`) · **Row Controls** (`🗑` pause / `↺` resume / `＋` promote / `✖` revert).
   - Inline `<select>` dropdowns for editable rows backed by the script's `optionsQueryId` (exact parity with Living World's state/faction/army edits).
   - Filters (persisted via `dialogState`): search, actor type, script source, *Show standby*, *Show background/army rows*, *Show last tick*.
3. **Transport & Budget Footer:**
   - Pause (`❚❚`), Step 1 Tick (`⏵`), Step 1 Cycle/Year (`⏩`), Play `1×` / `4×`, Re-plan (`⟳`), `Beats / tick` number input, and `+ Add Order` form.
4. **Dispatches & Run Log Band:**
   - Scrollable headlines with click-to-zoom (cross-scale aware via `applyStageLocation`) plus optional collapsible **Execution Trace** showing which scripts ran, how many ms each took, and which `@on` events fired.

### 4.2 Entry Points
- **Scripting Tab:** Direct access to Script Studio, Library, Quick-Run, and Active Simulation Runner.
- **Editors Tab & Legacy Entry Points:** Clicking **Living World** in `Editors` (`editors-tab.ts:94`), the Living World view-mode button, or the Omnibar opens the Simulation Runner pre-selected to the active World simulation preset (`living/classic` by default).
- **Omnibar Integration:** Any `action` script in the User Library or Built-in Registry matching the current scale is searchable and runnable directly from the Omnibar (`Run script: Fortify Frontier Burgs`).

---

## 5. Proposed Module & CSS Organization (`src/shell/`)

| Path | Role |
|---|---|
| `src/shell/scripting/script-studio.ts` | Main Script Studio drawer (replaces/absorbs `src/shell/story/studio-panel.ts`), Library Rail, `Write` / `Chain` / `Setup` / `Outline` / `Share` tabs |
| `src/shell/scripting/studio-helpers.ts` | Capability-driven autocomplete, diagnostics helpers, Capture Stage, Pick on Map (evolved from `src/shell/story/studio-helpers.ts`) |
| `src/shell/scripting/chain-editor.ts` | Sequential chain & phased simulation preset editor UI (reorder, enable/disable, `@input` binding, `beatBudget`) |
| `src/shell/scripting/quick-run-modal.ts` | Auto-generated `@input` form, map entity picker, Dry-Run diff list, and Run Log |
| `src/shell/scripting/simulation-runner.ts` | Scale-agnostic Action Plan table, transport clock (`1×`/`4×`), dispatches, and preset selector |
| `src/shell/story/play-session.ts` & `play-hud.ts` | Retained for Interactive Fiction Play Mode, backed by the unified `ScriptRunner` so story scenes can call automation scripts |
| `src/shell/styles/script-studio.css` | Studio layout, Library Rail, editor, autocomplete, diagnostics (replaces `story-studio.css`) |
| `src/shell/styles/script-runner.css` | Quick-Run sheet, Dry-Run diff list, Chain builder rows, and Simulation Runner panel |
| `src/shell/styles/story-hud.css` & `story-dock.css` | Retained for Play Mode HUD & Story Dock |
