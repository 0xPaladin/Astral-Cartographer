# Spec — Story Studio & Play Mode UI/UX (`src/shell/`)

**Created:** 2026-12-08  
**Status:** Draft — UI/UX & shell integration specification (no code implemented yet)  
**Parent Plan:** [interactive-fiction.md](interactive-fiction.md)  
**Companion Specs:** [interactive-fiction-markup.md](interactive-fiction-markup.md), [interactive-fiction-schema.md](interactive-fiction-schema.md)

---

## 1. Design Principles & Shell Compliance

1. **Map-First Stage:** Both Story Studio and Play Mode keep the active Astral Cartographer canvas (`Sector` 2D chart, `System` 3D orrery, `World` 3D globe / 2D map, or `Site` pointmap) live and interactive beside the UI—never buried behind full-screen opaque forms.
2. **Reuse `src/shell/` Primitives (`src/shell/AGENTS.md`):**
   - Modular BEM component stylesheets under `src/shell/styles/` (imported in dependency order by `src/shell/shell.css`), consuming `--ac-*` tokens from `src/shell/styles/tokens.css`.
   - Reuse existing `.astral-panel`, `.astral-drawer`, `.astral-tabs`, `.astral-btn`, `.astral-chip`, `.astral-scalebar`, `.astral-breadcrumb`, `.astral-inspector`, `.astral-form`, and `.astral-modal` blocks.
   - Maintain strict `[hidden]` compliance inside `.astral-shell` and clean listener/overlay teardown on mode transitions.
3. **Clear Mode Separation:** The shell operates in one of three explicit modes: `studio`, `playtest` (Studio-launched preview with debug controls), or `play` (including `playOnly` locked cartridges).

---

## 2. Shell Modes & Boot Flow

### 2.1 Mode Matrix

| Shell Element | `studio` | `playtest` | `play` / `playOnly` |
|---|---|---|---|
| `Create`, `Display`, `Editors` Drawer | Visible | Hidden (toggleable via Debug Strip) | `Create` & `Editors` hidden; safe Display layers only |
| Story Studio Drawer | Openable from the `Scripting` tab / top bar | Minimized ("Back to Studio") | Hidden (`playOnly` strips the Scripting tab completely) |
| Play Mode HUD & Story Dock | Hidden | Visible | Visible |
| Playtest Debug Strip | Hidden | Visible | Hidden |
| Raw GM `note` Tooltips & Map Editors | Visible | Suppressed (optional toggle in debugger) | Suppressed (`spoilerPolicy.hideRawEntityNotes`) |
| `Sector ▸ System ▸ World` Breadcrumb | Full navigation | Full navigation + lead badges | Safe navigation + lead badges |

### 2.2 Title / Cover Card Boot (`playOnly` or Cartridge Load)
When a file opens with `story.meta.playOnly === true` (or the user clicks **Play**):
1. Position the live canvas at `story.meta.coverStage` (spinning 3D globe, glowing sector chart, or 3D orrery).
2. Show a centered glass **Cover Card** (`.astral-modal` / `.astral-panel`):
   - Story Title, Author, Version, and Blurb.
   - **Continue** (enabled if an IndexedDB autosave exists for `story.meta.id`, showing last chapter/tick).
   - **New Story** (starts at `story.meta.entryScene`).
   - **Import Save (`.play.json`)**.
   - **Open in Story Studio** (shown *only* when `playOnly === false`).

---

## 3. Story Studio (Authoring Workspace)

### 3.1 Entry & Layout
- **Entry Point:** A top-level **Scripting** tab in the main drawer, placed after `Editors` and available across all three scales (`Sector`, `System`, and `World`); clicking it opens Story Studio. A quick **Story** pill in the shell header appears whenever the open map/sector carries a `StoryBundle`.
- **Workspace Geometry:** Opens a resizable dark-glass **Studio Drawer** (`460px–580px`, collapsible to an edge strip) docked beside the live map viewport so writers see camera moves, picked entities, and stage previews in real time.

### 3.2 Studio Sub-Tabs (`.astral-tabs`)

#### A. `Write` Tab (Chapters, Script & Map Assist)
Split vertically or horizontally inside the Studio Drawer:
1. **Chapter & Scene Rail (Collapsible):**
   - Ordered list of chapter modules (`+ Chapter`, rename, reorder, delete) with expandable scene lists showing `@pov`, `@stage` scale badge, and diagnostic error dots.
   - Selecting a scene scrolls the editor to `=== scene_id ===`.
2. **Map-Assist Toolbar (Zero-Memorization Authoring):**
   - **Capture Stage:** Reads the current scale (`sector`, `system`, `globe3d`, `world2d`, `pointmap`), camera zoom/target, and active `Layers`, inserting a formatted `@stage ...` line at the cursor.
   - **Pick on Map (Eyedropper):** Switches the canvas cursor to pick mode; clicking any star, planet, burg, marker/anomaly, faction territory, or `pointmap` node inserts `[[entity]]` or `@trigger click <entity>` at the cursor.
   - **Preview Stage:** Flies the live map immediately to the active scene's `@stage` without starting Playtest.
   - **Play from Here:** Launches `playtest` mode starting directly at the current scene.
3. **Markup Editor Pane:**
   - Monospace editor with syntax coloring for sigils (`===`, `@`, `?`, `*`, `+`, `!`, `[[...]]`).
   - **Autocomplete Popover:** Triggered on `@` (directives), `[[` (searchable live `burg`, `system`, `character`, `faction`, `marker`, `province`, `state` items), and `var.` / `clock.` / `pov.actions.`.
   - **Live Diagnostics Footer:** Collapsible problems list powered by the static linter (broken `->` targets, missing map IDs, unknown vars/clocks, unpinned `.sector.gz` dependencies), clicking a diagnostic jumps straight to the line.

#### B. `Setup` Tab (Manifest, Clock, Cast & Declarations)
Structured `.astral-form` sections:
1. **Story Metadata:** Title, Author, Version, Blurb, Entry Scene picker, *Capture Cover Stage* button, `playOnly` lock toggle, and `compiledOnly` strip toggle.
2. **Story Clock:** Unit singular/plural (`watch` / `watches`), `startTick`, `ticksPerCycle`, comma-separated `phases` (`Dawn, Midday, Dusk, Night`), `displayTemplate`, and optional `@roam` travel tick costs.
3. **POV Cast:** Multi-select cast list bound to `pack.history.figures` (with a button to open `CharactersEditor` to author/edit `HeroSheet`s), `allowPlayerPovSwitch` toggle, `perPovKnowledge` toggle, and per-character *Pick Starting Location* button.
4. **Vars, Clocks, Codex & Spoilers:** Editable tables (`table.css`) for initial `vars`, named `clocks`, `codex` entries, and hidden markers / pointmap nodes.

#### C. `Outline` Tab (Macro Scene Index)
- Filterable scene cards grouped by chapter or scale (`Sector`, `System`, `World`, `Site`).
- Displays incoming `<-` references, outgoing `->` targets, `@trigger` badges, and unreachable/broken warnings.
- Clicking a scene card previews its `@stage` on the map and offers **Edit** or **Play from Here**. *(Designed as the direct structural anchor for Phase 5's visual node-graph canvas.)*

#### D. `Publish` Tab (Audit & Export)
- Runs the full cross-chapter linter + `.sector.gz` dependency audit (verifying every `@stage` / `@trigger` target world is either recipe-reproducible or pinned).
- Displays bundle stats (chapters, scenes, world dependencies) and two explicit export buttons:
  - **Save Editable Draft (`.map` / `.sector.gz`)**
  - **Export Play Cartridge (`playOnly`)** — with an optional **Compile & Strip Script Source** checkbox.

---

## 4. Playtest Debug Strip (`playtest` Mode Only)

A slim, collapsible floating toolbar at the top center of the viewport when testing from Studio:
- Live readouts: `sceneId`, `activePov`, `tick`, and active `clocks` with quick `-1 / +1` nudge buttons.
- **State Override Popover:** Inspect and live-edit `vars`, `pov.inventory`, and `worldDeltas`.
- **Trigger & Condition Trace:** Shows why choices or `@roam` pins are currently locked/unlocked.
- **Reset Session** and **Back to Studio** (returns to the exact scene currently playing).

---

## 5. Play Mode HUD (Player Interface)

### 5.1 Top Status Bar (`.astral-panel`)
Compact floating bar along the top edge:
- **Left:** Story Title + current location breadcrumb (`Sector ▸ System ▸ Planet ▸ Site`).
- **Center:** **Story Clock Badge** (e.g., `Day 3 · Evening`) + segmented **Progress Clock Pips** for `visible: true` clocks (with hover tooltip showing clock label and `current / max`).
- **Right:** Action buttons:
  - **Cast / Sheet** (opens active POV `HeroSheet` & relations)
  - **Codex & Log** (opens unlocked lore & scene transcript)
  - **Save / Load** (IndexedDB slots, `.play.json` export/import, Restart)
  - **Studio** *(visible only when `!playOnly`)*

### 5.2 The Story Dock (`scene` & `roam` States)
A dark-glass panel anchored to the right (or bottom-left on narrow viewports) so the focal map target stays unobstructed:

1. **POV Switcher Strip** *(shown when `allowPlayerPovSwitch` is enabled and >1 POV is unlocked)*:
   - Compact portrait chips for unlocked POVs with active-indicator ring and current system/world sub-label. Clicking switches `activePov` and (if `@stage follow_pov` or chapter rule applies) flies the camera to that character.
2. **Scene & Speaker Header:**
   - Displays scene `@title` + POV badge, followed by the active `@speaker` block (character portrait from `pack.history.figures`, name, faction/culture tag, and mood pill).
   - Brief transition flash when `activePov` changes between scenes.
3. **Prose Area:**
   - Clean, comfortable reading measure (`55–65ch`), lightweight Markdown formatting, transmission blockquotes, and interactive `[[entity]]` chips:
     - **Hover:** Pulses the target star, burg, anomaly, or route on the live map/orrery/globe.
     - **Click:** Centers camera or opens a spoiler-safe mini-card (omitting GM `note`s).
4. **Choices & `@check` Resolution:**
   - Sticky (`+`) and one-shot (`*`) buttons; locked choices render muted with a lock icon and reason (`"Requires Clearance 3"`).
   - `@check` choices display the action icon, active POV's die (`d8`), DC, and `Adv`/`Disadv` tag. Selecting a check reveals a crisp inline roll card (`d8 → 7 vs DC 6 · Success`) and transitions to the matching outcome branch (`@success`, `@crit`, `@complication`, `@fail`).
5. **Free-Roam Collapse (`@roam`):**
   - Minimizes the Story Dock into a slim **Explore Bar** at the bottom/corner showing current objective summary, active lead count at this scale, and a **Resume / Switch POV** trigger.

### 5.3 Cross-Scale Navigation & Map Lead Indicators
- **Pulsing `@roam` Pins:** Transient overlay (`src/renderers/overlays/`) draws gentle target rings on stars, planets, burgs, markers, or `pointmap` nodes that have an eligible `@trigger click`. Hovering shows the scene `@title` or lead prompt.
- **Cross-Scale Lead Badges:** The `Sector ▸ System ▸ World` scalebar/breadcrumb displays small glowing dot counts when eligible `@trigger` leads exist on another scale (e.g., `System (2)`), letting players navigate cleanly across scales during `@roam`.
- **Safe Player Layers Drawer:** A minimal **Map Layers** popover lets players toggle safe visual layers (e.g., `Borders`, `Hyperlanes`, `Networks`, `Labels`, `Orbits`) without exposing generation or editing controls.

### 5.4 Player Modals (`.astral-modal`)
- **Cast & POV Sheet Modal:** Inspects active POV's `HeroSheet` (`attributes`, 12 `actions` dice, `resolve`/`stamina`/`injuries`, `inventory`, `abilities`, `xp`) and character/faction relations, plus tabs for other unlocked POVs.
- **Codex & Travel Log Modal:** Two tabs—**Codex** (unlocked `codex` entries grouped by category, with *Focus on Map* buttons) and **Travel Log** (rolling `transcript` of scenes visited, POV switches, and choices made).
- **Save / Load Modal:** Autosave slot + manual browser slots, **Export `.play.json`**, **Import `.play.json`**, and **Restart Story** (with confirmation).

---

## 6. Proposed CSS & Module Structure (`src/shell/`)

Following `src/shell/AGENTS.md` (one component per CSS file, `.astral-*` BEM naming, `--ac-*` tokens):

| Path (Proposed) | Role |
|---|---|
| `src/shell/styles/story-studio.css` | Studio drawer layout, chapter rail, monospace editor, autocomplete popover, diagnostics bar |
| `src/shell/styles/story-dock.css` | Play Mode Story Dock, POV switcher strip, speaker card, `[[entity]]` chips, `@check` roll card, `@roam` explore bar |
| `src/shell/styles/story-hud.css` | Top status bar, Story Clock & progress-clock pips, Playtest debug strip, cover card |
| `src/shell/story/studio-panel.ts` | Story Studio controller (`Write`, `Setup`, `Outline`, `Publish`), Capture Stage & Pick on Map wiring |
| `src/shell/story/play-hud.ts` | Play Mode HUD, Story Dock, POV switcher, Clock pips, and Player Modals (`Cast`, `Codex/Log`, `Save/Load`) |
| `src/shell/story/play-overlays.ts` | `@roam` pulsing trigger highlights and cross-scale lead badges on scalebar/breadcrumb |

*(All CSS files import in dependency order in `src/shell/shell.css` and rely strictly on `src/shell/styles/tokens.css` variables.)*
