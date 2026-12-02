# Kingdom Sheet (Pathfinder 2e Kingmaker)

An opt-in per-state "character sheet" that runs the Kingmaker kingdom rules on top of FMG's own data. Opened from the **States editor**: a pencil icon (`icon-pencil`) sits immediately to the left of the row's notes icon; states without a sheet show it dimmed (`inactive`).

- Rules reference: [kingmaker-kingdom-rules.md](../plans/kingmaker-kingdom-rules.md) (+ activities, settlements/structures, events docs)
- Design & roadmap: [kingdom-sheet.md](../plans/kingdom-sheet.md)
- Warfare (Appendix 3) is intentionally out of scope.

## UI

The dialog mirrors the burg-organizations-editor conventions (`dialogTabs`/`tabBtn`, `.ksTable`, `.ksCard`, scoped styles, scrolling panels):

- **Entry:** pencil icon in the States editor row, immediately left of the notes icon; dimmed when the state has no sheet.
- **Creation:** a single bar — kingdom name (prefilled) on the left, **Found Kingdom** on the right. Charter, government, heartland and reputation seed from the map and stay editable in the Overview selects; abilities follow the selections.
- **Overview:** justified identity row (Charter / Government / Heartland / Reputation selects — abilities recompute, the government feat swaps on government change); a row with the editable **Unrest** (with its status penalty) and **Fame/Infamy** points; a two-card row (**Ability scores & Ruins** — each ability aligned with its opposed Ruin, with points/threshold/penalty inputs — | **Personnel**); an **Income per turn** table with editable Stock (RP and Commodity inputs clamped to the storage cap) beside Per turn / Potential / Storage columns; the Kingdom skills table (untrained/trained rank selects enforcing the trained cap); and the Kingdom feats table (add/remove with eligibility checks). Tables use the states-editor formation with fixed column tracks.
- **Territory:** province table — terrain + Rough Terrain RP cost, water, derived feature, cleared flag, commodity deposits with their yield (`Lumber ×2` on a Resource, otherwise ×1; food shows as farmland), improvements. Hovering a row outlines that province on the map (`highlightElement`).
- **Turn** — manual bookkeeping for the current Kingdom turn: a phase stepper (Upkeep → Commerce → Activity → Event) with a Next/End turn button; Upkeep (Unrest adjustment + ruin choice for the ≥10 consequences, Resource Dice roll into RP + Work Site commodities, Consumption payment by Food/RP/Unrest); Commerce (Collect Taxes or the DC 11 skip, Trade Commodities); Activity (Leadership/Region/Civic activity buttons with per-step counters and an inline runner showing the skill, province/commodity targets, degree and printed outcome, auto-applying deterministic effects and region improvements); Event (DC 16 flat check with −5 carryover, event card, Apply XP, level-up) and the turn log.
- **Events** — event resolution: the event rolled this turn (DC = Control DC + modifier, skill and leader shown), its four outcomes and a Resolve button; active continuous events with Resolve/End; a GM trigger (pick any event or roll on the d% table); and the full event reference table. Deterministic outcome effects auto-apply; continuous events persist until a critical success or GM end.
- **Settlements:** burg table — name ★ capital, type, population, Consumption, growth gate, and a pencil column that opens the **Settlement Editor** for that burg. See below.
- **Footer:** "Sync from map" re-derives territory/relations; "Remove sheet" (confirm) deletes the sheet.

## Settlement Editor

A separate dialog (`Controllers.SettlementEditor`, `DIALOG_ID = "settlementEditorDialog"`), feature-rich and opened from three places:

1. the pencil column in the Kingdom Sheet's **Settlements** tab;
2. the burg's **Kingdom settlement** line in the Burg editor;
3. `Controllers.SettlementEditor.open(burgId)` on the console.

It renders the selected burg's Urban Grid: 3×3 blocks of 2×2 lots with structure names, Rubble and empty slots; borders (land/water, locked once the grid has structures), walls and bridges per side, and infrastructure checkboxes (Paved Streets, Sewer, Streetlamps); a build panel with an eligible-only structure picker (cost, DC, rank, lot placement) plus Repair, Demolish and Upgrade on the selected structure; and the growth checklist (kingdom level, block fill, Overcrowding) with the growth action. All actions go through `Kingdom`; the controller never edits `burg.kingdom`.

## Where things live

| Layer | File |
| --- | --- |
| Types | `src/types/kingdom.ts` |
| Rule tables | `src/data/kingmaker.ts` (core), `kingmaker-activities.ts` (41), `kingmaker-events.ts` (45 + d% table), `kingmaker-structures.ts` (76) |
| FMG adapter | `src/model/political/kingdom-seed.ts` — derives suggestions from map data |
| Model | `src/model/political/kingdom.ts` — `Kingdom` singleton: CRUD + derived values |
| Settlements | `src/model/political/kingdom-settlements.ts` — Urban Grid geometry and derived settlement values |
| UI | `src/controllers/political/kingdom-sheet.ts` — `Controllers.KingdomSheet.open(stateId)` |
| Settlement UI | `src/controllers/political/settlement-editor.ts` — `Controllers.SettlementEditor.open(burgId)` |
| Entry point | `src/controllers/political/states-editor.ts` — the `kingdom` column (pencil) |
| Console | `FMG.Kingdom` |

## State

`state.kingdom?: KingdomSheet` — created by the dialog ("Found kingdom"), removed with "Remove sheet". Round-trips through `.map` saves automatically (whole-object stringify of `pack.states`). Size is **never stored**: it is derived from the state's provinces.

`burg.kingdom?: KingdomSettlement` holds the settlement's Urban Grid and structures. It is created lazily by `Kingdom.ensureSettlement(burgId)` on first access (village = 1 buildable block, water edge when the province has river/lake/swamp), persists through `.map` saves, and is deleted with the kingdom sheet. Settlement type is stored there so growth survives; otherwise it derives from population. `pendingBuilds` keeps a failed build's paid placement for a free retry next turn.

## Settlement operations

All building goes through `Kingdom` and costs a **Civic activity** from the same per-turn budget as the Activity tab:

- `buildStructure(burgId, structureId, { lots, grid, skill, border })` — validates level, Edifice, required rank, water border, capital-only, block rules (Residential/required neighbor), buildable block and free lots; pays RP/commodities up front (hard block when unaffordable); rolls the catalog construction skill at its DC. CS/S build (CS refunds half the commodities), F records a paid `pendingBuild`, CF turns the lots into Rubble.
- `repairStructure(burgId, instanceId)` — half cost, +2 item bonus from the existing structure, clears `damaged`.
- `upgradeStructure(burgId, instanceId, structureId)` — checks `upgradeFrom`, pays only the cost difference, expands the footprint inside the block when needed, and replaces the instance in place.
- `demolishLot(burgId, lot)` / `demolishStructure(burgId, instanceId)` — Engineering vs Control DC; CS clears a whole multi-lot structure or recovers 1d6 (single-lot), S demolishes one lot, F/CF leave Rubble (+1 Unrest on CF); infrastructure structures clear their grid flag.
- `growSettlement(burgId)` — checks the next-type requirement (kingdom level; village = 4 lots in one block, town = 2 lots in each of 4 blocks, city = 2 in each of 9; never Overcrowded), switches the stored type (unlocking blocks, adding the second metropolis grid) and awards the first `firstTown`/`firstCity`/`firstMetropolis` milestone XP (60/80/120, once per kingdom).
- `setBorder(burgId, grid, side, "land" | "water")` — allowed only while the grid is empty (rules: borders are fixed at founding); a water border needs a river, lake or swamp in the settlement's province.
- `itemBonusFor(stateId, activityId, skill?, provinceId?)` — the best structure item bonus for the activity: identical structures stack up to the settlement type's Max Item Bonus, different structures take the higher, overlapping settlements take the higher single-settlement bonus. Capital structures apply kingdom-wide; others cover their influence radius (province adjacency via cell neighbours, 0 for islands until bridged). Applied to `attemptActivity` and the Build/Repair/Demolish checks.
- On build: `Famous`/`Infamous` move Fame/Infamy, catalog `ruin` adds Ruin, and `firstBuildUnrest` reduces Unrest once per structure id per turn. Capacity, Consumption, housing and influence are always recomputed from the active structures (damaged ones stop contributing).

## Size

Kingdom Size = the number of provinces the state claims (`state.provinces.length`, min 1) — one province is one kingdom "hex". Size drives the tier (`SIZE_TIERS`): Resource Die type, Control DC modifier and Commodity storage. Control DC = `BASE_CONTROL_DC[level] + tier.dcMod`. Size is never stored on the sheet.

## Seeding (FMG → kingdom)

`Kingdom.suggest(stateId)` reads the map once and proposes a full sheet (see [kingdom-sheet.md §2.2](../plans/kingdom-sheet.md)):

- **Territory**: the state's provinces are the kingdom provinces (no "hex" terminology in the UI); per province the dominant biome/height yields terrain (Rough Terrain RP cost), rivers/lakes, and marker types yield features (bridges → Bridge, ruins/dungeons → Ruins, caves → Refuge, statues/sacred-* → Landmark, civil markers → Structure, raw-good deposits → Resource; danger markers keep a province uncleared). Deposits are kept per province for the commodity column and the income projection.
- **Settlements**: burgs of the state, typed by population (`population × scale × urbanization` vs the Village/Town/City/Metropolis thresholds), each with Consumption.
- **Founding development** (seeded once in `suggestKingdom`, not on every render): a province with a commodity gets a Work Site tagged with that commodity with probability = the state's **stability**; a food-deposit province becomes **Farmland** (1 Consumption offset) with probability `(prosperity + stability) / 2`, otherwise it stays a Farmland candidate.
- **Abilities**: start at 10; the charter, government and heartland selections apply their boosts/flaw (`Kingdom.create` recomputes them when overridden). FMG prosperity/stability/development are shown as *hints* for the free boosts.
- **Ruins/Unrest**: corruption%, shanty share, prosperity and stability seed the four Ruins (points below the threshold 10) and starting Unrest.
- **Government**: suggested from `state.form`; **charter** from diplomacy (Vassal → Grant, Suzerain/Ally → Expansion); **heartland** from the capital's terrain.
- **Relations**: Friendly/Ally/Neutral neighbors, Negotiation DC by neighbor size.
- **Proficiencies**: the government's 2 skills + the 4 invested leaders' picks (≤ 6 trained at level 1).

"Sync from map" re-derives territory and relations; everything else is user-owned.

## Derived values

`Kingdom.size/tier/controlDc/resourceDice/storage/consumption/income/settlementType/skillModifier/settlementsOf/itemBonusFor` — all pure over `pack` + the sheet. `skillModifier = ability mod + proficiency + invested-role status (+1/+2/+3) − Ruin penalty + Unrest tier (already signed)`. `income`: **Potential** counts every province deposit (×2 only for the province's designated Resource commodity, matching the Territory column); **Per turn** counts only Work Sites (1 per site, 2 when harvesting the Resource commodity; an improvement may be tagged `workSite:<commodity>`); the RP row shows the dice as Potential and the expected roll as Per turn. **Consumption** = the settlement Consumption total, with settlement structures applied (Mill/Sewer/Stockyard); **Farmland offsets 1 per settlement in its province (minimum 1)**, so a dense province is not short-changed by the province-granularity model. **Storage** is per commodity: the Size tier's base plus Granary/Lumberyard/Secure Warehouse/Foundry/Stonemason capacity. Upkeep adds **+1 Unrest per Overcrowded settlement** (Residential lots < blocks with structures).

## Sharp edges

- **No Living World / map-simulation integration.** The sheet only reads map data at founding and on "Sync from map"; it never mutates `pack` or drives the economy/stability/faction simulation.
- **User-facing overview:** `docs/wiki/Pathfinder.md` covers both Pathfinder layers (organizations and kingdoms); update it with UI changes. New literal strings belong in `src/locales/en.json` (the CLI extractor rejects the dynamic `t()` keys this feature already uses, so add them manually when needed).
- **Kingdom turns are manual.** Phase 4's "turn engine" is a user-clicked state machine over `state.kingdom` (phases, rolls, log) — no timers, no map-time coupling, no background execution.
- The pencil handler lives in the delegated `statesBodySection` click listener; keep it **before** the `icon-book` branch.
- `KingdomSheet` is both the controller export and a type name — the type is imported as `KingdomSheetData` in the controller to avoid `noRedeclare`.
- Locked states keep their sheet through regeneration; unlocked states lose it like any other state data.
