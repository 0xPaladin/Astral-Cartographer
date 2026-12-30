# Plan — Sector Generation Path

**Created:** 2026-12-27. **Status:** Complete — Phases 0–5 complete (2026-12-29).
**Working branch:** `sector-generation-path`, branched from `dev-001` at `061e31ca`.

**Related reading:** [Generation Pipeline](../architecture/generation-pipeline.md),
[Sector Premises](sector-premises.md), [Sector-First Redesign](sector-focus-redesign.md),
[Astral UI Overhaul](astral-ui-overhaul.md).

---

## 1. Goal

Give sector charts their own civilization-generation path for **cultures and empires** while leaving base
FMG generation untouched:

- **Sector cultures** stop preferring terrain, climate, rivers and goods by default. They are
  species/peoples, not biome-adapted fantasy cultures.
- **Sector empires** expand by **expansionism alone** by default, not by FMG terrain, biome, river,
  culture, population or goods modifiers. Higher expansionism reaches farther and wins contested borders
  sooner.
- **Hyperspace currents are an optional generation input.** Rivers are already the sector chart's natural
  hyperspace currents for travel; a main-menu (Create tab) option can opt into using them as faster
  expansion corridors, or leave sector expansion purely expansionism-driven.
- **Base FMG stays bit-for-bit unchanged** when the sector path is not selected: same random draws, same
  costs, same borders.
- **Planet worlds stay on base FMG** even when entered from a sector. This path is for the sector chart.

The sector chart still uses the existing physical/terrain map as its star-bearing dust sheet. This plan does
**not** replace the physical map, star-system placement or route generation; it changes how cultures and
states claim the cell grid.

---

## 2. Baseline review of `dev-001`

Reviewed at `061e31ca` (`Merge remote-tracking branch 'origin/ui' into dev-001`), with the working branch
created from it.

### What is in the branch

- `dev-001` is **312 commits ahead of local `main`** (`main` at `32203575` is its merge base), integrating
  **42 merge commits** from the `ui`, `astral_military`, `super-scifi`, `astral-system-developments`,
  `system-hooks`, `sector-subsettings`, `astral-factions-characters`, `sector_ui_ux_refactor`,
  `astral-settlement-buildings`, `automation-scripts`, `update_culture_sets` and other branches.
- Diff from `main`: **689 files**, roughly **111k insertions / 12k deletions**. It is a broad integration
  baseline, not a narrow sector branch. Areas touched include the sector shell, systems, factions,
  characters, militaries/fleets, developments/hooks, organizations, economy modes, story/IF, scripting,
  persistence and the wiki.
- Relevant to this work, the branch already contains:
  - sector premise rules (`options.generation.premise`, `Premises`, neutral zones, at-war and dominant
    power);
  - sector shapes `Verdant Expanse` (forced biome) and `Galaxy Silhouette` (galaxy-sized defaults);
  - astral economy modes, spaceports, organizations, developments, fleets, story/IF and scripting;
  - `Biomes.applyOverride()` in the generation/erase pipelines;
  - `.sector.gz` persistence v2 and world recipes carrying `CivOptionsSchema.premise`.

### Verified branch health

- `npx tsc --noEmit` passes.
- Focused unit tests pass: `states-generator.test.ts`, `cultures-generator.test.ts`,
  `premises.test.ts`, `premises.scenarios.test.ts`, `regeneration.scenarios.test.ts` — **3 files / 47 tests**
  under the default Vitest config (the scenario config is separate; run it explicitly before implementation).
- No unresolved merge state; working tree clean at branch creation.
- Full unit and scenario suites were not run in this review pass; the plan's verification phase includes
  them before merge.

### Findings that shape the plan

1. **Sector charts currently run the standard `GenerationPipeline`.** `AstralShellController.generateSector()`
   (`src/shell/shell-state.ts:2002`) calls `generate()` through `generateSectorMap`, which runs the same
   pipeline as a fantasy map (`src/model/generation-pipeline.ts:39`). `applySectorOptionsToFmg()`
   (`:4699`) sets the sector template/biome/size/options and `AstralMode.enter()` runs only afterwards.
   `options.map.astral` is therefore **false while the pipeline runs** and must not be used as the
   generation switch.
2. **Culture generation is still terrain/goods driven.** `Cultures.generate()`
   (`src/model/society/cultures-generator.ts:2305`) places centers with each set's `sort` functions or
   `cells.s`; `cells.s` includes goods bonuses from `Population.rankCells()`. `Cultures.expand()` (`:2555`)
   uses biome, biome-change, height, river and type costs, and assigns only `cells.pop > 0`.
3. **State expansion has grown premise hooks.** `States.expandStates()` (`states-generator.ts:566`) now
   includes `Premises.oneCulturePerEmpire()`, `Premises.dominantQuota()` with step/growth overrides,
   free-share quotas, `fillHoles()`, neutral-zone blocking/cutting, locked-state protection, and
   `normalize()` / `recalculate()` / `regenerate()` paths. A sector path must compose with these rather
   than fork the whole method.
4. **`options.generation.premise` is already the precedent for sector-only generation rules.** It is
   persisted in `CivOptionsSchema` (`src/bridge/system/world-recipe.ts:23`), `world-persistence`, shell
   state and recipes. This plan's model flag needs similar persistence, but also needs to be readable by
   `States.recalculate()`, `States.regenerate()`, `Cultures.recalculate()` and `Cultures.regenerate()`
   outside the pipeline and after a `.map` reload.
5. **`docs/architecture/generation-pipeline.md` sets the pipeline rule:** per-call differences travel
   through the pipeline `context` flag, while the persisted request is the source of truth for rebuilds.
   Plan accordingly: an explicit map option plus a context-derived strategy, not a hidden global.
6. **`dev-001` already modifies state expansion heavily.** Coordinate with the premise rules in every
   phase; keep their tests green rather than introducing a second parallel expansion stack.

---

## 3. Locked decisions

| # | Decision | Why |
|---|---|---|
| 1 | Base FMG stays byte-for-byte unchanged when the sector model is off. | The branch is an integration baseline; no regressions outside sector charts. |
| 2 | Sector path is selected per map, not by `options.map.astral`. | Astral is a presentation mode; a standard map can be viewed in Astral and a sector chart can leave Astral. `astral` is also off during `generateSectorMap`. |
| 3 | Sector model changes only culture/state territory generation. | Physical terrain, star-system (burg) placement, routes, development, markets, forms and names stay shared so downstream systems keep working. |
| 4 | Sector expansion still runs over the existing cell graph. | Keeps one shared pipeline, province/state cell ownership, locks, zones, stats, diplomacy and map editors unchanged. |
| 5 | **Expansionism must actually drive the cost.** Removing `cellCost` while keeping a constant step would make expansionism inert. | Sector formula uses `step / expansionism` (with a safe clamp). |
| 6 | Deep void has a fixed crossing cost, not terrain-dependent cost. | Void cells are traversable at a constant `SECTOR_VOID_STEP` (before expansionism division) for every type; void is never claimed as territory, but expansion may cross it to reach land. |
| 7 | Premises compose with the sector model. | `oneCulturePerEmpire`, `oneEmpirePerCulture`, `dominantPower`, `atWar` and `neutralZone` already shape sector charts and must keep working. |
| 8 | Default is standard everywhere; sector chart generation opts into sector. | Old maps, planet worlds, eraser and base FMG generation are unaffected. |
| 9 | Hyperspace currents are an explicit, optional sector-generation input, **on by default**. | Rivers already serve as travel currents on the sector chart; the Create tab must let the author choose whether cultures/empires read them as expansion corridors or use pure expansionism. |
| 10 | Currents are travel-corridor effects, not terrain habitability. | When enabled, currents discount expansion step cost along river cells, scaled by river flux and bidirectional; they do not restore biome/goods/population costs. |
| 11 | Currents apply to **both** culture and state expansion; center placement remains attribute-independent. | The option is a political-expansion read of the existing current map. |
| 12 | The toggle lives under `Create → Sector Civilizations` in the main Create tab. | It sits beside the other sector civilization generation controls; the UI only writes generation state, no generator logic lives in `src/shell`. |
| 13 | Sector charts automatically use the sector model; the A/B update-model toggle is deferred. | No extra model selector in the first release; Hyperspace Currents remains the only new generation toggle. |
| 14 | Sector cultures expand by uniform expansionism over populated cells. | Keep the existing populated-cell assignment gate; do not derive cultures from empires or skip culture expansion. |
| 15 | Culture centers use seeded uniform spread over populated cells, ignoring `cells.s`/`sort`. | No goods/terrain bias in center placement; spacing quadtree and locked cultures remain. |
| 16 | Culture `type` metadata stays terrain-derived and is ignored by sector expansion. | Preserves COA/roster/UI flavor without making terrain a growth factor. |
| 17 | Expansionism tuning is confirmed: `SECTOR_STATE_STEP = 10`, `step / expansionism`, existing `growthRate` cap; culture expansionism rolls keep the same `sizeVariety` range as states. | Keeps authoring controls meaningful; calibrate via tests. |
| 18 | Premises compose unchanged in sector mode. | `oneCulturePerEmpire` stays a hard claim restriction and `dominantPower` keeps its quota boost. |
| 19 | `options.map.politicalModel` is the persisted source of truth for the model. | Survives `.map` reload; no `options.generation` duplicate needed unless a deferred UI selector is added later. |

---

## 4. Target architecture

### 4.1 Model selection and persistence

Add a small, explicit model type:

```ts
export type PoliticalModel = "standard" | "sector";
```

**Where it lives:** `options.map.politicalModel` (map schema, default `"standard"`), with a shell
`applySectorOptionsToFmg()` assignment to `"sector"` for sector chart generation. It is stored in the
`.map` settings, so a saved sector chart loaded back (including through `SectorChartSchema`) still knows
to use the sector path for editor recalculation. Standard maps and old `.map` files omit the field and
parse as `"standard"`.

Add `options.map.sectorCurrents: boolean` (map schema, default `true` for sector charts; ignored by
standard maps) for the optional hyperspace-current input. It is set by `applySectorOptionsToFmg()` from
the Create tab toggle and saved in `.map`, so `States.recalculate()` / `Cultures.recalculate()` after a
reload honor the same generation choice. The shell state carries the Create control value (e.g.
`civSectorCurrents` or `sectorCurrents`), with the map option as the persisted source of truth.

Why map-level instead of `options.generation` only:

- `States.regenerate()` and `States.recalculate()` are called from editors outside `GenerationPipeline`;
  they only have the live `options.map`/`pack` context.
- `.map` saves `options.map`, not `options.generation` requests.
- The model describes the generated map just like `map.cultures.set` and `map.astral`, not a transient
  request knob.

**Wiring:**

- `Options.getDefaultOptions()` sets `"standard"`.
- `applySectorOptionsToFmg()` sets `"sector"` and writes the `sectorCurrents` toggle.
- `preparePlanetaryGenerationConfig()` / `solar-system.ts` explicitly set `"standard"` so worlds opened
  from a sector never inherit it.
- `GenerationContext` carries `politicalModel?: PoliticalModel`; pipeline steps pass it into
  `Cultures.generate/expand` and `States.generate/expandStates` where applicable. Non-pipeline callers
  resolve from `options.map.politicalModel` through one helper, so editors and regeneration follow the
  map's saved model.
- `options.generation` does not need a duplicate switch unless the shell later wants a per-generation
  request preview. If a future UI offers "Classic FMG / Sector expansionism" for the chart, store it in
  shell state and write it into `options.map.politicalModel` during `applySectorOptionsToFmg()`.

### 4.2 Strategy separation

Keep shared algorithms in place and make **only the cost/placement policy** pluggable. Do not duplicate
the Dijkstra loops, locks, queues, normalization, naming, diplomacy, forms, provinces or statistics.

New module(s), e.g. `src/model/political/political-model.ts` (maybe `expansion-policy.ts`):

```ts
interface StateStepInput {
  state: State;
  targetCell: number;
  next: { p: number; step?: number; growth?: number };
  nativeBiome: number;
}

interface ExpansionPolicy {
  // returns the next total cost and whether the target is traversable/claimable
  stateStep(input: StateStepInput): { totalCost: number; traversable: boolean };
  cultureStep(input: CultureStepInput): { totalCost: number; traversable: boolean };
}
```

`standard` policy reproduces the current arithmetic **exactly** (including operation order) and skips
any sector-only fields. `sector` policy implements the rules below. `expandStates()` and
`Cultures.expand()` keep their queue loops and premise wrappers; the policy supplies `totalCost` and
traversability.

### 4.3 Sector state expansion (pure expansionism)

Replace the terrain/people/culture cost in `States.expandStates()` under the sector policy:

```
baseStep = targetIsVoid ? SECTOR_VOID_STEP : SECTOR_STATE_STEP
step     = baseStep * (isCurrent ? currentFactor : 1)
totalCost = p + step / max(effectiveExpansionism, MIN_EXPANSIONISM)
```

- `SECTOR_STATE_STEP` is the existing base step `10`; expansionism determines how many cells a state
  reaches before the `growthRate` limit and how quickly it claims contested cells.
- **No** `cultureCost`, `populationCost`, `getBiomeCost()`, `getHeightCost()`, the FMG
  `getRiverCost()` penalty or `getTypeCost()` contributions. The optional currents discount below is a
  separate sector-only optional factor, not the FMG river penalty.
- **Traversable target:** land cells (`cells.h[e] >= 20`) and void cells (`cells.h[e] < 20`). Void cells
  cost the fixed `SECTOR_VOID_STEP` (start at `SECTOR_STATE_STEP * 10`; same for every state type,
  calibrated in Phase 5) instead of terrain cost, and are **traversable but never claimed**: state
  ownership is only assigned to land cells, so a state can cross a narrow void gap to reach land but
  cannot own open void. Capital and locked cells, neutral-zone cells, `homogeneous` culture restriction,
  free-share quota and dominant quota keep their existing checks.
- **Premise `dominantPower`:** preserve its quota and frontier boost. Express the boost in sector terms
  (e.g. a larger effective expansionism / reduced step) so the dominant state still grows to its quota
  without changing standard behavior.
- **Keep shared behavior:** `Premises.seatEmpires()` before creation, `fillHoles()`, neutral-zone cut,
  burg state assignment, realm-burg fallback, `normalize()`, statistics, colors, campaigns, diplomacy.
- **Expansionism values:** keep `rn(Math.random() * sizeVariety + 1, 1)` and `setExpansionism()` bounds;
  clamp effective values to a sane minimum (at least `0.1`) so zero does not divide by zero or produce
  `Infinity` costs. Tune constants against the sector counts and premise presets.
- **Hyperspace currents (`sectorCurrents` on, default):** when a target land cell is on a river/current
  (`cells.r[e] !== 0`), discount the sector step cost by a **flux-scaled, bidirectional** current factor
  before dividing by expansionism, e.g.:

  ```
  currentStrength = min(1, cells.fl[e] / referenceFlux) // referenceFlux = 90th percentile positive river flux
  currentFactor   = 1 - (1 - CURRENT_MIN_FACTOR) * currentStrength
  ```

  `CURRENT_MIN_FACTOR = 0.5` (currents at or above the 90th percentile halve the step cost);
  calibration found maximum-flux normalization made typical currents nearly free of effect
  (median flux ~13 against maxima of 400-1700), so the reference is the 90th percentile of positive
  river-cell flux. Same cost in both directions along the current. Currents
  only discount river/current cells (land); void uses the fixed `SECTOR_VOID_STEP` regardless of
  currents. When `sectorCurrents` is off, `cells.r`/`cells.fl` are not read by the expansion policy and
  the result is pure expansionism; the generated river map still exists for routes/visuals. The option
  affects political expansion only, not route generation or river drawing.

### 4.4 Sector culture creation and expansion

Two places currently introduce terrain/goods:

1. **Center placement** — `Cultures.generate()` sorts populated cells by each culture set's `sort(cell)`
   or `cells.s` (which includes goods bonuses), then picks from the top half with a quadtree spacing rule.
2. **Expansion** — `Cultures.expand()` charges biome, biome-change, height, river and type costs.

Sector policy:

- **Center placement:** ignore per-culture habitat `sort` functions and `cells.s` goods/terrain values.
  Choose centers from populated cells (`cells.pop > 0`/populated mask as today) with a deterministic
  seeded spread independent of cell attributes, reusing the existing spacing quadtree and keeping locked
  culture centers/cells intact. Do not consume extra random draws on the standard path.
- **Culture expansion:**
  ```
  baseStep = targetIsVoid ? SECTOR_VOID_STEP : CULTURE_STEP
  step     = baseStep * (isCurrent ? currentFactor : 1)
  totalCost = priority + step / max(expansionism, MIN_EXPANSIONISM)
  ```
  with no biome/biome-change/height/river/type costs except the optional current discount when
  `sectorCurrents` is enabled, fixed `SECTOR_VOID_STEP` traversal through void (never assigned, since
  the existing populated-cell gate `cells.pop[neibCellId] > 0` remains), and the same
  `maxExpansionCost = cells.length * 0.6 * growthRate` cap, locked-culture rules and `sizeVariety`
  expansionism semantics as states. Currents discount movement through current cells in the same way as
  state expansion.
- **Metadata:** keep culture `type`, colors, shields, traits, names and codes as today for rosters,
  emblems and UI. The terrain-derived `type` is retained as metadata and ignored by sector expansion cost.
- **Consumers:** `recalculate()` and `regenerate()` must use the same policy; `regenerate()` still remaps
  locked cultures, goods multipliers and state/burg/religion cultures.

### 4.5 Pipeline and call-site matrix

| Path | Model | Notes |
|---|---|---|
| Sector chart `generateSectorMap()` → `GenerationPipeline` | `sector` | Set in `applySectorOptionsToFmg()` before pipeline, along with the `sectorCurrents` toggle; `AstralMode.enter()` is presentation only. |
| `ErasePipeline` on a sector chart | map's saved `politicalModel` | Rebuilds cultures/states with the same model and saved currents option as the chart. |
| Base FMG `GenerationPipeline` | `standard` | Map default. Exact existing output. |
| Planet `OrogenGenerationPipeline` / `CivilizationRegenPipeline` | `standard` | Explicitly reset in `preparePlanetaryGenerationConfig()` / `solar-system.ts`; `seedPlanetaryCultures` locked cultures stay as-is. |
| `States.regenerate()` / `States.recalculate()` | map option | Reads saved `options.map.politicalModel` and `sectorCurrents`; sector path for sector charts. |
| `Cultures.regenerate()` / `Cultures.recalculate()` | map option | Same. |
| `States.add`/`found` initial cells + later `recalculate` | map option | Founding remains shared; subsequent expansion follows model and currents option. |

---

## 5. Phases

### Phase 0 — Branch and baseline guard (S)

- Keep `sector-generation-path` based at `dev-001` `061e31ca`.
- Add a base-generation regression guard before touching generators: fixed-seed scenario/unit fixture
  capturing culture/state ownership hashes (or representative counts/cells) for standard generation.
- Record the full-suite and scenario-suite baseline commands/results on the branch.

**Acceptance:** standard generation test fixed in place; branch compiles and baseline tests pass.

### Phase 1 — Model plumbing and persistence (M)

- Add `PoliticalModel` type, `options.map.politicalModel` schema/default, `options.map.sectorCurrents`
  schema/default, serialization/loading round-trip, helper resolver, pipeline context fields.
- Add shell state for the main-menu toggle (`sectorCurrents`/`civSectorCurrents`) and wire
  `applySectorOptionsToFmg()` to set `politicalModel = "sector"` and write the currents option; reset
  `politicalModel = "standard"` in planetary config and solar-system config.
- Pass model and currents option through `GenerationPipeline`/`ErasePipeline`/`OrogenGenerationPipeline`
  steps where culture/state generation happens, and through non-pipeline module callers via the resolver.
- Add `CivOptions`/envelope fields only if shell needs to remember an explicit future UI choice; the map
  fields themselves are the source of truth for current sector behavior.

**Tests:** old map without fields parses to `"standard"` / default currents; `.map` round-trip preserves
`"sector"` and both currents values; sector overrides set `"sector"` and the toggle; planet config resets
`"standard"`; no base behavior change.

### Phase 2 — Expansion policies and sector state model (M/L)

- Introduce the policy interface and move the existing standard cost computations behind it with exact
  arithmetic preservation.
- Implement sector state cost: uniform step / expansionism, fixed `SECTOR_VOID_STEP` traversal through
  void (unclaimed) with safe clamp, no terrain, population, culture, river or type costs by default.
- Add the flux-scaled current discount branch when `sectorCurrents` is on: river cells (`cells.r[e]`)
  get the `currentFactor` step reduction from their `cells.fl[e]` flux, bidirectional; void uses the
  fixed void step regardless; when off, `cells.r`/`cells.fl` are never read by the policy.
- Integrate premises:
  - keep homogeneous-culture restriction and neutral-zone/blocked/free-share/locked checks;
  - adapt `dominantPower` quota boost to the sector formula;
  - keep `fillHoles()` and neutral-zone cut order;
  - verify `oneEmpirePerCulture` seating before creation still works.
- Make locked states, realm states and existing `recalculate()` behavior remain intact.

**Tests:** standard cost unit tests equal old values; with `sectorCurrents` off, land sector cost is
invariant to biome/height/river/type/culture/population inputs; with `sectorCurrents` on, river cells
receive the expected discount while non-river land cells stay unchanged; void costs the fixed
`SECTOR_VOID_STEP` for every type and is traversable but never claimed; higher expansionism claims more
cells and wins contested cells sooner; `setExpansionism(0)` is safe; premise rules pass with sector
model; recalculation/regeneration honors model and currents option.

### Phase 3 — Sector culture placement and expansion (M)

- Add sector center placement: attribute-independent seeded spread over populated cells, quadtree
  spacing, locked cultures unchanged.
- Implement sector culture expansion cost: uniform step / expansionism, fixed `SECTOR_VOID_STEP`
  traversal through void, populated assignment gate (void/unpopulated cells never assigned), no
  biome/height/river/type/biome-change costs except the same optional current discount when
  `sectorCurrents` is on.
- Keep culture metadata, names, traits, locks, wildlands and regenerate/remap behavior shared; retain
  terrain-derived `type` metadata but ignore it in expansion costs.
- Verify culture centers and downstream star systems still spread sensibly across sector shapes
  (including `Verdant Expanse` forced biome and `Galaxy Silhouette` default size).

**Tests:** sector centers independent of `sort` functions and biome/goods changes; land expansion cost
independent of terrain/goods when currents are off; current discount applies consistently when on; void
crossing costs the fixed step and is never assigned; populated-cell gate; locked cultures preserved;
higher expansionism wins contested cells sooner; standard culture path unchanged.

### Phase 4 — Shell, main-menu option, persistence and docs wiring (M)

- Add the **Hyperspace Currents** toggle to the main menu: `Create → Sector Civilizations` in
  `src/shell/tabs/create-tab.ts` (visible at sector scale, alongside the civilization/premise controls),
  using existing shell components (`astral-chip` / `astral-field` checkbox pattern) and controller
  state—no generator logic in UI. Label/helper text should explain: on = rivers/currents speed expansion;
  off = pure expansionism.
- Wire the toggle through `AstralShellController` state updates to `applySectorOptionsToFmg()` and
  `options.map.sectorCurrents`; include it in the generation request path and shell persistence as
  needed.
- `AstralShellController.generateSector()` / `generateSectorMap()` sets map model to sector and restores
  normal options on leaving/opening worlds.
- Ensure Save/Load Sector (`.sector.gz` chart `.map`) and plain `.map` load preserve the model and
  currents fields.
- Verify editor actions (`States.regenerate`, `Cultures.recalculate`, heightmap `ErasePipeline`) use the
  map's model and saved currents option.
- **Deferred:** the A/B expansion-model selector ("Sector expansionism / Standard FMG") is not part of
  this release. Sector charts automatically use the sector model; Hyperspace Currents is the only new
  Create-tab generation toggle.
- Update:
  - this plan's completion record;
  - `docs/architecture/generation-pipeline.md` (context/model fields and strategy note);
  - `docs/wiki/Astral-Cartographer.md` (sector civilization model, optional Hyperspace Currents, planet
    worlds still base FMG);
  - `docs/wiki/Premises.md` if premise interaction needs a note.

**Tests:** Create tab renders the Hyperspace Currents control only for sector scale, toggles update the
controller state, and changing it before Generate Sector writes the map option; shell sector generation
sets sector and standard generation leaves standard; load `.map` / `.sector.gz` preserves model and both
currents values; planet generation from sector uses standard; docs links valid.

### Phase 5 — Calibration, regression and verification (M)

- Tune `SECTOR_STATE_STEP`, `SECTOR_VOID_STEP`, `MIN_EXPANSIONISM`, `CURRENT_MIN_FACTOR` (and the flux
  normalization/floor), culture step/max-cost constants and dominant boost using fixed seeds across
  `astralTrek`, `verse`, `grimdark`, `cosmicSupers` and sector shapes.
- Add scenario coverage comparing counts/sizes/expansionism ordering and premise presets, plus
  currents-off vs currents-on sectors.
- Run full verification:
  - `npx tsc --noEmit`
  - full unit suite (`npx vitest run`)
  - scenario suite (`npx vitest run --config vitest.scenarios.config.ts`)
  - lint (`npx biome check` or repo equivalent without rewriting unrelated files)
- Confirm standard generation output is unchanged from the Phase 0 guard.

---

## 6. Tests

### Regression / base FMG

- Fixed-seed standard generation produces the same culture and state territory fingerprints (and same
  random draw consumption) before/after.
- Standard map with `politicalModel` absent/default uses existing `sort` functions and all cost terms.
- Planet civilization generation from a sector origin remains standard.

### Sector model unit tests

- Policy dispatch: `"standard"` vs `"sector"` choose the right cost functions.
- Sector state cost with currents off: ignores biome, height, river, type, culture and population values
  on land; void uses fixed `SECTOR_VOID_STEP`; step/expansionism formula; zero/negative/huge expansionism
  clamped; void traversable but never owned.
- Sector state cost with currents on: river cells receive a flux-scaled, bidirectional step discount,
  non-river land cells match the pure sector cost, and void still uses the fixed void step.
- Sector culture cost: ignores biome, biome-change, height, river and type when currents are off; applies
  the same optional flux-scaled discount when on; fixed void crossing step; populated assignment gate;
  expansionism formula.
- Culture center placement: seeded deterministic spread independent of `sort`, `cells.s` and biome/goods
  data; quadtree spacing respected; locked centers/cells preserved.
- Current toggle isolation: with `sectorCurrents` off, changing river presence/flux does not change
  expansion costs; with it on, only river cells change.
- Premise composition:
  - `oneCulturePerEmpire`: all claimed cells match state culture after sector expansion and `normalize`.
  - `oneEmpirePerCulture`: every living culture seats one surface empire; sector model preserves it.
  - `dominantPower`: dominant state meets quota band and stops there.
  - `neutralZone`: band stays unclaimed after `recalculate()`.
  - `freeBurgs`/free share and `fillHoles()` behavior remains.
  - `atWar`/diplomacy unaffected.

### Scenario tests

- Fixed-seed sector chart (`astralTrek`, one or more other sets) generates cultures/empires with sector
  model; with currents off, no terrain/goods/river costs; counts remain tied to the configured limits.
- Higher `expansionism` states own more cells/win contested borders than lower ones under matched starts.
- Changing biome override/goods without changing graph/state seed does not change land state-expansion
  cost outcomes when currents are off (and center placement where separated).
- Same sector seed with `sectorCurrents` off vs on produces territories that reflect current-corridor
  expansion where enabled and pure expansionism where disabled.
- Sector charts with forced-biome `Verdant Expanse` and `Galaxy Silhouette` defaults generate valid,
  connected territories.
- `States.recalculate()` and `Cultures.recalculate()` on a saved sector map keep the sector model and
  currents choice.

### Persistence / shell tests

- `options.map.politicalModel` and `options.map.sectorCurrents` round-trip through `.map` settings and
  `.sector.gz` chart save/load.
- `generateSector` applies `"sector"` and passes the Create tab currents toggle; standard
  `generate`/create tab leaves `"standard"`.
- Create tab shows the Hyperspace Currents toggle at sector scale and hides it for planet/system scale.
- `preparePlanetaryGenerationConfig` / `solar-system` resets to `"standard"`.
- Recipe/envelope behavior remains backward compatible (old envelopes/maps without the fields load
  standard/default).

---

## 7. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Base FMG output drifts due to refactor | Keep standard cost path expression unchanged; add fixed-seed regression guard before any generator edits; no new RNG calls on standard branch. |
| Using `options.map.astral` accidentally couples presentation to generation | Dedicated `politicalModel` map option and helper; test toggling Astral view does not change generation model. |
| Removing `cellCost` makes expansionism meaningless | Formula divides the constant step by expansionism; explicit tests that high vs low expansionism differ. |
| Zero/extreme expansionism breaks cost or floods the map | Clamp effective expansionism; keep `growthRate` limit; test 0/0.1/99 and bounds. |
| Void becomes crossable for free after dropping height cost | Fixed `SECTOR_VOID_STEP` (not terrain cost) for every type; void is traversable but never claimed; explicit tests for separated land/islands and fixed cost. |
| Premises conflict with sector model | Share wrappers; adapt `dominantPower` boost mathematically; run premise unit/scenario suites with sector mode. |
| Saved charts/editors fall back to standard | Persist model in `options.map`; test reload + `recalculate()`/`regenerate()`; set in `applySectorOptionsToFmg()` before pipeline. |
| Planet worlds inherit sector model | Explicit reset in planetary config/solar-system; test opening a world from a sector. |
| Culture center placement changes star-system distribution badly | Reuse spacing quadtree, test across sector shapes and defaults; calibrate counts; allow future weighted variant only if review asks. |
| Currents toggle leaks terrain-like weights back into sector expansion | Currents are a single optional flux-scaled, bidirectional corridor discount on river cells only; off must be mathematically identical to pure expansionism; test both states. |
| Currents option not saved or reset across reload/editors | Persist in `options.map.sectorCurrents`; test `.map` and `.sector.gz` round-trip plus `recalculate()`/`regenerate()`; reset standard/planet defaults. |
| UI toggle drifts from generation options or violates shell/generator boundary | Shell owns only control state and writes the map option through `applySectorOptionsToFmg()`; generators read the map option/policy helper. |
| Current discount makes chokepoint growth too strong | Conservative floor (`CURRENT_MIN_FACTOR = 0.5` at the 90th-percentile river flux), fixed-seed scenarios, and low-flux cells get little/no discount. |
| Large integration branch makes unrelated conflicts | Touch only model/policy, culture/state generators, shell option wiring, tests and docs; no unrelated cleanup. |
| `dev-001` full suite/scenario drift | Run full verification in Phase 5; keep baseline results recorded. |

---

## 8. Out of scope

- Changing physical terrain, heightmap, biome, river generation, river styling, star-density or goods
  generation. The Hyperspace Currents toggle selects whether political expansion reads the existing
  river map; it does not create, remove or alter rivers, routes or current-travel mechanics.
- Changing star-system (burg) placement, routes, markets, production, development, religions, diplomacy,
  forms, names, colors, COAs, fleets, zones or history semantics beyond consuming the new territory map.
- Redesigning the Astral presentation layer, sector shapes or UI panels beyond the Create tab toggle.
- Changing planet-scale civilization generation; planets remain base FMG.
- A new scripting API or premise rules (existing premises compose; new rules can be added later).
- A visual expansion model editor or per-state terrain weights.

---

## 9. Resolved choices (2026-12-28)

All design choices are resolved; no open questions remain.

1. **Default behavior:** sector charts automatically use the sector model; A/B expansion-model toggle
   deferred.
2. **Culture expansion:** uniform expansionism over populated cells, keeping the populated-cell gate.
3. **Center placement:** seeded uniform spread over populated cells, ignoring `cells.s` and `sort`.
4. **Void traversal:** fixed `SECTOR_VOID_STEP` crossing cost for every type; void traversable but never
   claimed.
5. **Culture metadata:** keep terrain-derived `type` for existing COA/roster/UI flavor, ignored in costs.
6. **Expansionism tuning:** confirm `SECTOR_STATE_STEP = 10` with `step / expansionism` and existing
   `growthRate` cap; culture expansionism rolls keep the same `sizeVariety` range as states.
7. **Premise interaction:** keep `oneCulturePerEmpire` as a hard claim restriction and `dominantPower`
   quota boost; no other changes.
8. **Scope of model flag:** map-level `options.map.politicalModel` persisted in `.map`.

**Hyperspace Currents:** default on; flux-scaled; bidirectional; applies to both culture and state
expansion; center placement stays attribute-independent; toggle in `Create → Sector Civilizations`.
`CURRENT_MIN_FACTOR`/flux normalization and `SECTOR_VOID_STEP` remain calibration constants fixed by
scenario tests during Phase 5.

---

## 10. Review checklist

- [x] `dev-001` baseline findings accepted; no unrelated branch changes planned.
- [x] Map-level `politicalModel` + `sectorCurrents` persistence decision accepted.
- [x] Hyperspace Currents design decisions recorded (default on, flux-scaled, bidirectional, both
  cultures/states, `Create → Sector Civilizations`).
- [x] Sector policy shape preserves shared pipeline/premise/normalize/post-processing.
- [x] Sector formulas accepted (`step / expansionism`, fixed void crossing cost, clamps).
- [x] Hyperspace Currents option placement in the main menu/Create tab accepted.
- [x] Currents default, factor/flux grading and culture-vs-state scope answered.
- [x] Culture center placement / expansion choice accepted.
- [x] Hyperspace Currents: default on, flux-scaled, bidirectional, both cultures and states, toggle under
  `Create → Sector Civilizations`.
- [x] Open choices 1–8 answered before implementation.

---

## 11. Phase 0 completion record (done)

**Shipped (2026-12-29):**

- Added the fixed-seed standard generation guard
  `src/model/standard-generation-baseline.scenarios.test.ts`: resets to default options, generates
  `seed: "sector-path-baseline"`, `template: "continents"`, `points: 1000`, and asserts:
  - counts: **12 cultures / 21 states / 442 burgs**;
  - `cells.culture` FNV-1a hash: `928cba2d351f54ec`;
  - `cells.state` FNV-1a hash: `ed0bd20ab80f6ca3`;
  - culture centers/names/types hash: `5b7ba5b6b3c63177`;
  - state capitals/cultures/centers hash: `bc4951857ccf571c`.
- Captured baseline verification on `dev-001`-based branch `sector-generation-path` before any
  generator edits:
  - `npx tsc --noEmit` — clean;
  - full unit suite `npx vitest run` — **491 files / 5,796 tests passed** (180s);
  - full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **14 files / 97 tests
    passed** (66s), including the new baseline guard.
- No generator or runtime code changed in Phase 0.

---

## 12. Phase 1 completion record (done)

**Shipped (2026-12-29):**

- Added `src/model/political/political-model.ts`: `PoliticalModel = "standard" | "sector"`,
  `PoliticalModelConfig`, defaults (`standard`, currents on), `resolvePoliticalConfig()` with explicit
  context overrides and map-option fallback, plus `getPoliticalModel()` / `useSectorCurrents()` helpers.
- Added persisted map fields to `options-schema.ts` and `options-model.ts` defaults:
  - `options.map.politicalModel` (`"standard"` default);
  - `options.map.sectorCurrents` (`true` default).
  Old `.map` files default to standard/currents-on; `.map` round-trip and `Options.randomize()` reset were
  covered in options tests.
- Wired shell sector generation:
  - `AstralShellController` state carries `sectorCurrents` (default `true`), `updateSectorOptions`
    accepts `currents`, and `SectorGenerationRequest` carries `currents`.
  - `applySectorOptionsToFmg()` sets `options.map.politicalModel = "sector"` and writes
    `options.map.sectorCurrents`.
  - Importing a sector chart restores `sectorCurrents` from the saved map option.
- Reset planetary/globe generation to standard: `preparePlanetaryGenerationConfig()` and
  `solar-system.ts` materialization override `map.politicalModel = "standard"`.
- Passed `politicalModel`/`sectorCurrents` through `GenerationPipeline`, `ErasePipeline`,
  `OrogenGenerationPipeline` (including `CivilizationRegenPipeline`) context, with explicit context from
  `generate()` and the heightmap eraser. `Cultures` and `States` generation/expansion methods now accept
  the resolved config for Phase 2/3 consumption, with no change to standard behavior.
- Updated `docs/architecture/generation-pipeline.md` with the new context/model resolution note.

**Tests added/updated:**

- `src/model/political/political-model.test.ts`: default resolution, map option reading, context
  override, legacy-map fallback.
- `configuration-schema.test.ts`: map defaults and unknown-model repair.
- `configuration.test.ts`: `.map` round-trip, old-map defaults, `Options.randomize()` reset.
- `planetary-polity.test.ts`: planetary config resets sector model to standard.
- `shell-mount.test.ts`: sector request includes currents, Create state default, explicit `currents: false`
  persisted into map options and `politicalModel = "sector"`.

**Verification:**

- `npx tsc --noEmit` clean;
- focused unit suites (political model, options, planetary polity, shell mount) **5 files / 131 tests
  passed**;
- fixed-seed standard baseline scenario passed on the Phase 0 guard;
- regenerated `src/services/assistant/provider/context.generated.ts` via
  `npm run generate:assistant-context` for the new files;
- full unit suite `npx vitest run` — **492 files / 5,805 tests passed** (169s);
- full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **14 files / 97 tests
  passed** (64s), including the Phase 0 baseline guard.
- Phase 1 adds no sector expansion behavior yet (that starts in Phase 2).

---

## 13. Phase 2 completion record (done)

**Shipped (2026-12-29):**

- Added `src/model/political/expansion-policy.ts` with:
  - constants `SECTOR_STATE_STEP = 10`, `SECTOR_VOID_STEP = 100`, `MIN_EXPANSIONISM = 0.1`,
    `CURRENT_MIN_FACTOR = 0.5`;
  - `standardStateStep()` carrying the exact existing FMG state cost arithmetic (culture,
    population, biome, height, river penalty, type) in the same operation order;
  - `createExpansionPolicy(config)` returning the standard policy or the sector state policy;
  - sector state cost `p + step / max(expansionism, 0.1)`:
    - land step `10`, fixed void step `100` for every type (void traversable, never claimed);
    - no terrain, population, culture, type or FMG river-penalty inputs;
    - optional `sectorCurrents` branch reading only river cells: flux-scaled bidirectional
      `currentFactor = 1 - (1 - 0.5) * min(1, flux / referenceFlux)` (Phase 2 used the map maximum;
      Phase 5 calibration switched the reference to the 90th percentile of positive river flux);
    - `dominantPower` step/growth overrides continue through the sector denominator; standard
      arithmetic untouched.
- Wired `States.expandStates(config)` to resolve `politicalModel`/`sectorCurrents` through
  `resolvePoliticalConfig()` (context override or saved map options) and delegate only the step cost
  to the policy. All existing premises, locks, free-share quotas, neutral zones, `fillHoles()`,
  neutral-zone cut, burg assignment, normalization, naming, diplomacy and statistics paths remain
  shared. `States.regenerate()` and `States.recalculate()` pass the saved map model through.
- Added tests:
  - `expansion-policy.test.ts`: standard exact arithmetic and dominant boost; sector invariance to
    terrain/population/culture/type with currents off; river index/flux not read when off;
    flux-scaled bidirectional current discount when on; fixed void step for every type; expansionism
    scaling and zero/negative/99 clamps.
  - `sector-state.scenarios.test.ts`: higher expansionism gains more cells on a contested line; fixed
    void crossing leaves void unclaimed; currents on/off changes reach; zero expansionism safe; real
    sector generation leaves void unclaimed; `States.recalculate()` honors the map's saved model;
    `oneCulturePerEmpire` + `oneEmpirePerCulture` and `dominantPower` premises pass in sector mode.
- Updated `docs/architecture/generation-pipeline.md` with the expansion policy note.

**Verification:**

- `npx tsc --noEmit` clean;
- focused unit suite (expansion policy, states generator, premises) **3 files / 38 tests passed**;
- sector state + standard baseline scenarios **2 files / 7 tests passed**;
- full unit suite `npx vitest run` — **493 files / 5,811 tests passed** (164s);
- full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **15 files / 103 tests
  passed** (65s), including the Phase 0 standard baseline guard and Phase 2 sector scenarios;
- assistant context regenerated with `npm run generate:assistant-context`.

---

## 14. Phase 3 completion record (done)

**Shipped (2026-12-29):**

- Added `CULTURE_STEP = 10` and culture policy support to
  `src/model/political/expansion-policy.ts`:
  - `standardCultureStep()` carries the exact existing FMG culture cost arithmetic (native biome,
    biome-change, height, river penalty and type cost, divided by expansionism) in the same operation
    order;
  - `ExpansionPolicy` now has `cultureStep()`;
  - sector culture cost is `priority + step / max(expansionism, 0.1)` with `CULTURE_STEP` on land,
    fixed `SECTOR_VOID_STEP` in void, no terrain/goods/type costs, optional flux-scaled bidirectional
    `sectorCurrents` discount on river cells only.
- Updated `Cultures.generate(config)`:
  - resolves `politicalModel`/`sectorCurrents` via `resolvePoliticalConfig()`;
  - sector center placement uses a seeded, attribute-independent cell order over populated cells with
    the existing quadtree spacing and locked-culture preservation;
  - sector culture expansionism rolls use the same `sizeVariety` range as states, independent of
    terrain-derived culture type;
  - standard center placement, habitat sort functions, expansionism rolls and RNG order remain
    unchanged;
  - terrain-derived culture `type` metadata remains for rosters/emblems/UI.
- Updated `Cultures.expand(config)`:
  - resolves the policy from context or saved map options;
  - sector cultures seed their center cell, cross void at the fixed cost without owning void, assign
    only populated land (`cells.h >= 20 && cells.pop > 0`), and apply the same optional current
    discount;
  - standard culture expansion arithmetic remains unchanged; locked cultures, wildlands and
    regenerate/remap behavior stay shared.
- Docs updated: this plan and `docs/architecture/generation-pipeline.md`.

**Tests added:**

- `expansion-policy.test.ts`: standard culture exact arithmetic; sector culture terrain/goods
  invariance; fixed void cost independent of currents; flux-scaled bidirectional current discount;
  expansionism scaling and zero/99 clamps.
- `cultures-generator.test.ts`: sector center placement independent of per-culture `sort` functions,
  biome and suitability values; locked culture centers/cells preserved in sector mode.
- `sector-culture.scenarios.test.ts`: higher expansionism claims more cells; void crossing at fixed cost
  never assigns void/unpopulated cells; currents on/off changes reach; zero expansionism safe; real
  map culture cells stay on populated land; `Cultures.recalculate()` honors the saved model.

**Verification:**

- `npx tsc --noEmit` clean;
- focused unit suites (expansion policy + culture generator) **2 files / 28 tests passed**;
- sector culture + standard baseline + sector state scenarios **3 files / 12 tests passed**;
- full unit suite `npx vitest run` — **493 files / 5,818 tests passed** (164s);
- full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **16 files / 108 tests
  passed** (66s), including the Phase 0 standard baseline guard;
- assistant context regenerated with `npm run generate:assistant-context`.

---

## 15. Phase 4 completion record (done)

**Shipped (2026-12-29):**

- Added the **Hyperspace Currents** checkbox to the main menu:
  - `Create → Sector Civilizations` in `src/shell/tabs/create-tab.ts`, using existing `astral-chip`
    and `astral-field` shell components.
  - Visible only at sector scale; hidden in planet view.
  - Shows the on/off helper caption: on = currents speed expansion, off = pure expansionism.
  - Disabled while a generation is running; synced from `state.sectorCurrents`.
- Wired the toggle through `AstralShellController.updateSectorOptions({ currents })` into the
  existing Phase 1 sector generation path (`SectorGenerationRequest.currents` →
  `applySectorOptionsToFmg()` → `options.map.politicalModel = "sector"` and
  `options.map.sectorCurrents`).
- Persistence verified end-to-end:
  - chart `.map` settings/user sector files carry `politicalModel` and `sectorCurrents`;
  - importing a sector chart restores `state.sectorCurrents` from `options.map.sectorCurrents`;
  - planet/globe generation resets to the standard model;
  - editor paths (`States.recalculate/regenerate`, `Cultures.recalculate/regenerate`) were covered by
    Phase 2/3 scenarios; heightmap eraser passes resolved map options into `ErasePipeline`.
- Deferred the A/B expansion-model selector as accepted; sector charts use the sector model
  automatically and Hyperspace Currents is the main-menu generation option.
- Documentation updated:
  - `docs/wiki/Astral-Cartographer.md`: new **Sector Expansion Model** section covering expansionism,
    culture placement, void crossing, Hyperspace Currents, persistence and planet-world standard reset;
  - `docs/wiki/Premises.md`: premise composition note;
  - `docs/architecture/generation-pipeline.md`: state/culture expansion policy note;
  - this plan and completion record.

**Tests added/updated:**

- `shell-mount.test.ts`: Create tab renders the Hyperspace Currents control, defaults it on, toggles it
  into controller state, sends `currents` on the sector request and writes `politicalModel = "sector"` /
  `sectorCurrents` to map options; control hides in planet view; import restores `sectorCurrents` from
  map options.
- `sector-state.scenarios.test.ts` / `sector-culture.scenarios.test.ts`: editor regeneration smoke
  checks under the saved sector model.
- Existing options tests cover `.map` field round-trip and old-map defaults.

**Verification:**

- `npx tsc --noEmit` clean;
- shell-mount suite **1 file / 34 tests passed**;
- sector state / culture / standard baseline scenarios **3 files / 12 tests passed**;
- full unit suite `npx vitest run` — **493 files / 5,819 tests passed** (171s);
- full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **16 files / 108 tests
  passed** (66s);
- assistant context regenerated with `npm run generate:assistant-context`.

---

## 16. Phase 5 completion record (done)

**Shipped (2026-12-29):**

- Calibrated Hyperspace Currents flux normalization against fixed seeds across `astralTrek`, `verse`,
  `grimdark` and `cosmicSupers` and all seven sector shapes:
  - measured river flux distributions (median ~13, p90 ~125, maximum ~400–1,700) showed
    maximum-flux normalization gave typical river cells only a ~1–2% discount;
  - switched the reference flux (`FLUX_REFERENCE_PERCENTILE = 0.9`) to the 90th percentile of
    positive river-cell flux, so currents at or above p90 get the full `CURRENT_MIN_FACTOR = 0.5`
    discount while low-flux currents get a proportional partial discount;
  - confirmed constants `SECTOR_STATE_STEP = 10`, `CULTURE_STEP = 10`, `SECTOR_VOID_STEP = 100`,
    `MIN_EXPANSIONISM = 0.1`, `CURRENT_MIN_FACTOR = 0.5`, and the dominant-power boost produce
    non-degenerate sector sizes and counts across sets/shapes.
- Added `src/model/political/sector-calibration.scenarios.test.ts`:
  - fixed-seed sweep of 4 culture sets × 7 sector shapes: 8 cultures / 12 states, every state holds
    cells, >90% land claimed, largest state under 85% of land, every populated land cell cultured, no
    void culture cells, distinct populated culture centers, and higher-expansionism states average
    larger shares than lower-expansionism states;
  - currents off vs on on the same lowIsland seeds per set: counts unchanged, state and culture
    ownership differ, rivers exist, and void stays unclaimed;
  - Neutral Zone and Besieged Sector presets compose with the sector model (one empire per culture,
    no wars / zone unclaimed after recalculation, dominant share in 30–40%, war participant share
    exact).
- Added `expansion-policy.test.ts` coverage for the 90th-percentile reference normalization
  (`FLUX_REFERENCE_PERCENTILE`) and updated culture current expectations.
- Docs updated:
  - `docs/plans/sector-generation-path.md` calibration note, Phase 5 record, final status;
  - `docs/wiki/Astral-Cartographer.md` Hyperspace Currents flux-reference wording.

**Verification:**

- `npx tsc --noEmit` clean;
- expansion policy unit suite **1 file / 12 tests passed**;
- sector calibration scenarios **1 file / 3 tests passed**;
- full unit suite `npx vitest run` — **493 files / 5,820 tests passed** (173s);
- full scenario suite `npx vitest run --config vitest.scenarios.config.ts` — **17 files / 111 tests
  passed** (66s);
- Phase 0 standard baseline guard passed unchanged;
- assistant context regenerated with `npm run generate:assistant-context`.
