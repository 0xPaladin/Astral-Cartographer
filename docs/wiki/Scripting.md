# Scripting

> Automation, simulations, chains and interactive fiction — authored beside the live map and saved with the world.

Astral Cartographer's **Scripting** system lets you write safe, deterministic scripts that read and change the world across every scale:

- **Sector** — star systems, empires, hyperlanes, anomalies, fleets and mobile megaships.
- **System** — planets, moons, belts, structures, polities, routes and portals.
- **World** — states, provinces, burgs, cultures, religions, factions, characters, armies, markets and markers.
- **Site** — pointmap nodes, routes and delve state.

Scripts are plain text, editable in the app, shareable as `.acscript.json` files, and executable without embedding JavaScript. The same engine powers one-off utilities, seasonal simulations, Living World phase chains and interactive stories.

---

## 1. Opening Script Studio

1. Open the drawer (`Tab`) and click **Scripting**.
2. **Script Studio** opens beside the live map.
3. Use the **Story Studio** button in its header to author interactive fiction. Story Studio keeps the older scene/chapter editor and Play Mode workflow.

Script Studio has a **library rail** on the left and a workspace on the right:

| Tab | What it does |
| :--- | :--- |
| **Write** | Edit the script source, fill inputs, run Dry Run / Run / Plan, inspect diagnostics. |
| **Setup** | Title, version, kind, scopes and portability. |
| **Chain** | Add, toggle, reorder or remove pipeline steps. |
| **Outline** | Jump to handlers and story scenes by line. |
| **Share** | Export `.acscript.json`, import packs, pin to the map/sector. |

The rail groups scripts into **Pinned to Map**, **User Library** and **Built-in**. Use **+ Action**, **+ Simulation** and **+ Chain** to create new scripts. Built-ins are read-only: edit them and the app forks a user copy automatically.

---

## 2. Quick Start: Your First Action

Create **+ Action**, then use this script:

```text
@script id:"user/repair-walls" kind:action scopes:[world2d,globe3d] portable:true
@input burg: entity label:"Burg"
@output repaired: boolean = false

@run
! world.burg.setBuilding $burg "walls" true
! set output.repaired = true
```

In **Write**:

1. Fill the **Burg** input (for example `7` or `burg:7`).
2. Click **Dry Run** to preview the effects without changing the map.
3. Click **Run** to apply them.
4. Click **Save** to keep the script in your browser library; **Pin** stores it with the current map or sector.

The result panel shows outputs, effects and any error.

---

## 3. Script Types

| Kind | Purpose | Entry points |
| :--- | :--- | :--- |
| **Action** | One-shot automation with a form. | `@run`, `! call` |
| **Simulation** | Tick- or event-driven rules, optionally emitting Action Plan proposals. | `@run`, `@plan`, `@on` |
| **Pipeline** | A chain of other scripts, sequential or phased. | `Chain` tab |
| **Story** | Interactive fiction with scenes, choices and POVs. | Story Studio / Play Mode |

A script declares its type with `@script`:

```text
@script id:"user/frontier-audit" kind:simulation scopes:[world2d,globe3d] portable:true
```

- `id` — unique script id. Use `user/...` for your own scripts.
- `kind` — `action`, `simulation`, `pipeline` or `story`.
- `scopes` — where it may run: `sector`, `system`, `world2d`, `globe3d`, `pointmap`.
- `portable` — when `true`, the linter warns about hardcoded entity ids such as `burg:7`.

---

## 4. Inputs, Outputs and Stores

```text
@input minPop: number = 5000 label:"Minimum Population" min:0
@input onlyState: state? label:"Limit to State"
@input dryRun: boolean = false
@output fortified: number = 0
@store lastRunTick: number = 0
```

| Declaration | Meaning |
| :--- | :--- |
| `@input name: type [= default]` | A value shown in the Run form. Add `?` to make it optional; types are `boolean`, `number`, `string` and `entity` (or a specific entity kind such as `state?`, stored as `entity`). |
| `@output name: type [= default]` | A value returned to the caller or shown in the result panel. |
| `@store name: type [= initial]` | Session-persistent script state; read with `store.name`, write with `! set store.name = ...`. |

Useful input options: `label:"..."`, `min:`, `max:`, `choices:[a,b,c]`.

Read inputs in expressions as `input.minPop`, `input.onlyState`; use `$name` only for locals created by `let`, `for` or a call result.

---

## 5. Handlers: `@run`, `@plan`, `@on`, `@schedule`

| Handler | When it runs |
| :--- | :--- |
| `@run` | Manual **Run**, `! call`, or a pipeline step. |
| `@plan` | **Plan** in Script Studio, or a simulation planning pass. |
| `@on event` | When `! emit event` fires in the same script, or when the app delivers `sector:generated` to a pinned script. |
| `@schedule` | Reserved for timed execution; parsed and stored, no clock driver yet. |

```text
@on burg:captured when payload.to != payload.from
  ! set output.lastCapture = payload.burg
```

A handler body is the indented block beneath it. Multiple handlers can live in one script.

---

## 6. Reading the World: Queries

Queries select live records and are safe to run at any scale:

```text
let $targets = query.burgs where it.pop >= input.minPop & !it.removed order by it.pop desc top 10
```

The shape is:

```text
query.<collection> [where <expr>] [order by <expr> asc|desc] [top <n>]
```

Inside `where` and `order by`, `it` is the current record.

Available collections include:

| Scale | Collections |
| :--- | :--- |
| Sector | `systems`, `empires`, `sectors`, `hyperlanes`, `anomalies`, `fleets`, `networks`, `vessels` |
| System | `bodies`, `planets`, `moons`, `belts`, `structures`, `systemPolities`, `systemCultures`, `systemRoutes`, `portals` |
| World | `states`, `provinces`, `burgs`, `cultures`, `religions`, `factions`, `characters`, `regiments`, `markers`, `routes`, `zones`, `journeys`, `markets`, `goods` |
| Site | `pointmapNodes`, `pointmapRoutes` |

`it` is the record itself. Read its own fields (`name`, `i`, `removed`, `population`, `state`, `culture`, `area`, `hidden`, `status`, `influence`, `role`, `kind`, `x`, `y`) or the aliases every entity shares: `pop` for a system's `population`, `revealed` for the opposite of `hidden`, and a state's `diplomacy.state:N`.

### Entity references

Entity tokens use `<kind>:<id>`:

```text
state:1  province:4  burg:7  marker:19  faction:3  character:14
system:12  planet:"planet-2"  structure:"station-1"  vessel:"ark-1"  node:3
```

Inside prose, `[[burg:7]]` prints the live name; `[[burg:7|the old port]]` keeps the link but uses custom text.

---

## 7. Local Values, Loops and Conditions

```text
let $threshold = input.minPop * 1.2
let $capital = state:1.capital

for $b in $targets
  ? $b.pop >= $threshold & !$b.walls
    ! world.burg.setBuilding $b "walls" true
    ! set output.fortified += 1
  -
    ! set output.skipped += 1
```

- `let $name = <expr>` creates a local.
- `for $item in <list>` iterates a query or list.
- `? <condition>` / `?:` / `-` branch on conditions with two-space indentation.
- `! break` and `! continue` control loops.

Read local fields with `$name.field`; use `it` inside queries. A record a query or loop yields can be passed straight to a verb or a `! call`: it is addressed by its id.

### Conditions and expressions

Supported operators: `==`, `!=`, `<`, `<=`, `>`, `>=`, `has`, `in`, `&`, `|`, `!`, `+`, `-`, `*`, `/`, `%`, and parentheses.

Built-ins:

| Function | Result |
| :--- | :--- |
| `count(list)` / `exists(list)` | Length / whether any record matches |
| `first(list)` / `last(list)` | First or last record |
| `sum(list, expr)` / `avg(list, expr)` | Sum or average over a mapped field |
| `min(list)` / `max(list)` | Smallest or largest value |
| `clamp(x, lo, hi)`, `floor(x)`, `round(x)`, `abs(x)` | Numeric helpers |
| `contains(list, value)` | Membership |

### Deterministic randomness

```text
! set output.roll = rng.int(1, 6)
! set output.lucky = rng.chance(0.25, "luck")
! set output.pick = rng.pick($targets, "pick")
```

`rng.float()`, `rng.chance(p)`, `rng.int(min,max)`, `rng.pick(list)` and `rng.weighted(pairs)` are seeded from the script, tick and call order, so replays are reproducible.

---

## 8. Changing the World

Capabilities are typed verbs. Named arguments are preferred in documentation; the DSL also accepts positional arguments in schema order. Arguments may be literals or variables; a call runs the same either way:

```text
! world.burg.setBuilding $b "walls" true
! world.state.setRelation state:1 state:2 "Enemy"
! world.marker.setHidden marker:19 false
! world.faction.setInfluence faction:3 85
! world.regiment.move regiment:1-0 burg:7
```

A verb the app does not register is an `UNKNOWN_CAPABILITY` diagnostic and fails the run. A verb that belongs to another scale is refused the same way: a Sector call does not run while a planet is open.

Common families:

| Prefix | Examples |
| :--- | :--- |
| `world.burg.*` | `rename`, `setPopulation`, `setBuilding`, `setOwner` |
| `world.state.*` | `rename`, `setRelation`, `setForm`, `declareWar`, `carveZone` |
| `world.faction.*` | `setInfluence` |
| `world.marker.*` | `setHidden` |
| `world.journey.*` | `setHidden` |
| `world.regiment.*` | `move` |
| `sector.*` | `setPremise`, `generate`, `vessel.*`, `anomaly.revealAll` |
| `system.structure.*` | `rename`, `setStatus`, `setNotes`, `remove`, `activateAll` |
| `site.node.*` | `reveal`, `hide`, `visit` |
| `site.route.*` | `setStatus` |
| `living.phase.*` | One capability per Living World phase, e.g. `living.phase.background.armies` |

**Dry Run** sends every capability through the sandbox sink: it records the proposed effects and labels without applying them.

### Premises and sector generation

Apply a [premise](Premises.md) by preset id or by a JSON ruleset, then regenerate:

```text
! sector.setPremise "besieged"
! sector.setPremise '{"oneEmpirePerCulture":true,"atWar":{"share":0.5}}'
! sector.generate
```

`sector.setPremise` stores the rules for the next generation (it does not regenerate by itself). `sector.generate` starts a sector regeneration from the stored options and premise; the run returns before the map finishes, so later steps do not wait for it.

`world.state.setForm` and `world.state.declareWar` are positional:

```text
! world.state.setForm state:1 "Kingdom"
! world.state.declareWar state:1 state:2
! world.state.carveZone state:1 state:2 2 "Buffer"
```

`carveZone` releases a `width`-cell band (1–5) from both sides of the shared border and stores it as a **Neutral Zone**; later expansions skip it. The optional fourth argument names the zone.

### Story and clock effects

```text
! set var.clearance = 2
! set output.fortified = 4
! set store.lastRunTick = tick
! tick +1
! clock.alert +2
! codex.unlock "relay"
! toast "The district is fortified."
! stage sector target:burg:7 zoom:4 layers:[systems]
```

---

## 9. Calling Other Scripts

```text
! call utils/fortify-burg(burg: $b, walls: true) -> $result
! set output.fortified += $result.fortified
```

- The callee receives named inputs and returns its `@output` values.
- Calls inherit the current mode (Run / Dry Run / Plan), scope and host.
- Recursive calls and deep chains are guarded.

Pipelines are the visual version of calls: a **Chain** has ordered steps, each a reference to another script. Use **Chain** to add a script, toggle it, reorder it, or remove it.

A **phased** chain groups steps into phases (used by the Living World preset). Phased steps can be toggled; the phase order is shown in the Chain tab.

---

## 10. Events

```text
! emit burg:captured burg:7 from:1 to:2

@on burg:captured when payload.to != payload.from
  ! set output.lastCapture = payload.burg
```

`! emit` records an event and fires matching `@on` handlers in the same script. Event chains are capped to prevent loops. Payload values are available as `payload.*` and as bare locals inside the handler.

The app delivers one event of its own: after a sector chart finishes generating, every **pinned** script's `@on sector:generated` runs. The payload carries `seed`, `systems`, `empires` and `zones` (counts). A handler can reshape the next sector with the generation and state verbs; a failing handler is logged and the other pinned scripts still run.

```text
@on sector:generated when payload.zones == 0
  ! world.state.carveZone state:1 state:2 2 "Buffer"
```

Only pinned scripts receive the event; user-library scripts that are not pinned do not run on their own.

---

## 11. Action Plans

A simulation can forecast work without applying it:

```text
@plan phase:default
propose id:"revolt" actor:province:4 kind:"province" action:"Uprising" target:province:4 score:95 reason:"stability below 30"
  ! living.phase.rebellions
```

- **Plan** runs `@plan`, collects `propose` rows and leaves their bodies unexecuted.
- The Write tab shows the plan rows with action, score and reason.
- **Resolve Plan** runs the same proposals with bodies enabled and capabilities in commit mode.
- `@on` proposals and story scenes can also use proposals through the same runtime.

The Living World's **Action Plan** editor remains the full row-level table (pause, edit, promote, revert). Its **Scripts** button opens the `living/classic` preset.

---

## 12. Interactive Fiction

Stories are scripts with **scenes**. Open **Story Studio** from Script Studio to edit them and use Play Mode.

```text
@script id:"kessel-drift" kind:story
=== arrival ===
@title "Arrival"
@pov char:14
@stage system system:12 body:"planet-2"
@speaker char:14 (tense)
The relay above [[burg:7]] blinks red.

* [Land quietly] -> landing
  ! tick +2
* ?pov.inventory has "Cipher" [Transmit codes] -> secret_berth
```

Core story syntax:

| Syntax | Meaning |
| :--- | :--- |
| `=== scene_id ===` | Start a scene. |
| `@title`, `@pov`, `@stage`, `@trigger`, `@priority`, `@once`, `@tags` | Scene headers. |
| `@speaker ref (mood)`, `@narrator` | Dialogue attribution. |
| `?` / `?:` / `-` | Conditional prose and effects. |
| `*` / `+` | One-shot / sticky choice. |
| `* @check infiltrate dc:6 [Try the hatch]` | HeroSheet action check with `@success`, `@crit`, `@complication`, `@fail` outcomes. |
| `-> scene`, `-> @roam`, `-> @end` | Jump, map exploration, or ending. |

Stories can call automation scripts, use queries, loops and proposals exactly like other scripts. Player progress is stored in `.play.json` / IndexedDB; the `.map` or `.sector.gz` remains the cartridge.

---

## 13. Built-In Scripts

Open Script Studio → Built-in to browse these starting points.

### Utilities

| Script | Scale | What it does |
| :--- | :--- | :--- |
| `builtin/fortify-burg` | World | Raise or lower walls on one burg. |
| `builtin/fortify-frontier` | World | Chain example calling `fortify-burg`. |
| `builtin/reveal-marker` | World | Reveal or hide a marker. |
| `builtin/plot-course` | Sector | Send a megaship on a course. |
| `builtin/advance-transits` | Sector | Advance every in-transit megaship. |
| `builtin/reveal-anomalies` | Sector | Reveal hidden sector anomalies. |
| `builtin/activate-structure` | System | Set one structure active. |
| `builtin/commission-structures` | System | Activate every structure under construction. |
| `builtin/visit-site-node` | Site | Mark a pointmap node visited. |

### Living World

| Script | Scale | What it does |
| :--- | :--- | :--- |
| `living/classic` | World | Four-phase Living World chain: Calendar, Background Sync, Active Operations, Post-Tick. |
| `living/calendar`, `living/background-*`, `living/rebellions`, `living/schemes`, `living/notable`, `living/eschaton`, `living/plan` | World | One phase each; toggle or swap them. |
| `living/sector-classic` | Sector | Starter Sector tick: transits and anomaly reveals. |
| `living/system-classic` | System | Starter System tick: commission structures. |

Toggling a phase and clicking **Apply to Living World** changes the running seasonal preset. `Living.getPreset()`, `Living.setPreset()`, `Living.resetPreset()` and `Living.getActionPlan()` are available from the console.

---

## 14. Saving and Sharing

| Where | What is stored |
| :--- | :--- |
| User Library | Browser IndexedDB; available across maps. |
| Pinned | Inside the open `.map` / `.sector.gz` workspace. |
| `.acscript.json` | Standalone shareable pack: entry script plus its resolvable non-builtin dependencies. |
| `.map` | `__ASTRAL_SCRIPTS_V1__:` trailer, beside the legacy story trailer. |
| `.sector.gz` | Optional top-level `scripts` bundle. |

**Export**: Share tab → **Export .acscript.json**. Dependencies are bundled automatically; built-ins are not duplicated.

**Import**: Share tab or library rail → **Import**, then choose a `.acscript.json` file. Built-in ids are skipped; user scripts are imported or overwritten.

Stories keep their own `.play.json` save contract; scripting packs and story cartridges coexist in the same file.

---

## 15. Diagnostics and Troubleshooting

The diagnostics bar under the editor links each problem to its line. Common codes:

| Code | Meaning / fix |
| :--- | :--- |
| `UNKNOWN_CAPABILITY` | The verb is not registered. Check the family and spelling. |
| `UNKNOWN_CALL_TARGET` | `! call` points at a script that is not in the library or pinned workspace. |
| `UNBOUND_LOCAL` | `$name` is used outside its `let`, `for` or call-output scope. |
| `LOOP_CONTROL_OUTSIDE_LOOP` | `! break` / `! continue` used outside a `for`. |
| `PORTABLE_HARDCODED_ENTITY` | A portable script hardcodes an id; use an input or query. |
| `PROPOSE_IN_DIRECT_SCRIPT` | `propose` belongs in a simulation `@plan` handler. |
| `MISSING_ENTITY` / `UNKNOWN_VAR` / `UNKNOWN_CLOCK` | A story reference or declaration does not exist. |

Dry Run is the safest way to test an unfamiliar script. If a capability reports **not attached**, the current view does not supply that scale's host (for example a Sector edit while no sector chart is open).

---

## 16. Reference: Directives at a Glance

```text
@script id:"..." kind:action|simulation|pipeline|story scopes:[...] portable:true
@input name: type [= default] [label:"..."] [min:n] [max:n] [choices:[...]]
@output name: type [= default]
@store name: type [= initial]

@run
@on event [when expr] [priority:n]
@plan [phase:name]
@schedule

let $name = expr
for $item in expr
propose id:"..." actor:expr action:"..." target:expr score:n reason:"..." [budget:"..."] [editable:true]

! set var.name = expr      ! set output.name = expr      ! set store.name = expr
! tick +n                  ! tick set n
! clock.id +n              ! clock.id set n
! call scriptId(name: expr) -> $result
! emit event key:expr
! <capability> args...
-> scene | -> @roam | -> @end
```

For implementation details and future plans, see `docs/plans/automation-scripts.md` and its sub-specs.