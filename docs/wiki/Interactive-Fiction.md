# Interactive Fiction

> **Turn any star sector, solar system, planet, or pointmap into a playable, multi-POV interactive novel—authored directly beside the live map and packed inside `.map` or `.sector.gz` files.**

---

## Overview

Astral Cartographer's **Interactive Fiction** system lets writers build branching stories that treat the world as an active stage rather than static text:

- **Cross-Scale Staging:** Scenes smoothly jump between **Sector** (2D star chart), **System** (3D solar orrery), **World** (3D globe or 2D map), and **Site** (`pointmap`), toggling layers and zooming to landmarks automatically.
- **Hybrid Pacing:** Combine choice-driven scenes with **Free-Roam (`@roam`)** exploration where players click pulsing stars, cities, anomalies, or site nodes on the map to trigger scenes.
- **Multi-POV Ensemble Cast:** Switch viewpoints dynamically across characters in `pack.history.figures`, carrying each character's location, `HeroSheet` stats/dice, inventory, relationships, and optional per-POV map knowledge.
- **Author-Controlled Story Clock:** Time advances strictly through explicit `tick` effects and named progress clocks—`Living World` never alters your plot autonomously behind your back.
- **Live World Mutations Without Spoiling the Map:** Choices can change diplomacy, transfer settlement ownership, reveal hidden markers or pointmap routes, and move regiments. Player mutations save as separate runtime deltas in browser storage or `.play.json` files while your master `.map` / `.sector.gz` stays untouched.
- **Play-Mode Locking:** Share editable drafts with collaborators, or export a **`playOnly`** cartridge that boots straight to the story's Cover Card with creation and GM editors hidden.

---

## Getting Started: Create, Edit, and Play

### 1. Opening Story Studio
Story tools live in the **Editors** tab of the main drawer across every scale (**Sector**, **System**, and **World**):

1. Open the drawer (`Tab`) and switch to **Editors**.
2. Under **Interactive Fiction**, click **Story Studio**.
   - If the open map or sector has no story yet, Story Studio creates a starter bundle with an opening chapter (`01_chapter`) and `=== opening ===` scene.
   - If a story already exists, **Play Story** also appears beside **Story Studio** to launch Play Mode directly.

### 2. Authoring in the `Write` Tab
The **Write** tab keeps the live map visible beside your script:

- **Chapter & Scene Rail (left):**
  - Click **+ Chapter** to add modular chapter files (for example, `01_prologue`, `02_kessel`, `encounters`).
  - Click a chapter ID to edit its script, or click any `=== scene_id ===` link beneath the active chapter to jump the cursor straight to that scene.
  - **Delete Chapter** removes the active chapter when more than one chapter exists.
- **Map-Assist Toolbar (top):**
  - **Capture Stage:** Position the map, 3D orrery, or 3D globe however you like, toggle the layers you want, and click **Capture Stage** to insert the exact `@stage ...` directive at your cursor.
  - **Pick on Map:** Click **Pick on Map**, then click any star system, burg, marker, label, route, zone, or regiment on the canvas to insert `[[kind:id]]` at the cursor (check **as @trigger** to insert `@trigger click kind:id` instead).
  - **Preview Stage:** Jumps the live viewport to the `@stage` of the scene your cursor is currently in.
  - **Play from Here:** Launches **Playtest** mode starting directly at the scene under your cursor.
- **Autocomplete & Live Diagnostics:**
  - Type `@` (directives), `[[` (live burgs, characters, markers, states, factions), `var.`, `clock.`, or `pov.actions.` to open the autocomplete list.
  - The **Diagnostics** bar beneath the editor validates across *all* chapters as you type—catching dangling `->` jumps, duplicate scene IDs, undeclared variables/clocks, unknown `HeroSheet` actions, missing map entities, and unreachable scenes. Click any diagnostic row to jump to that chapter and line.

### 3. Configuring Manifest, Clock & Cast (`Setup` Tab)
Switch to **Setup** to configure story-wide settings:

- **Story Manifest:**
  - **Title**, **Author**, **Blurb**, and **Entry Scene** (the `chapter.scene` started by *New Story*).
  - **Capture Cover Stage:** Saves the current camera/scale as the backdrop behind the Title / Cover Card.
  - **Play Mode Only Lock (`playOnly`):** Boots straight into Play Mode on file load and hides GM/Studio controls.
  - **Strip Source on Publish (`compiledOnly`):** Compiles chapters to AST-only JSON and strips raw script comments/source when exporting a Play Cartridge.
- **Story Clock:**
  - Set **Unit** / **Plural** (`watch` / `watches`, `day` / `days`), **Ticks/Cycle**, and comma-separated **Phases** (`Dawn, Midday, Dusk, Night`).
- **Playable POV Cast:**
  - Check which characters from `pack.history.figures` can act as POVs (click **Characters Editor** to create characters or tune `HeroSheet` stats and portraits).
  - Toggle **Allow POV Switcher Strip** (lets players hop between unlocked POVs from the Story Dock) and **Per-POV Knowledge Fog** (scopes `! reveal ... for pov` and codex entries per character).
- **Variables & Named Clocks:**
  - Declare typed story variables (`boolean`, `number`, `string`) via **+ Var** and segmented countdown/progress clocks via **+ Clock**.

### 4. Reviewing Flow (`Outline` Tab)
Switch to **Outline** to browse every scene across all chapters with its target scale, incoming/outgoing link counts, trigger count, and error count. Filter by name or click **Edit** / **Play from Here** on any card.

### 5. Playtesting & Debugging
When launched from **Play** or **Play from Here**, a floating **Playtest** strip appears at the top-left:
- Nudge **Tick -1 / +1** or click any progress clock's **+1** chip to test time/clock triggers immediately.
- Open **Vars** to toggle booleans or override string/number variables on the fly.
- Check the live runtime delta counter, **Reset** the playthrough, or click **Back to Studio** to return straight to authoring.

---

## Saving, Exporting & Sharing

### Cartridge Files (`.map` and `.sector.gz`)
- **Single-World / Standalone `.map`:** Saving via **Save** (or **Publish**) appends a self-delimiting `__ASTRAL_STORY_V1__:` record to the `.map` file without disturbing vanilla positional map records.
- **Multi-World `.sector.gz`:** Saving via **Save Sector** (or **Publish**) bundles the `StoryBundle` at the top level of the `.sector.gz` archive alongside the sector chart, system overrides, recipes, and pinned snapshots.

### `Publish` Tab & Export Dependency Audit
Before sharing a story, open **Publish**:
1. Review the **Export Dependency & Link Audit**—it verifies all cross-chapter links and checks every `@stage` / `@trigger` world reference in a sector to warn if a referenced planet has unpinned, non-journaled terrain/cell edits or a missing system/body.
2. Choose an export option:
   - **Save Editable Draft:** Downloads your `.map` or `.sector.gz` with full chapter markup so you or another writer can keep editing.
   - **Export Play Cartridge (`playOnly`):** Downloads a locked player edition (`*-play.map` or `*-play.sector.gz`) without altering your open editable draft.

### Player Saves (`.play.json` & Browser Autosaves)
- Opening a `playOnly` cartridge displays the **Cover Card** with **Continue** (when a browser IndexedDB autosave exists for that story ID), **New Story**, and **Import .play.json**.
- Players can manage named browser slots, **Export `.play.json`**, **Import `.play.json`**, or **Restart** at any time from the **Saves** button in the top Play HUD.
- `.play.json` saves store `tick`, progress clocks, variables, visited scenes/choices, POV overlays, and per-world runtime mutations (`worldDeltas`) independently of the cartridge file.

---

## Full Markup Language Guide

Story chapters are plain UTF-8 text organized around scenes (`=== id ===`). There is no embedded JavaScript—every directive, condition, choice, and effect maps cleanly to structured story data.

### 1. Comments & Escaping
```text
// Single-line comment (stripped at runtime)
/* Multi-line
   block comment */

\* Escapes a leading sigil at the start of a prose line (\*, \?, \!, \@, \+, \-)
\[[ Escapes literal double brackets in prose
```

### 2. Optional Chapter Header
Place `@chapter` before the first `===` to tag or set defaults on a chapter:
```text
@chapter title:"Act I: The Kessel Drift" pov:char:14 tags:[act1, kessel]
```

### 3. Scenes & Header Directives
Every scene begins with `=== <scene_id> ===` (`[a-zA-Z_][a-zA-Z0-9_]*`), followed immediately by optional header directives:

```text
=== kessel_arrival ===
@title "Arrival at Kessel"
@pov char:14
@stage system system:12 body:"planet-2" layers:[orbits,labels] transition:jump
@trigger enter system:12 when tick >= 4 & !var.kessel_warned
@priority 10
@once
@tags [kessel, arrival]
```

| Directive | Purpose |
|---|---|
| `@title "<text>"` | Scene title displayed in the Story Dock header. |
| `@pov <charRef>` | Switches `activePov` to a `pack.history.figures` character (`char:14` or `character:14`). |
| `@stage <LocationRef>` | Moves scale/camera and enables layers on scene entry (see §5). |
| `@trigger <spec>` | Registers map-click, arrival, journey, tick, clock, or POV triggers (repeatable; OR'd). |
| `@priority <int>` | Tie-breaker when multiple triggers match the same event (default `0`, higher wins). |
| `@once` | Prevents triggers on this scene from firing more than once per playthrough. |
| `@tags [a, b]` | Organizational tags. |

### 4. Entity References & Inline Interpolation (`[[...]]`)
Entity tokens use `<kind>:<id>`, with shorthands `char:` (`character`) and `sys:` (`system`).

Supported `kind` values:
- Political & Geography: `state`, `province`, `burg`, `culture`, `religion`, `feature`, `zone`, `biome`, `cell`
- Astral & Sites: `system`, `planet`, `marker`, `node`, `route`, `river`, `addedLabel`
- Story, Economy & Military: `character` (`char`), `faction`, `journey`, `market`, `good`, `regiment` (for example `regiment:2-1`)

Inside prose or choice labels:
- `[[burg:7]]` — Renders the entity's current live name; hovering pulses it on the map and clicking focuses it.
- `[[burg:7|the rust-belt port]]` — Displays custom text while keeping the live map link.
- `[[pov]]` / `[[pov.name]]` — Inserts the active POV character's name.
- `[[var.ship_name]]`, `[[tick]]`, `[[clock.phase]]`, `[[clock.alert]]` — Inserts live story values.

### 5. Cross-Scale `@stage` Choreography
`@stage` accepts any scale plus optional `layers:[...]` and `transition:none|pan|jump|descent`:

```text
@stage sector target:burg:12 zoom:4.5 layers:[systems,borders,networks] transition:jump
@stage system system:12 body:"planet-2" focus:"planet-2"
@stage globe3d system:12 body:"planet-2" target:burg:7 lat:14.2 lon:-42.5
@stage world2d system:12 body:"planet-2" target:burg:7 zoom:6.0 layers:[rivers,burgIcons,borders]
@stage world2d target:cell:42 zoom:5
@stage pointmap system:12 body:"planet-2" marker:19 node:3
@stage follow_pov zoom:6.0 layers:[burgIcons,borders]
```

- On standalone single-world `.map` files, omit `system:` and `body:`.
- `@stage follow_pov` flies automatically to the active POV character's current tracked `LocationRef`.

### 6. Triggers (`@trigger`)
All trigger types accept an optional trailing `when <ConditionExpr>`:

```text
@trigger click burg:7 when clock.phase == "Night"
@trigger enter system:12 when tick >= 4 & !var.kessel_warned
@trigger journey journey:1 segment:2
@trigger tick >= 12 when !var.blockade_broken
@trigger tick % 4 == 0
@trigger clock meltdown == 6
@trigger pov char:21
```

- **`click`** triggers populate `@roam` pulsing pins on the map and cross-scale lead badges on the `Sector ▸ System ▸ World` scale bar.
- **`tick`** and **`clock`** triggers evaluate automatically whenever `! tick` or `! clock.<id>` changes.

### 7. Speakers & Prose Formatting
```text
@speaker char:14 (tense) as "Pilot Kael"
"Keep your transponder cold until we clear [[marker:8]]."

@narrator
> Incoming transmission: *All berths locked.*
---
The deck plates hum beneath your boots.
```
- `@speaker pov (calm)` attributes dialogue to whichever POV character is currently active.
- `> ...` renders a callout quote; `---` inserts a horizontal scene divider.

### 8. Conditions (`?` / `?:` / `-`) & Expressions
Conditional blocks use **2-space indentation** under `?` (if), `?:` (else-if), and `-` (else):

```text
? var.clearance >= 2 & state:1.diplomacy.state:2 != "Enemy"
  Docking clamps release with a pressurized hiss.
  ! pov.xp +1
?: clock.phase == "Night"
  The berth is unstaffed, though floodlights sweep the gantry.
-
  Automated turrets track your hull.
```

#### Available Expression Values & Operators
- **Operators:** `==`, `!=`, `<`, `<=`, `>`, `>=`, `has`, `in`, `&` (and), `|` (or), `!` (not), `+`, `-`, `*`, `/`, `%`, `( ... )`.
- **Story & Clock:** `var.<name>`, `flag.<name>`, `tick`, `clock.phase`, `clock.cycle`, `clock.<id>`, `visited(scene_id)`, `visit_count(scene_id)`.
- **Active POV (or explicit `char:<id>`):**
  - Attributes (`-1..+2`): `pov.might`, `pov.agility`, `pov.wits`, `pov.presence`
  - `HeroSheet` Action Dice (`d4`, `d6`, `d8`, `d10`, `d12`): `pov.actions.<action>` (`strike`, `guard`, `maneuver`, `scout`, `infiltrate`, `survive`, `investigate`, `craft`, `treat`, `persuade`, `deceive`, `command`)
  - Condition & Inventory: `pov.resolve`, `pov.stamina`, `pov.xp`, `pov.injuries.length`, `pov.inventory has "Item"`, `pov.abilities has "Ability"`
  - Relations: `pov.relations.state:2 == "Ally"`, `pov.relations.faction:3`, `pov.relations.char:21`
- **Live World & Pointmap State:**
  - `state:<id>.diplomacy.state:<otherId>` (`Ally`, `Friendly`, `Neutral`, `Suspicion`, `Rival`, `Enemy`)
  - `burg:<id>.state`, `burg:<id>.pop`, `burg:<id>.capital`, `burg:<id>.port`, `burg:<id>.citadel`, `burg:<id>.walls`, `burg:<id>.temple`, `burg:<id>.plaza`, `burg:<id>.shanty`
  - `faction:<id>.influence`, `faction:<id>.allegiance`
  - `marker:<id>.revealed`, `marker:<id>.delve.status`
  - `pointmap(marker:<id>, node:<n>).visited`, `pointmap(marker:<id>, route:<n>).status`

### 9. Choices (`*` / `+`) & `HeroSheet` Action Checks (`@check`)
- **`* [Label] -> target`** — **One-shot** choice (hidden once picked).
- **`+ [Label] -> target`** — **Sticky** choice (stays repeatable on revisits).
- **Conditional / Locked Choices:**
  ```text
  * ?pov.inventory has "Cipher" [Broadcast override] -> secret_berth
  * ?var.clearance >= 3 (locked: "Requires Clearance 3") [Enter Vault] -> vault
  ```
- **Pre-jump Choice Body** (2-space indented under the choice):
  ```text
  * [Bribe customs] -> port_haven
    ! tick +1
    ! pov.take "Credit Chit"
  ```
- **`HeroSheet` Action Checks:**
  ```text
  * @check infiltrate dc:6 adv mod:+1 [Slip past dock sensors]
    @success -> bay_interior
      You ghost beneath the scanner sweep.
    @crit -> bay_interior
      ! set var.found_hatch = true
      You slip past unseen and spot an unguarded hatch.
    @complication -> bay_interior
      ! clock.alert +1
      You make it inside, though a sensor ping logged your wake.
    @fail -> dock_alarm
      ! clock.alert +2
      ! pov.stamina -1
      A klaxon chirps once before you cut the line.
  ```
  - `@success` and `@fail` are required; `@crit` and `@complication` are optional.
  - Optional modifiers: `adv` (advantage), `disadv` (disadvantage), `mod:+2` / `mod:-1`, `actor:char:21` (check a specific character instead of `activePov`).

### 10. Effects (`!`) & Flow Terminators (`->`)

#### Story, Clock & UI Effects
- `! set var.<name> = <expr>` (also `+=`, `-=`)
- `! tick +<n>` / `! tick set <n>`
- `! clock.<id> +<n>` / `! clock.<id> -<n>` / `! clock.<id> set <n>`
- `! codex.unlock "<entryId>"`
- `! toast "<message>"`

#### POV & Character Effects
- `! pov.set char:<id>`
- `! pov.move <LocationRef>` / `! char:<id>.move <LocationRef>`
- `! pov.give "<item>"` / `! pov.take "<item>"`
- `! pov.ability.add "<id>"` / `! pov.ability.remove "<id>"`
- `! pov.resolve +<n>` / `-<n>`, `! pov.stamina +<n>` / `-<n>`, `! pov.xp +<n>`
- `! pov.injure "<wounded|shaken|lost>"` / `! pov.heal "<wounded|shaken|lost>"`
- `! pov.relation.<state:id|faction:id|char:id> "<Ally|Friendly|Neutral|Suspicion|Rival|Enemy>"`

#### Map, Pointmap, Journey & World Simulation Effects
- `! stage <LocationRef>`
- `! layers.show [<layerId>, ...]` / `! layers.hide [<layerId>, ...]`
- `! reveal marker:<id> [for pov|all]` / `! hide marker:<id> [for pov|all]`
- `! pointmap.node marker:<id> node:<n> reveal|visit`
- `! pointmap.route marker:<id> route:<n> open|hidden|locked`
- `! journey.reveal journey:<id>` / `! journey.advance journey:<id> segment:<n>`
- `! world.burg.owner burg:<id> state:<id>`
- `! world.burg.rename burg:<id> "<name>"`
- `! world.burg.pop burg:<id> <people>`
- `! world.burg.building burg:<id> "<citadel|plaza|shanty|temple|walls|port>" <true|false>`
- `! world.state.diplomacy state:<id> state:<id> "<Relation>"`
- `! world.faction.influence faction:<id> <0..100>`
- `! world.regiment.move regiment:<stateId>-<regId> <burg:id|cell:id>`

#### Flow Terminators
- `-> scene_id` or `-> chapter_id.scene_id` — Transitions immediately to the target scene.
- `-> @roam` — Minimizes the Story Dock into the **Explore Map** bar and highlights active `@trigger click` pins across scales.
- `-> @end` or `-> @end "Ending Title"` — Ends the story thread and displays the ending summary card.
