# Spec — Unified Script DSL v2, AST & Linter

**Created:** 2026-12-11  
**Status:** DSL v2 implemented in Phase 3 — handlers, queries, loops, locals, RNG, calls, events, proposals and portable linting are live; budget/standby selection is Phase 5  
**Parent Plan:** [automation-scripts.md](automation-scripts.md)  
**Companion Specs:** [automation-scripts-schema.md](automation-scripts-schema.md), [interactive-fiction-markup.md](interactive-fiction-markup.md)

---

## 1. Design Goals

1. **100% Backwards Compatible With Interactive Fiction:** Every valid `.story` chapter defined in [interactive-fiction-markup.md](interactive-fiction-markup.md) parses and runs unchanged under DSL v2.
2. **Policy-in-Scripts, Math-in-Primitives:** Give authors expressive control over entity selection, filtering, scoring, weights, branching, orchestration, proposals, and events—without embedding arbitrary JavaScript or reimplementing Voronoi/combat math in text.
3. **Stories & Automations Share One Language:** Interactive Fiction scenes can use `let`, `query.*`, `for`, `rng.*`, `! call`, and `! emit`; automation scripts can reuse the exact same entity refs (`[[burg:$b]]`), expressions, clocks, and world verbs.
4. **Lossless AST ↔ Text Round-Tripping:** Every new construct compiles 1-to-1 into typed AST nodes and serializes back to clean source text, preserving Phase 5 visual-editor parity.
5. **Cross-Scale & Portable by Default:** First-class queries and entity kinds across `Sector ▸ System ▸ World ▸ Site`, plus static `portable: true` linting that catches accidental hardcoded map IDs.

---

## 2. Script Header & Declarations

A script module can declare its metadata, inputs, outputs, dependencies, and persistent state before its blocks/handlers/scenes:

```text
@script id:"utils/fortify_frontier" kind:action scopes:[world2d, globe3d] portable:true
@title "Fortify Frontier Burgs"
@description "Builds walls on border settlements above a population threshold."

@input minPop: number = 5000 label:"Minimum Population" min:0
@input onlyState: state? label:"Limit to State (optional)"
@input dryLimit: number = 10 label:"Max Burgs to Fortify" min:1 max:100

@output fortified: number = 0
@output totalCost: number = 0

@store lastRunTick: number = 0
@uses [world.burg.setBuilding, chronicle.news]
```

| Directive | Purpose |
|---|---|
| `@script id:"..." kind:action\|simulation\|story scopes:[...] portable:true\|false` | Module identity, primary mode, valid scales (`sector`, `system`, `world2d`, `globe3d`, `pointmap`, `any`), and portability lint rule. |
| `@input <name>: <type>[?] [= <default>] [label:"..."] [min:N] [max:N] [choices:[...]]` | Declares a typed runtime input. Drives auto-generated Quick-Run UI forms and validates `! call` arguments. |
| `@output <name>: <type> [= <default>]` | Declares a structured return value accessible to parent scripts and chained pipeline steps. |
| `@store <name>: <type> [= <default>]` | Declares namespaced persistent script state (`store.<name>`), saved with the world/sector. |
| `@uses [<capId>, ...]` | Optional explicit capability declaration (also inferred statically by the validator for security/permission summaries). |

Supported parameter & variable types: `boolean`, `number`, `string`, `entity` (or any specific entity kind: `state`, `province`, `burg`, `faction`, `character`, `regiment`, `marker`, `system`, `body`, `belt`, `structure`, `vessel`, `route`, `node`), `location`, `list<T>`, and optional `T?`.

---

## 3. Entry Blocks: Handlers (`@on`, `@run`, `@plan`) & Scenes (`=== id ===`)

DSL v2 adds three headless entry headers alongside Interactive Fiction's `=== scene_id ===`:

| Entry Header | Used By | Behavior |
|---|---|---|
| `@run` | `action` scripts | Main entry point for manual run, `! call`, or sequential pipeline step. |
| `@on <event> [when <expr>] [priority:N]` | `simulation`, `story`, `action` | Event listener triggered by `! emit` or app lifecycle events (`tick:season`, `tick:spring`, `burg:captured`, `war:declared`, `vessel:arrived`, `map:generated`, etc.). |
| `@plan [phase:<name>] [when <expr>]` | `simulation` scripts | Runs during the planning pass to emit `propose` rows into the Action Plan without mutating world state yet. |
| `=== <scene_id> ===` | `story` scripts | Interactive scene beat with `@pov`, `@stage`, `@trigger`, prose, choices, and `@roam` (unchanged from IF v1, now able to use all DSL v2 blocks). |

Multiple handlers may coexist in one script module (e.g., a `simulation` script with `@plan` to forecast rows and `@on tick:resolve` to finalize cleanup, or a `story` chapter with `@on burg:captured` updating story clocks).

---

## 4. Local Variables (`let`), Collections & Queries

### 4.1 Local Bindings
Locals use `$name` sigils so they are visually distinct from persistent `var.*`, `store.*`, `input.*`, and `output.*`:

```text
let $threshold = input.minPop * 1.2
let $capital = $state.capital
let $borderBurgs = query.burgs where !it.removed & !it.walls & it.pop >= $threshold
```

- `$name` is lexically scoped to its enclosing handler/scene/loop block.
- Entity locals carry typed `EntityRef`s and support dot access (`$b.pop`, `$b.state.name`, `$b.owner.stability`) and inline interpolation (`[[burg:$b]]` or `[[$b]]`).

### 4.2 Query Expressions (`query.<collection>`)
Queries read live collections through Tier 1 registered Query providers (see [automation-scripts-schema.md](automation-scripts-schema.md)):

```text
query.<collection>
  [in <scopeRef>]
  [where <ConditionExpr>]
  [order by <ConditionExpr> [asc | desc]]
  [top <numberExpr>]
```

- Inside `where` and `order by`, `it` refers to the current element.
- Built-in aggregate/collection functions (pure, deterministic):
  - `count(<list>)`, `exists(<list>)`, `first(<list>)`, `last(<list>)`
  - `sum(<list>, <expr>)`, `avg(<list>, <expr>)`, `min(<a, b>)`, `max(<a, b>)`, `clamp(<x, lo, hi>)`, `floor(<x>)`, `round(<x>)`, `abs(<x>)`
  - `contains(<list>, <val>)` (alias of `has`)

### 4.3 Cross-Scale Entity Kinds & Collections
Extends `STORY_ENTITY_KINDS` (`src/types/story.ts`) with full Sector & System coverage:

| Scale | Collections (`query.*`) | Entity Kinds |
|---|---|---|
| **Sector** | `systems`, `empires`, `sectors`, `hyperlanes`, `networks`, `vessels`, `anomalies`, `fleets` | `system`, `state`, `province`, `route`, `network`, `vessel`, `marker`, `regiment` |
| **System** | `bodies`, `planets`, `moons`, `belts`, `structures`, `systemPolities`, `systemCultures`, `systemRegions`, `systemRoutes`, `portals` | `body`, `planet`, `moon`, `belt`, `structure`, `systemPolity`, `systemCulture`, `systemRegion`, `systemRoute`, `portal` |
| **World** | `states`, `provinces`, `burgs`, `cultures`, `religions`, `factions`, `characters`, `regiments`, `schemes`, `markers`, `routes`, `zones`, `journeys`, `markets`, `goods` | All existing 21 `STORY_ENTITY_KINDS` + `scheme` |
| **Site** | `pointmapNodes`, `pointmapRoutes` | `node`, `route` |

---

## 5. Iteration (`for`) & Deterministic RNG (`rng.*`)

### 5.1 Loops (`for ... in ...`)
Uses the same 2-space indentation rule as `?` / `?:` / `-`:

```text
for $b in query.burgs where !it.removed & !it.walls & it.pop >= input.minPop order by it.pop desc top input.dryLimit
  ? input.onlyState == null | $b.state == input.onlyState
    ! world.burg.setBuilding $b "walls" true
    ! set output.fortified += 1
```

- Supports `break` and `continue` inside loop bodies (`! break`, `! continue`).
- Runtime enforces a safety ceiling (`MAX_LOOP_ITERS = 2000` per loop) to prevent accidental hangs; per-cell work must always call a Tier 1 primitive instead of looping over cells.

### 5.2 Deterministic RNG Functions
All randomness goes through seeded `createRng` streams derived from `(worldSeed, tick, scriptId, tag, salt)`:

- `rng.float(tag, salt?)` → `[0, 1)`
- `rng.chance(prob, tag, salt?)` → `boolean`
- `rng.int(min, max, tag, salt?)` → integer in `[min, max]`
- `rng.pick(list, tag, salt?)` → deterministic element or `null`
- `rng.weighted(list, weightExpr, tag, salt?)` → weighted pick

---

## 6. Action Plan Proposals (`propose`)

Powers Living World's **Plan → Inspect/Edit/Pause → Resolve** workflow and dry-run previews for any simulation script:

```text
@plan phase:always_run
for $prov in query.provinces where !it.removed & it.stability < 30 & !it.hasFullGarrison
  let $score = 95 - $prov.stability
  propose id:"rebellion_ignite" actor:$prov kind:"province" action:"Uprising erupts" target:$prov score:$score reason:"stability < 30 without garrison"
    ! living.rebellion.ignite $prov
    ! emit event:"rebellion:ignited" province:$prov state:$prov.state
    ! chronicle.news "Uprising erupts in [[province:$prov]]!" actor:$prov
```

- When evaluated in **`plan` mode**, `propose` does **not** execute its indented body; instead, it emits a structured `PlannedAction` record (capturing its bound locals and deferred body AST or compiled ops) into the active `ActionPlan`.
- When the user clicks **Step / Resolve**, every non-paused `PlannedAction` executes its body in phase/score order (re-validating conditions if the world moved on).
- Optional `editable:true options:living.stateAgendaOptions($state)` links editable Action Plan dropdowns directly to Tier 1 option/target providers (preserving `LivingPlanEditor`'s inline Action & Target selects).
- Optional `budget:"director"` tags proposals that compete for the preset's `beatBudget` (overflowing candidates become `standby` rows, promotable by the user!).

---

## 7. Chaining, Calls & Events (`! call`, `! emit`)

### 7.1 Direct Script Calls
```text
! call utils/fortify_frontier(minPop: 8000, onlyState: $s) -> $res
? $res.fortified > 0
  ! chronicle.news "[[state:$s]] fortified [[$res.fortified]] frontier towns."
```
- Arguments are type-checked statically against the callee's `@input` declarations when available in the library/bundle.
- Calls inherit the caller's mutation sink (`commit` / `plan` / `sandbox`), RNG seed namespace, and transaction log.
- Runtime guards recursion depth (`MAX_CALL_DEPTH = 16`).

### 7.2 Event Emission & Hooks
```text
// Emitter (e.g., living/armies-tactical or a Story scene)
! emit burg:captured burg:$b from:$oldState to:$newState

// Listener (any independent user script loaded in the active workspace)
@on burg:captured when $to != $from
  let $refugees = floor($burg.pop * 0.1)
  ? $refugees > 0
    ! living.population.migrate from:$burg toState:$from amount:$refugees
    ! chronicle.news "Refugees flee [[burg:$burg]] after its capture by [[state:$to]]."
```
- Event payload fields bind directly as locals (`$burg`, `$from`, `$to`) inside the `@on` handler.
- Runtime enforces `MAX_EVENT_CHAIN = 32` to prevent infinite event ping-pong.

### 7.3 Mixing Automation Inside Interactive Fiction Scenes
An IF scene can freely use DSL v2 constructs without leaving `.story` syntax:

```text
=== siege_aftermath ===
@pov char:14
@stage world2d target:burg:7 zoom:6

The banners of [[state:2]] rise above the broken barbican.

! world.burg.setOwner burg:7 state:2
! emit burg:captured burg:7 from:state:1 to:state:2
! call utils/fortify_frontier(minPop: 3000, onlyState: state:2) -> $work

? $work.fortified > 0
  Engineers are already raising timber palisades across [[$work.fortified]] nearby towns.

* [Advance one season and let the realm react] -> next_season
  ! tick +1
  ! call living/economy-sync()
```

---

## 8. AST Extensions & Static Validation Rules

### 8.1 New AST Nodes (`src/types/scripting.ts`, extending `src/types/story.ts`)
- **`ScriptModuleAst`:** `{ id, kind, scopes, portable, title?, description?, inputs: InputDecl[], outputs: OutputDecl[], stores: StoreDecl[], uses: string[], handlers: HandlerAst[], chapters: ChapterAst[], diagnostics: StoryDiagnostic[] }`
- **Extended `ConditionExpr`:** adds `null` literal, `local` (`$ident`), `query` (`QueryExpr`), `call` (generalized to pure builtins + `rng.*` + Tier 1 read queries).
- **Extended `BlockNode`:** adds `let` (`{ name, value: ConditionExpr }`), `for` (`{ itemVar, iterable: ConditionExpr, body: BlockNode[] }`), `propose` (`{ proposalId, actor?, kind?, action, target?, score?, reason?, budget?, editable?, body: BlockNode[] }`), `loopControl` (`"break" | "continue"`).
- **Extended `EffectOp`:** adds `capability` (`{ id: string, args: Record<string, ConditionExpr> | ConditionExpr[] }`), `call` (`{ scriptId: string, args: Record<string, ConditionExpr>, assignTo?: string }`), `emit` (`{ event: string, payload: Record<string, ConditionExpr> }`), `setStore` / `setOutput`.

### 8.2 New Static Linter Diagnostics (Added to `if-validator.ts`)
1. **`PORTABLE_HARDCODED_ENTITY` (Warning/Error):** When `portable: true`, flags literal map IDs like `burg:7` or `char:14` (suggesting `@input` or `query.*`).
2. **`UNKNOWN_CAPABILITY` (Error):** `! domain.verb` or `query.collection` is not registered in Tier 1 `CapabilityRegistry`.
3. **`CAPABILITY_SCALE_MISMATCH` (Warning):** Script declares `scopes:[sector]` but invokes a `world2d`-only capability (unless inside an explicit cross-scale `@stage` / world scope).
4. **`CAPABILITY_ARG_TYPE` (Error):** Static argument count/type mismatch against the capability's Zod parameter schema.
5. **`UNKNOWN_CALL_TARGET` / `CALL_ARG_MISMATCH` (Error):** `! call` references a missing script or invalid `@input` parameter.
6. **`PROPOSE_IN_DIRECT_SCRIPT` (Warning):** `propose` used in a non-simulation script without a plan consumer.
7. **`UNBOUND_LOCAL` (Error):** `$var` referenced outside its `let` / `for` / `@on` scope.
8. **`LOOP_CONTROL_OUTSIDE_LOOP` (Error):** `! break` or `! continue` outside a `for` block.
