# Spec — Interactive Fiction Markup Syntax & AST

**Created:** 2026-12-08  
**Status:** Draft — Syntax & AST contract (no code implemented yet)  
**Parent Plan:** [interactive-fiction.md](interactive-fiction.md)

---

## 1. Design Goals

1. **Readable Like Prose, Structured Like Data:** Authors write chapters in plain UTF-8 text (`.story` / chapter blocks) with minimal sigils and no embedded JavaScript.
2. **Lossless Visual-Editor Parity:** Every directive, condition, choice, and effect compiles 1-to-1 into a typed AST (`SceneNode`, `BeatNode`, `ConditionExpr`, `EffectOp`) so a future node-graph/card editor can parse, edit, and serialize back to clean markup without mangling prose.
3. **Cartography-Native:** First-class syntax for cross-scale `LocationRef`s (`Sector ▸ System ▸ World ▸ Site`), live entity interpolation (`[[burg:7]]`), `HeroSheet` dice checks, multi-POV switching, and author-controlled `tick` clocks.
4. **Static Validation:** Every reference (`-> scene`, `[[entity]]`, `var.*`, `clock.*`, `ActionId`) is statically checkable across all chapters in Story Studio.

---

## 2. File Structure & Chapter Modules

A story bundle contains a manifest (`story.json`) plus one or more ordered **chapter modules**.

### 2.1 Comments & Whitespace
- Line comments: `// comment` (ignored at runtime; preserved as trivia in draft ASTs and stripped when exporting compiled `playOnly` cartridges).
- Block comments: `/* ... */`
- Blank lines separate prose paragraphs inside a scene or choice block.
- Escaping sigils at the start of a prose line or inline token: `\*`, `\?`, `\!`, `\@`, `\+`, `\-`, `\[[`.

### 2.2 Optional Chapter Preamble
Lines before the first `=== scene_id ===` configure chapter defaults:

```text
@chapter title:"Act I: The Kessel Drift" pov:char:14 tags:[act1, kessel]
```

*(Global `vars`, `clocks`, `cast`, and `tick` formatting live in the Story Manifest so all chapters share one schema.)*

---

## 3. Scenes & Header Directives

A scene starts with `=== <scene_id> ===` (`[a-zA-Z_][a-zA-Z0-9_]*`). Scene IDs must be unique within a chapter; cross-chapter jumps may use `chapterId.sceneId` or an unambiguous bare `sceneId`.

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

| Header Directive | Required | Meaning |
|---|---|---|
| `@title "<text>"` | No | Display header / breadcrumb title in the Story Dock. |
| `@pov <charRef\|pov>` | No | Sets `activePov` on scene entry (`char:14` or `character:14`). |
| `@stage <LocationRef>` | No | Moves scale/camera and toggles layers when the scene opens. |
| `@trigger <TriggerSpec>` | No | Registers map, arrival, tick, clock, or POV triggers (repeatable; multiple lines are OR'd). |
| `@priority <int>` | No | Tie-breaker when multiple `@trigger` scenes match the same event (default `0`, higher wins). |
| `@once` | No | Automatically gates all triggers on `!visited(self)`. |
| `@tags [a, b]` | No | Organizational tags for the Story Studio outliner. |

---

## 4. Entity References & Inline Prose Chips

### 4.1 Canonical `EntityRef` Tokens
Used inside `@pov`, `@stage`, `@trigger`, `?` conditions, and `!` effects:

- **FMG Entities (`ENTITY_TYPES`):** `state:<id>`, `province:<id>`, `burg:<id>`, `marker:<id>`, `river:<id>`, `route:<id>`, `feature:<id>`, `zone:<id>`, `journey:<id>`, `market:<id>`, `regiment:<stateId>-<regId>`, `addedLabel:<id>`, `culture:<id>`, `religion:<id>`, `biome:<id>`, `good:<id>`, `faction:<id>`, `character:<id>` (alias `char:<id>`).
- **Astral / Site Refs:** `system:<burgId>` (alias `sys:<burgId>`), `body:"<bodyId>"` (e.g. `"planet-2"`), `node:<nodeId>` / `route:<routeId>` (inside `pointmap`).

### 4.2 Inline Interpolation (`[[...]]`)
Inside prose or choice labels:

- `[[burg:7]]` — prints the entity's current live name and pulses it on the map on hover.
- `[[burg:7|the rust-belt port]]` — prints custom text while still linking/pulsing `burg:7`.
- `[[pov]]` / `[[pov.name]]` — prints the active POV character's name.
- `[[var.ship_name]]` / `[[tick]]` / `[[clock.phase]]` — prints a variable or formatted story clock value.

---

## 5. Cross-Scale Stage Directive (`@stage`)

Maps directly to `LocationRef` across all four scales (`Sector ▸ System ▸ World ▸ Site`):

```text
@stage sector target:burg:12 zoom:4.5 layers:[systems,borders,networks] transition:jump
@stage system system:12 body:"planet-2" focus:"planet-2" layers:[orbits,labels]
@stage globe3d system:12 body:"planet-2" target:burg:7 lat:14.2 lon:-42.5 layers:[natural,political]
@stage world2d system:12 body:"planet-2" target:burg:7 zoom:6.0 layers:[rivers,burgIcons,borders]
@stage pointmap system:12 body:"planet-2" marker:19 node:3
@stage follow_pov zoom:6.0 layers:[burgIcons,borders]
```

- **Standalone `.map` worlds:** Omit `system:` and `body:`.
- **`follow_pov`:** Resolves `activePov`'s current cross-scale location automatically.
- **`transition:`** Optional visual cue (`none | pan | jump | descent`).
- **Mid-scene stage shifts:** Allowed via `! stage <LocationRef>` inside branches or choices.

---

## 6. Triggers (`@trigger`)

Triggers power the **map-driven**, **time-driven**, and **event-driven** halves of the hybrid engine.

| Kind | Syntax | Fires When |
|---|---|---|
| **Map Click (`@roam`)** | `@trigger click <EntityRef> [when <expr>]` | Player clicks that star, burg, marker, or pointmap node during `@roam`. |
| **Scale / Location Arrival** | `@trigger enter <system:N \| body:ID \| pointmapNode> [when <expr>]` | Player navigates into that system, planet, or site node. |
| **Journey Arrival** | `@trigger journey <journey:id> [segment:<n>] [when <expr>]` | A journey reaches the specified segment or completion. |
| **Story Clock Tick** | `@trigger tick <expr> [when <expr>]` | Evaluated after `! tick` advances (e.g., `@trigger tick >= 12 when !var.blockade_broken`, or `@trigger tick % 4 == 0`). |
| **Progress Clock** | `@trigger clock <clockId> <cmp> <n> [when <expr>]` | Evaluated after `! clock.<id>` changes (e.g., `@trigger clock meltdown == 6`). |
| **POV Switch** | `@trigger pov <charRef> [when <expr>]` | Player switches to that POV via the POV Switcher Strip. |

---

## 7. Speakers & Narrative Prose

- **`@speaker <charRef|pov> [(mood)] [as "<title>"]`:** Opens a speaker dialogue block displaying portrait, name, culture/faction badge, and optional mood tag (`tense`, `calm`, `injured`).
- **`@narrator`:** Ends speaker attribution and returns to neutral narration.
- **Formatting:** Supports lightweight inline Markdown (`**bold**`, `*italic*`, `` `mono` ``, `> blockquote / transmission`, and `---` beat divider).

```text
@speaker char:14 (guarded)
"Keep your transponder cold until we clear [[marker:8]]."

@narrator
The deck plates hum beneath your boots.
```

---

## 8. Condition Expressions (`ConditionExpr`) & Branches (`?` / `-`)

Expressions are pure, deterministic, and side-effect free.

### 8.1 Readable Namespaces

- **Story State:** `var.<name>`, `clock.<id>`, `tick`, `clock.phase`, `clock.cycle`
- **Visit State:** `visited(<sceneId>)`, `visit_count(<sceneId>)`
- **Active POV (or explicit `char:<id>`):**
  - Attributes: `pov.might`, `pov.agility`, `pov.wits`, `pov.presence` (`-1..+2`)
  - Action Dice: `pov.actions.<ActionId>` compared against `d4 | d6 | d8 | d10 | d12` (where `ActionId` is one of `strike`, `guard`, `maneuver`, `scout`, `infiltrate`, `survive`, `investigate`, `craft`, `treat`, `persuade`, `deceive`, `command`)
  - Condition & Sheet: `pov.resolve`, `pov.stamina`, `pov.xp`, `pov.injuries.length`, `pov.inventory has "<item>"`, `pov.abilities has "<id>"`
  - Relations: `pov.relations.<state:id|faction:id|char:id>` (`Ally | Friendly | Neutral | Suspicion | Rival | Enemy`)
- **Live Map World:**
  - `state:<id>.diplomacy.<state:<id>>`
  - `burg:<id>.state`, `burg:<id>.pop`, `burg:<id>.capital`, `burg:<id>.port`, `burg:<id>.citadel`, `burg:<id>.walls`, `burg:<id>.temple`, `burg:<id>.plaza`, `burg:<id>.shanty`
  - `faction:<id>.influence`, `faction:<id>.allegiance`
  - `marker:<id>.revealed`, `marker:<id>.delve.status`
  - `pointmap(<marker:id>, <node:n>).visited`, `pointmap(<marker:id>, <route:n>).status`

### 8.2 Operators
- Comparisons: `==`, `!=`, `<`, `<=`, `>`, `>=`, `has`, `in`
- Boolean: `&` (and), `|` (or), `!` (not), `( ... )`
- Arithmetic: `+`, `-`, `*`, `/`, `%`

### 8.3 Conditional Blocks
Blocks use consistent 2-space indentation under `?` / `?:` / `-`:

```text
? var.clearance >= 2 & state:1.diplomacy.state:2 != "Enemy"
  Docking clamps release with a pressurized hiss.
  ! pov.xp +1
?: clock.phase == "Night"
  The berth is unstaffed, but floodlights sweep the gantry.
-
  Automated turrets track your hull.
```

---

## 9. Choices (`*` / `+`) & `HeroSheet` Action Checks

### 9.1 Choice Types
- `*` — **One-shot choice:** hidden automatically after the player selects it once in a playthrough.
- `+` — **Sticky choice:** remains selectable on return visits (ideal for conversation hubs and repeatable actions).

### 9.2 Choice Modifiers & Inline Bodies
```text
* [Plot a course for Haven] -> haven_approach
* ?pov.inventory has "Nav-Cipher" [Transmit fleet codes] -> secret_berth
  ! tick +1
  ! pov.take "Nav-Cipher"
* ?var.clearance >= 3 (locked: "Requires Clearance 3") [Enter the Vault] -> vault_door
* [Hold position and scan the sector] -> @roam
```

- Without `(locked: "...")`, a failed `?` condition **hides** the choice.
- With `(locked: "...")`, the choice stays visible, disabled, with the lock reason displayed.
- Indented lines beneath a choice run *only if chosen*, right before transitioning to `-> target`.

### 9.3 `HeroSheet` Action Check Choices (`@check`)
Maps directly to `ActionCheck` (`action`, `dc`, `advantage`, `disadvantage`, `modifiers`) and `ActionCheckResult` (`success`, `critical`, `complication`) against `activePov`'s `HeroSheet`:

```text
* @check infiltrate dc:6 [Slip past the dock sensors]
  @success -> bay_interior
    You ghost beneath the scanner sweep.
  @crit -> bay_interior
    ! var.found_hatch = true
    You slip past unseen and spot an unguarded maintenance hatch.
  @complication -> bay_interior
    ! clock.alert +1
    You make it inside, though a sensor ping logged your wake.
  @fail -> dock_alarm
    ! clock.alert +2
    ! pov.stamina -1
    A klaxon chirps once before you cut the line.
```

- `@success` and `@fail` are required; `@crit` and `@complication` are optional (falling back to `@success` / `@fail` when omitted).
- Supports optional flags: `adv` (`advantage: true`), `disadv` (`disadvantage: true`), `mod:+2` (`modifiers: 2`), or checking a specific character (`actor:char:14`).

---

## 10. Effects (`!`) & Flow Control (`->`, `@roam`, `@end`)

### 10.1 Story & Clock Effects
- `! set var.<name> = <literal|expr>` (also `+=`, `-=`)
- `! tick +<n>` / `! tick set <n>`
- `! clock.<id> +<n>` / `! clock.<id> -<n>` / `! clock.<id> set <n>`
- `! codex.unlock "<entryId>"`
- `! toast "<message>"`

### 10.2 POV & Character Effects
- `! pov.set <charRef>` (inline POV switch mid-scene)
- `! pov.move <LocationRef>` / `! char:<id>.move <LocationRef>`
- `! pov.give "<item>"` / `! pov.take "<item>"`
- `! pov.ability.add "<id>"` / `! pov.ability.remove "<id>"`
- `! pov.resolve +<n>` / `! pov.resolve -<n>`
- `! pov.stamina +<n>` / `! pov.stamina -<n>`
- `! pov.injure "<injury>"` / `! pov.heal "<injury>"`
- `! pov.xp +<n>`
- `! char:<id>.relation.<state:id|faction:id|char:id> "<Ally|Friendly|Neutral|Suspicion|Rival|Enemy>"`

### 10.3 Map, Visibility, Journey & World Simulation Effects
All world mutations execute through validated FMG model setters and append to the active world's runtime delta journal:

- `! stage <LocationRef>` (mid-scene camera/scale shift)
- `! layers.show [<layerId>, ...]` / `! layers.hide [<layerId>, ...]`
- `! reveal marker:<id> [for pov|all]` / `! hide marker:<id> [for pov|all]`
- `! pointmap.node marker:<id> node:<n> reveal|visit`
- `! pointmap.route marker:<id> route:<n> open|hidden|locked`
- `! journey.reveal <journey:id>` / `! journey.advance <journey:id> segment:<n>`
- `! world.burg.owner <burgRef> <stateRef>`
- `! world.burg.rename <burgRef> "<name>"`
- `! world.burg.pop <burgRef> <n|+n|-n>`
- `! world.burg.building <burgRef> "<citadel|plaza|shanty|temple|walls|port>" <true|false>`
- `! world.state.diplomacy <stateA> <stateB> "<Ally|Friendly|Neutral|Suspicion|Rival|Enemy>"`
- `! world.faction.influence <factionRef> <n|+n|-n>`
- `! world.regiment.move <regimentRef> <burgRef|cell:n>`

### 10.4 Flow Terminators
- `-> <sceneId|chapterId.sceneId>` — Transitions immediately to the target scene.
- `-> @roam` (or `@roam` at end of scene) — Minimizes the Story Dock and enters map-driven exploration with active `@trigger` locations highlighted.
- `-> @end ["<Ending Title>"]` — Completes the story thread and opens the Play Mode ending summary (with Restart / Load options).

---

## 11. AST Shape & Validation Rules

### 11.1 Core AST Summary
Each chapter parses into:
- `ChapterAst`: `{ id, title?, defaultPov?, tags?, scenes: SceneAst[], diagnostics: Diagnostic[] }`
- `SceneAst`: `{ id, title?, pov?, stage?, triggers: TriggerAst[], priority, once, tags?, body: BlockNode[], choices: ChoiceAst[] }`
- `BlockNode`: `ProseNode | SpeakerNode | ConditionBlockNode | EffectNode | JumpNode`
- `ChoiceAst`: `{ id, sticky: boolean, label: InlineNode[], condition?: ConditionExpr, lockedText?: string, check?: ActionCheckSpec, body: BlockNode[], outcomes?: CheckOutcomeMap, target?: TargetRef }`

### 11.2 Static Linter Diagnostics (Run Across All Chapters)
1. **Duplicate Scene ID:** Two scenes with the same `id` in one chapter, or an unqualified `-> id` matching multiple chapters.
2. **Dangling Target:** `-> target` points to a non-existent scene or chapter.
3. **Unknown Symbol:** Undeclared `var.*`, `clock.*`, `ActionId`, or `LayerId`.
4. **Missing Map Entity:** `EntityRef` (`burg:99`, `char:14`, `marker:5`, `system:12`, `body:"planet-9"`) does not exist in the cartridge.
5. **Unpinned Sector Dependency:** `.sector.gz` scene targets a system/world with unsaved/unpinned edits that could drift on load.
6. **Unreachable Scene (Warning):** Scene has no incoming `->` edge, no `@trigger`, and is not `entryScene`.
