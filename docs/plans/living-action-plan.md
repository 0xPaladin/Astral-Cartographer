?# Plan — Living World Action Plan: a table of next-season intents

**Status:** Complete - phases 1-6 delivered (plan model, director split, army rows, pause, edits API, the plan editor, the HUD retirement, emergent forecasts, villain rows and overlay accents)
**Goal:** Before each season resolves, show one editable row per thing the simulation intends to do next turn — **Actor | Type | Action** — in a stock FMG editor table. The player edits, adds, deletes (pauses) or re-plans rows; stepping the season executes exactly the rows shown. The Living World HUD is retired: everything it did lives in the editor.

---

## 1. What exists today (audit)

| Piece | Where | State |
| :--- | :--- | :--- |
| Tick | `LivingModel.tick()` (`living-generator.ts:1009`) | `stepBackgroundSync` (Phase A, silent) → `stepSchemes` → `stepNotableEvents(living, 2)` (Phase B, the 1–2 beat director). Decisions are made *inside* the tick and leave no trace of what would have happened. |
| Director | `stepNotableEvents` (`:1166`) | Scores candidate beats (rebellion 86/95, border drift 80, succession 92, diplomacy 45/72, factions 62–88, states 60–84, religion 48, fiscal 42, all `+ rotation`), sorts, runs until 2 beats acted, caps headlines at 2 with `clampTickNews`. |
| State decisions | `stepSingleStateBeat` (`:9250`), `chooseAgenda` (`:7562`), `stepAgenda` (`:7665`) | Choose and execute in one call: complete / `startProject`, `advanceConstructions`, choose an agenda when idle (muster → pacify → suppress_faction → war → build_work), step it. The standing order lives in `sSim.agenda: StateAgenda` across ticks. |
| Faction decisions | `stepSingleFactionBeat` (`:8897`), `chooseFactionAgenda` (`:8634`), `stepSingleFactionAgenda` (`:8730`) | Same choose-and-execute pattern; standing order in `faction.agenda: FactionAgenda` (expand_network, build_work, subvert, crusade_or_raid, ascend). Also patron severance, turf clashes, raids and the ascension check. |
| Armies | `stepTactical` (`:3581`), `stepArmyOrders` (`:3689`), `stepFactionArmyOrders` (`:3720`), `tacticalTarget` (`:4863`) | Phase A moves **every** army toward its standing order's target each tick, whether or not its owner was picked as a beat; battles, sieges, replenishment and city strikes resolve there. |
| Villain schemes | `tickSchemes` (`living-schemes.ts:68`) | Already a plan: `scheme.steps[]` with `pending / active / done / failed`, one push per season, god view with Force / Expose / Abort / Reroll. |
| Emergent events | `stepRebellions` (`:6416`), `stepBorderDrift` (`:6520`), succession (inside the director), `stepDiplomacyResolutions` (`:5420`), `stepReligiousDrift` (`:8323`), `stepFiscalPolicy` (`:1932`) | Outcome decided at run time from the state *after* Phase A; rolls use `rng(tag, id)` seeded on `living.tick`. |
| UI | `controllers/living-hud.ts` (1,862 lines) | Bottom bar (pause / step / play / date / news) + fixed inspector cards + god-mode buttons. `LivingHud = { open, close, toggle, refresh, inspect, selectMarker }`. No table, no view of intent. |
| Table toolkit | `ui/dialog/table.ts` | `initEditorTable`, `renderEditorHeader`, `initColumnVisibility`, `renderEditorPagination`. Reference editor: `controllers/society/characters-editor.ts`. |
| Save | `services/io/epochs-format.ts:27` | Record 57 is `JSON.stringify(history)` minus snapshots — any new field under `pack.history.living` round-trips with no layout change. |

---

## 2. Locked decisions

1. **Plan → Edit → Resolve.** The director runs at the **end** of tick *N* and writes the rows for tick *N+1* into `living.plan`. Stepping the season executes the rows shown, then the director plans the next season. The table always shows what the next ⏵ will do.
2. **Rows are forecasts plus participation — the executors are untouched.** The plan never pre-commits a decision: agendas are still chosen by `stepSingleStateBeat` / `stepSingleFactionAgenda` at their exact current point in the tick, with the same rng streams and the same world state. A row says *who acts next tick, what their orders are forecast to be, with what priority, and why*. Editing a row (phase 2) writes the standing order immediately; until then, resolution re-derives every detail through the existing code. The only behaviour delta against the old director: the top rows are selected one phase earlier (end of tick instead of mid-tick), and a no-op row spends its slot instead of passing the baton to the next candidate.
3. **Delete = pause.** Deleting a state's or faction's row pauses that actor for the coming season: the row stays in the plan (struck through, restorable), the actor executes nothing notable, and **its armies pause** — no march, no battle, no siege; they hold and recover stance. The standing order survives untouched, so the director may re-issue the march next season. A paused row's `status` reads `skipped`.
4. **Armies are rows.** Every combat regiment gets a row each season (`state_army` / `faction_army`): a forecast of what its standing orders will have it do — engage, siege, march (with target), or hold with its rest stance. Army rows never count against the beat budget; they always execute unless paused. Resolution re-derives the actual engagement through `stepArmyOrders` / `stepFactionArmyOrders`, so battles stay exactly as they are; the row's label is the forecast.
5. **Row families** (the `Type` column): `state`, `faction`, `state_army`, `faction_army`, `villain` (phase 6), `province` (rebellion / border-drift events), `world` (succession, diplomacy, conversion; fiscal dispatches join in phase 5). State and faction rows are fully editable; villain, province and world rows are delete-only (delete = "this does not happen this season").
6. **The beat budget stays and becomes visible.** The director still plans at most `living.beatBudget` (default 2) notable rows per season, exactly as today; the rows that made the cut are the plan. Deferred actors appear in a grey **Standby** group (read-only, ＋ promotes one to a `user` row). The budget is a number input in the editor footer and serializes with the map. User-added rows may exceed the budget; the headline cap scales with the rows that executed rather than staying at 2.
7. **The editor table is the whole UI.** One `Controllers.LivingPlanEditor` dialog on the stock table toolkit hosts everything the HUD did: the table on top, and below it — in a scrollable bottom band — the transport strip (date · pause · step season · step year · play 1× / 4× · re-plan · add), the news ticker and the inspector card for the selected actor. The bottom `livingWorldHud` bar and `living-hud.ts` are retired; map click-to-inspect keeps working while the editor is open.
8. **Determinism.** No new rng streams: rows are pure forecasts, resolution re-derives. Row ids are deterministic (`${tick}:${kind}:${id}:${slot}`), so a saved `.map` replays identically. A row drawn by a marginal roll may differ from what resolves (documented, rare).
9. **No `.map` layout change.** `living.plan?: PlannedRow[]` and `living.beatBudget?: number` are optional and lazily initialized in `Living.init`, like `armies` / `projects` / `activeTroubles`. Nothing to migrate in `auto-update.ts`.

---

## 3. Target UX

| 🔍 | Actor | Type | Action | Target | Progress | Priority | Origin | Status | |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ◎ | Aeloria | State · Monarchy | Attacking ▾ | Karth (burg) ▾ | 0/1 | 84 · war agenda | director | — | 🗑 |
| ◎ | Aeloria | State · Monarchy | Completes work | Aqueduct · Aelor | 0/0 | 84 · ready | director | — | 🗑 |
| ◎ | Shadow Brotherhood | Faction · clandestine | Establishing outpost ▾ | Aelor ▾ | 1/2 | 82 · raid pending | director | — | 🗑 |
| ◎ | 1st Legion | State · Army | Marching ▾ | Karth | — | 0 · standing orders | director | — | 🗑 |
| | Nordmark | Province · rebellion | Rebellion spreads to Westmark | — | — | 95 · active rebellion | director | — | 🗑 |
| | Suolf II | Villain · usurp_throne | Push: assassinate the heir | — | 3/5 | 70 · scheme step | director | — | 🗑 ⚡ |
| | ~~Kharzun~~ *(standby)* | State · Theocracy | ~~Mustering troops~~ | capital | 0/1 | 60 · rotation 0.3 | standby | — | ＋ |

- **Row actions:** 🔍 zoom + select the actor in the inspector · 🗑 delete (pauses; restorable) · inline `▾` selects on Action and Target for editable families · ✖ revert to the director's choice (`origin === "user"` only) · ＋ promote a standby row.
- **Bottom band (scrollable):** transport (`⠿ date · ❚❚ · ⏵ season · ⏩ year · ▶ 1× · ▶▶ 4× · ⟳ Re-plan · ＋ Add action · Beats/season [2]`), the news ticker (click → zoom), and the inspector card for the selected actor — everything `living-hud.ts` does today, docked in the dialog.
- **Filters (persisted via `dialogState`):** search, type, origin, *Show standby*, *Show armies*, *Show last season's outcomes*. Column visibility persists through `initColumnVisibility` as in every editor.
- **Play mode:** the first inline edit pauses the clock (like a fiscal pin), so a 4× timer never races the user's change.

---

## 4. Architecture

```mermaid
flowchart LR
    subgraph TickN["tick N"]
        A["Phase A · stepBackgroundSync<br/>(economy, diffusion)"] --> B["resolveArmies<br/>(army rows; paused armies hold)"] --> C["stepSchemes"] --> D["resolveNotable<br/>(execute the committed notable rows)"] --> E["planNextTick<br/>(director writes tick N+1)"]
    end
    E -- "living.plan (tick N+1)" --> T["LivingPlanEditor<br/>Actor · Type · Action"]
    T -- "pause / edit / add<br/>(edits write the standing order)" --> B
```

### 4.1 Data model (`src/types/living.ts`)

```ts
export type PlanActorKind = "state" | "faction" | "state_army" | "faction_army" | "villain" | "province" | "world";
export type PlanOrigin = "director" | "user" | "standby";
export type PlanStatus = "done" | "failed" | "skipped";

export interface PlanActor {
  kind: PlanActorKind;
  /** state.i / faction.i / villain figure id / province.i; 0 for whole-world rows */
  id: number;
}

/** One row of `living.plan`: who acts on `tick`, forecast to do what, and why the director picked it. */
export interface PlannedRow {
  id: string;                        // `${tick}:${kind}:${id}:${slot}`
  tick: number;                      // the tick this row resolves on
  actor: PlanActor;
  /** army rows: the regiment within the owner */
  regiment?: number;
  /** executor tag: an agenda kind, "beat", "rebellions", "succession", "diplomacy", "march"... */
  action: string;
  label: string;
  /** map anchors: where the actor stands and (armies) where it is heading */
  cell?: number;
  targetCell?: number;
  score: number;
  reason: string;
  origin: PlanOrigin;
  /** counts against `beatBudget`; army rows do not */
  notable?: boolean;
  /** paused rows sit the season out; a state/faction row pauses its army rows too */
  paused?: boolean;
  /** the row that cascaded this pause, for exact restore */
  pausedBy?: string;
  status?: PlanStatus;               // set by resolve
  /** the director's order before a user edit, for ✖ revert (phase 2) */
  original?: StateAgenda | FactionAgenda | null;
  /** frozen emergent outcome (phase 5); province and world rows only */
  event?: WorldEvent;
}
```

`LivingWorldState` gains `plan?: PlannedRow[]` and `beatBudget?: number`.

### 4.2 Model (`src/model/physical/living-generator.ts`, new "Action plan" section; pure helpers in `living-plan.ts`)

- `ensurePlan()` — plans `living.tick + 1` when `living.plan` is missing or stale (fresh init, old save, first open). Public: the editor calls it before rendering.
- `planNextTick(living)` — the director. Scores every family with the same inputs and numbers `stepNotableEvents` used, sorts by score (tie: id), takes the top `beatBudget` as **director** rows and the next `STANDBY_ROWS` (6) as **standby** rows, then appends one forecast row per combat regiment. Nothing is committed: agendas stay where they are until resolution (or a user edit) touches them.
- `resolveArmies(living)` — occupies `stepTactical`'s exact slot in Phase A (`stepBackgroundSync` calls it where `stepTactical` was called). Same body, with one gate: an army whose row is `paused` skips `stepArmyOrders` / `stepFactionArmyOrders` and takes the rest stance (`restStance` / `factionRestStance`), so it neither marches, fights nor besieges this season. Cities regenerating, `autoUpgrade`, `replenishArmies` and `stepCityStrikes` run as before; the index of paused armies comes from `buildPlanIndex(living.plan, living.tick)` (`living-plan.ts`).
- `resolveNotable(living, sync)` — replaces `stepNotableEvents`: runs the committed notable rows in score order through `runNotableRow`, counting beats exactly as the old runner did; spring fiscal dispatches (decided only mid-tick) join the candidate list here as today until phase 5 folds them into the plan; the headline cap becomes `max(beatBudget, notable rows executed)` — identical to today's 2 until user rows exceed the budget.
- `runNotableRow(row, living, sync)` — dispatch by actor kind onto the unchanged executors: `stepSingleStateBeat`, `stepSingleFactionBeat`, `stepRebellions` / `stepBorderDrift`, `succeedRuler`, `stepDiplomacyResolutions`, `stepReligiousDrift`; records `status` (`done` / `failed` / `skipped`) on the row. Dead actors resolve to `skipped`.
- `pauseAction(rowId)` / `resumeAction(rowId)` — pause cascades to the owner's army rows (`pausedBy` marks the cascade so restore is exact); the standing order is never touched.
- `tick()` becomes: `ensurePlan` → advance calendar → `stepBackgroundSync` (with `resolveArmies` inside) → `stepSchemes` → `resolveNotable` → `syncTroubleLines` → `stepEschaton` → `planNextTick`.

### 4.3 Edits (phase 2; `LivingModel`, pure helpers in `living-plan.ts`)

| Method | Effect |
| :--- | :--- |
| `editAction(id, patch)` | Validates (`validateAction`), writes the standing order (`sSim.agenda` / `faction.agenda`), keeps `original`, marks the row `user`, refreshes its label. |
| `addAction(actor, patch)` | Creates a `user` row (slot `u1, u2…`) and its standing order for any idle actor. May exceed the beat budget. |
| `removeAction(id)` | Alias of `pauseAction` (delete = pause, §2.3). |
| `promoteStandby(id)` | Commit the previewed order as a `user` row this season. |
| `resetRow(id)` | Restore `original`, back to `origin: "director"`. |
| `actionOptions(actor)` / `actionTargets(actor, kind)` | Valid actions and targets, reusing the existing pickers: `pickWarTarget / pickReclaimTarget / pickFreeBurgTarget / pickConquerTarget`, `ownedProvinces` + rebellion filter, `eligibleFactionSuppressionTargets`, the `canBuild` loop, `PROJECT_BY_ID` × `projectTarget`, `pickMusterUnit`; `pickFactionNetworkTarget / pickFactionSubvertTarget / pickFactionCrusadeOrRaidTarget / canFactionAscend / pickFactionAssetNode`. |
| `validateAction(actor, action)` | `{ ok, reason }` from the gates the executors already check; the editor refuses with the reason as a tip. |

### 4.4 Controller: `src/controllers/living-plan-editor.ts`

- `export const LivingPlanEditor = { open, close, refresh, inspect }`, registered in `controllers/index.ts` as `LivingPlanEditor`.
- Dialog `livingPlanEditor`, class `dialog stable editorDialog`, built on `renderEditorHeader` + `initEditorTable` + `initColumnVisibility` + `renderEditorPagination`:

```ts
const columns: EditorColumn<PlannedRow>[] = [
  { key: "locate", width: "1.2em", permanent: true },
  { key: "actor", label: t("Actor"), width: "14em", permanent: true, sortBy: actorName, sortType: "alpha" },
  { key: "type", label: t("Type"), width: "12em", sortBy: actorType, sortType: "alpha" },
  { key: "action", label: t("Action"), width: "16em", sortBy: actionLabel, sortType: "alpha" },
  { key: "target", label: t("Target"), width: "14em", sortBy: targetLabel, sortType: "alpha" },
  { key: "progress", label: t("Progress"), width: "5em", sortBy: progressOf, sortType: "number", align: "right" },
  { key: "priority", label: t("Priority"), width: "4em", sortBy: r => r.score, sortType: "number", defaultSort: "desc", align: "right" },
  { key: "origin", label: t("Origin"), width: "5em", sortBy: r => r.origin, sortType: "alpha" },
  { key: "status", label: t("Status"), width: "5em", sortBy: statusOf, sortType: "alpha" },
  { key: "actions", width: "1.4em", permanent: true }   // per CONTEXT.md: column controls live here
];
```

- Each page is one HTML string injected once; one `change` and one `click` listener on the body read `event.target.closest("[data-id]")` through `getRowId` (delegation, no per-row closures).
- Action cell = `<select data-edit="kind">`, Target cell = `<select data-edit="target">` from `actionTargets`; plain text for villain / province / world rows, which only offer 🗑 (and the scheme row's ⚡ Force / Expose / Abort, calling the existing god-mode API).
- ＋ Add action renders one form row on top (actor select filtered by type, kind select, target select) → `addAction`.
- **Bottom band**: transport row (date, ❚❚, ⏵ season, ⏩ year, ▶ 1×, ▶▶ 4×, ⟳ Re-plan → `planNextTick`, ＋ Add, beats/season number input), the news ticker (click → zoom), and the inspector card — the `living-hud.ts` inspector markup and render functions move here, docked in the dialog; map clicks select while the dialog is open.
- The controller owns the clock (`step`, `play`, `pause`, `afterTick`) and dispatches the window event `living:ticked` after each tick; the table refreshes on it.
- Memory: rows are per-render views with names resolved at render time; `close()` clears `view.rows / all` as `characters-editor.ts:228` does; nothing is retained on close.

### 4.5 Renderer

`draw-living-overlay.ts` reads the standing orders (`sSim.agenda`, `faction.raidPending`) for war vectors, raids and badges — unchanged. Phase 6 adds a `data-origin="user"` attribute on vectors a player edited, styled from the overlay's own `<style>` block (the omnibar pattern), no style-schema change. Paused actors' vectors draw dashed until they re-issue.

---

## 5. Phased implementation

| # | Phase | Scope | Key files | Exit criteria |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Plan model & director split** ✅ | `PlannedRow` types; `planNextTick` (director forecast, standby group), `resolveNotable` / `runNotableRow`, `resolveArmies` (army rows + pause gate) replacing `stepTactical`, `ensurePlan`, `beatBudget`, `pauseAction` / `resumeAction` | `types/living.ts`, `living-generator.ts`, new `living-plan.ts`, new `living-plan.test.ts` | The existing Living World suites pass unchanged (they are the characterization tests); new plan tests: determinism, invariants (≤ budget notable rows, one row per army, ids unique), pause semantics (army holds, order survives, director may re-issue), save round-trip. Documented deltas: selection one phase earlier, no baton on no-op. |
| 2 | **Edits API** ✅ | `editAction`, `addAction`, `promoteStandby`, `resetRow`, `removeAction` (alias of pause), `actionOptions`, `actionTargets`, `validateAction`; player orders survive the step-time rebuild and execute beyond the beat budget; army rows take march orders that override the derived target | `living-generator.ts`, `living-plan.ts`, `types/living.ts` + tests | Edit a conquer target and the army marches there next tick; add a muster for an idle state and it musters; an invalid target is refused with a reason; `resetRow` restores the director's order; a player march order moves the regiment. |
| 3 | **Editor table** ✅ | `LivingPlanEditor` dialog: columns, inline selects, add / pause / promote / revert, filters, add-action form, transport clock; HUD 📋 entry point and `living:ticked` coordination | new `controllers/living-plan-editor.ts` + `.test.ts`, `controllers/index.ts`, `controllers/living-hud.ts`, `locales/en.json` | jsdom test: one `tr[data-id]` per row, a `change` on `[data-edit]` calls the model, close leaves no rows. `tsc`, Biome, build green. |
| 4 | **Retire the HUD** ✅ | Bottom band in the editor: transport, news ticker, inspector card (moved from `living-hud.ts`); map click-to-inspect; delete `living-hud.ts`; Tools / omnibar open the editor | `controllers/living-plan-editor.ts`, new `controllers/living-inspector.ts` + tests, delete `controllers/living-hud.ts` + `living-hud.test.ts`, `controllers/index.ts`, `ui/view-mode-switch.ts`, `app/map-commands.ts`, `locales/en.json` | Opening Living World shows table + bottom band; inspector, god mode, overlay and map clicks still work; no `livingWorldHud` in the DOM. |
| 5 | **Emergent forecast rows** ✅ | forecast / apply split for rebellions (ignite, spread, crush, defect, secede, collapse + aging), border drift, succession, diplomacy (peace suits + treaty feelers), religion, fiscal dispatches; outcomes frozen into `row.event` and applied verbatim; province and world rows delete-only | `types/living.ts`, `living-generator.ts` + tests | A forecast row's outcome is what resolves; deleting it suppresses the events; fiscal dispatches are rows; the characterization suite passes unchanged. |
| 6 | **Villain rows & overlay polish** ✅ | one row per active villain scheme (its push, outside the beat budget) with Force / Expose / Abort / Re-roll; paused and user-origin accents on the overlay vectors | `living-generator.ts`, `living-schemes.ts`, `living-plan-editor.ts`, `draw-living-overlay.ts` + tests | Every active scheme has one row per tick; row buttons call the existing god-mode API; pausing a scheme row holds the design for a season. |
| 7 | **Docs & context** | wiki `Living-World.md` (HUD → plan editor), completion record here, `docs/architecture/data-model.md` (`living.plan`), `npm run generate:assistant-context` | docs, `context.generated.ts` | Docs current; assistant context regenerated. |

Phases 1–2 land together; 3 depends on 2; 5 is independent of 3–4 and can run in parallel with them.

---

## 6. Tests

- **Characterization**: the existing suites (`living-generator.test.ts` 171 tests, `living-threats`, `draw-living-overlay`, `living-hud`) pass without behavioural edits.
- **Plan invariants** (`living-plan.test.ts`): after every tick the plan targets `living.tick + 1`; at most `beatBudget` notable director rows; one row per live combat regiment; ids unique; a second run with the same seed reproduces the same plan (determinism).
- **Pause**: pausing a state row skips its beat and its armies (regiment cell unchanged, stance rest, agenda object untouched); resuming re-issues; the director may re-plan the row next season; pausing an army row alone holds only that regiment.
- **Status**: executed rows record `done` / `skipped`; rows for actors absorbed mid-tick record `skipped`.
- **Save round-trip**: `parseHistory(serializeHistory(pack.history).json)` keeps `living.plan` and `beatBudget`.
- **Edits** (phase 2) and **editor** (phase 3, jsdom, mocking `Living` as `living-hud.test.ts` does) as in their phase rows.
- No Playwright in the loop (CONTEXT rule); an e2e spec for the editor is a follow-up on request.

---

## 7. Risks & accepted deltas

- **Selection timing.** The director scores at the end of tick *N* for tick *N+1*; the old director scored mid-tick. Inputs that Phase A moves (economy, diffusion, army positions) can flip a marginal score or gate. Accepted: rows are forecasts, resolution re-derives; only *which* rows run can differ, never *how* a row executes.
- **No baton — except there is one.** The director's standby rows stay in the resolver's candidate bench, so a no-op director row still passes the season to the next candidate, exactly like the old runner. The real remaining delta is selection timing: the bench is scored at the end of the previous tick, so a marginal gate can flip. Player orders always execute, ahead of the budget.
- **Fiscal dispatches** are rows as of phase 5: the spring drift still runs in Phase A, but the forecast dry-runs it at plan time and a per-state row gates each dispatch (delete = the drift happens silently).
- **Army labels** are forecasts: a regiment forecast to march may find an enemy in range at resolve and engage instead — the executor, not the label, is authoritative.
- **Row volume.** States + factions + one row per regiment + events on a 30-state map is a few hundred rows; paging (100) handles it, armies get a filter and Standby is collapsed by default.
- **Later, not now:** hero parties as rows fit the same `PlannedRow` shape once the state / faction path has shipped.

---

## 8. Phase 1 completion record (done)

**Shipped:** `src/types/living.ts` (`PlannedRow`, `PlanActor`, `PlanActorKind`, `PlanOrigin`, `PlanStatus`, `living.plan`, `living.lastPlan`, `living.beatBudget`), `src/model/physical/living-plan.ts` (pure helpers: `STANDBY_ROWS`, `planRowId`, `planArmyKey`, `buildPlanIndex` — the per-tick index of paused armies and actors), `src/model/physical/living-generator.ts` (`beatBudget`, `ensurePlan`, `planNextTick`, `readinessFor`, `armyForecastRows`, `forecastArmyRow`, `placeLabel`, `resolveNotable`, `runNotableRow`, `pauseAction`, `resumeAction`, `resolveArmies`; `stepNotableEvents` and `stepTactical` retired), `src/model/physical/living-plan.test.ts` (new, 9 tests).

- **Tick shape**: `ensurePlan` → calendar → `stepBackgroundSync` (now calling `resolveArmies` in `stepTactical`'s exact Phase A slot) → `stepSchemes` → `resolveNotable` → `syncTroubleLines` → `stepEschaton` → `planNextTick`. The director only forecasts: agenda choice and every execution detail still happen at their original points in the tick through the unchanged executors (`stepSingleStateBeat`, `stepSingleFactionBeat`, `stepRebellions`, `stepBorderDrift`, `succeedRuler`, `stepDiplomacyResolutions`, `stepReligiousDrift`), with the same rng streams (the faction beats keep sharing one `rng("faction:agendas", tick)`).
- **`planNextTick`** mirrors the old candidate scoring 1:1 (rebellions 86/95, border drift 80, spring succession 92, diplomacy 45/72, factions 62–88, states 60–84, spring religion 48, all `+ rotation`), takes the top `beatBudget` (default 2) as director rows and the next `STANDBY_ROWS` (6) as standby rows, then appends one forecast row per live combat regiment (engage / siege / march with `targetCell` / hold with its rest stance; state forecasts respect the forced-march no-engage rule). `readinessFor` is the plan-time mirror of `stepPassiveTimers` (projects and constructions at `turnsLeft <= 1` feed the state beat's urgency score).
- **`ensurePlan` rebuilds at step time** so interventions made between ticks (god mode, editors) land on the next season; player pauses are carried across the rebuild by deterministic row id, together with `pausedBy` and their `skipped` status. `planNextTick` keeps the season just resolved as `living.lastPlan` for the editor's Status column.
- **Pause**: `pauseAction` marks the row `paused` / `skipped` and cascades to its owner's army rows (`pausedBy` marks the cascade); `resumeAction` restores exactly that set. `resolveArmies` holds paused armies — no orders, rest stance, row `skipped` — while city regeneration, `autoUpgrade`, `replenishArmies` and `stepCityStrikes` run as before. The standing order is never touched, so the director re-issues the march next season.
- **`resolveNotable`** runs the committed notable rows with the old beat counting; spring fiscal dispatches stay resolve-time candidates until phase 5; the headline cap is now `max(beatBudget, notable rows executed)` — identical to today's 2 until user rows exceed the budget.
- **Verified**: `npx tsc --noEmit` clean; Biome clean on the touched files; full unit suite **309 files / 4,076 tests green** (including the 171-test `living-generator.test.ts` characterization suite unchanged and 28 `src/model/physical` suites, 589 tests); `living-plan.test.ts` covers plan invariants, cross-rebuild determinism, pause semantics (state + single army, cascade and exact restore), step-time rebuild carry-over, beat budget, removed actors and the save round-trip. No Playwright.

---

## 9. Phase 2 completion record (done)

**Shipped:** `src/types/living.ts` (`PlanEditPatch`, `PlanTargetOption`, `PlanActionResult`, `PlannedRow.was`), `src/model/physical/living-plan.ts` (`planActionOptions` — the per-family action catalog), `src/model/physical/living-generator.ts` (`removeAction`, `actionOptions`, `actionTargets`, `validateAction`, `editAction`, `addAction`, `promoteStandby`, `resetRow`, `stateAgendaFromPatch`, `factionAgendaFromPatch`, `stateAgendaLabel`, `factionAgendaLabel`, `plannedArmyTarget`, `reforecastArmyRow`, `actorAlive`), and 10 new tests in `living-plan.test.ts` (19 total).

- **`editAction`** validates through `validateAction`, writes the standing order immediately (`sSim.agenda` / `faction.agenda`), records `original` + `was` on first edit for exact revert, refreshes the row's label with the same wording the director uses, and marks it `origin: "user"`. Army rows take `{ kind: "march", targetCell }` orders; `stepArmyOrders` / `stepFactionArmyOrders` prefer the planned target over the derived one while combat engagement stays as-is. Province, world and villain rows are delete-only.
- **`addAction`** queues an order for a state or faction whose only row is paused (the paused row makes room); an actor with an active row is refused with "already planned" — edit instead. The fresh row carries `original: null`, so `resetRow` removes it and clears the order it wrote.
- **`promoteStandby`** commits a standby actor's previewed order (via `chooseAgenda` / `chooseFactionAgenda` when idle) as a `user` row; **`resetRow`** restores `was` / `original` — including back to `standby` — and re-forecasts army rows.
- **`validateAction`** reuses the executors' own gates: conquer needs a foreign target and a field army, pacify needs one of your provinces, build_work a burg of yours (and a known building id), muster a musterable unit, suppress a hostile or clandestine faction; faction patches check the target shape and, for `build_work`, an owned asset or a commissioned project; army cells must be finite, in range, and neither water nor mountain.
- **Player orders survive the step-time rebuild**: `ensurePlan` carries `origin: "user"` (with `was`, `original`, `reason`, and for army rows the march action, label and target) by deterministic id, and re-adds player orders the candidate slice dropped when their actor is still alive (`actorAlive`). `resolveNotable` extends the budget by the number of player rows, so they always execute and their headlines count.
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **309 files / 4,086 tests green**; the new tests cover the phase's exit criteria — an edited conquer target marches the army and advances the agenda, an added muster musters with a headline, invalid targets are refused with reasons (foreign province, sea cell, delete-only row), `resetRow` restores the director's order byte-for-byte, a promoted standby acts and can be steered, player orders survive the rebuild and exceed the budget, a player march order moves the regiment, faction edits validate and revert, and the option/target catalogs list what the editor will offer. No Playwright.

---

## 10. Phase 3 completion record (done)

**Shipped:** `src/controllers/living-plan-editor.ts` (new), `src/controllers/living-plan-editor.test.ts` (new, 8 tests), `src/controllers/index.ts` (`LivingPlanEditor` registry entry), `src/controllers/living-hud.ts` (a 📋 button opening the editor; `living:ticked` dispatch and listener so both surfaces stay live whichever drives the clock), `src/locales/en.json` (the editor's catalog strings, inserted in the extractor's sort order).

- **The table**: eleven columns on the stock editor toolkit (`initEditorTable`, `renderEditorHeader`, `initColumnVisibility`, `renderEditorPagination`, `bindColumnSorting`) — locate, Actor, Type (`State · Monarchy`, `Faction · underworld`, `Army`, `Province`, `World`), Action (inline select from `Living.actionOptions`), Target (inline select from `Living.actionTargets`, preselecting the standing order's current target), Progress (`p/required` read live from the standing order), Priority (score with the director's reason as tip), Origin (Director / Player / Standby), Status (✓ done, ✗ failed, ⏸ skipped, `—`), row buttons, and the trailing empty `actions` column per CONTEXT.md. Pages are one HTML string; one delegated `click` and one `change` listener on the body.
- **Editing flow**: picking an action with no targets applies `editAction` at once; picking one that needs a target puts the row in a waiting state (`pendingKinds`, cleared on close) until a target is picked, then applies both together; re-picking the applied action is a no-op. Refusals surface as `notify()` warnings. Row buttons: 🗑 hold (delete = pause), ↺ resume, ＋ promote a standby row, ✖ revert a player order. Paused rows render struck-through; last season's outcomes join the table through the *Last season* filter (on `living.lastPlan`).
- **The add form**: actor select (every living state and active faction) → action select → target select → `+ Order`, calling `addAction`.
- **Transport**: the editor owns a clock (pause, step season, step year, play 1× / 4×) over `Living.tick` with the HUD's own after-tick sequence (`syncWorld`, layer redraw, refresh); a `Beats per season` input writes `living.beatBudget` and re-plans; ⟳ Re-plan re-runs the director. `living:ticked` (detail `hud` / `editor`) keeps whichever surface is not driving the clock in sync, with no double refresh.
- **Filters** persist through `dialogState`: search, type, *Standby* (off by default), *Armies* (on), *Last season* (off). Opening twice is harmless; `Dialog.close` runs the cleanup (listener off, pending picks forgotten, table view emptied).
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **310 files / 4,094 tests green**; the jsdom suite covers rendering (rows, hidden standby until filtered), immediate vs deferred action edits, target application, row buttons, map locate, the add form, the transport, and clean close. No Playwright.

---

## 11. Phase 5 completion record (done)

**Shipped:** `src/types/living.ts` (`RebellionEvent`, `RebellionEventKind`, `BorderDriftEvent`, `PeaceEvent`, `TreatyEvent`, `ConversionEvent`, `PlanEvent`; `PlannedRow.event` is now the typed frozen forecast), `src/model/physical/living-generator.ts`, and 5 new tests in `living-plan.test.ts` (24 total).

- **Forecast / apply split.** The whole-realm runners are gone (`stepRebellions`, `stepBorderDrift`, `stepDiplomacyResolutions`, `stepTreaties`, `stepReligiousDrift`). Each is now a `forecast*` that runs at plan time over an overlay � the rebellion pass tracks predicted rebellion state, aging and spread per province without touching the world � and an `apply*` that executes the frozen events in order, guarding each against a world that moved on. The forecast is side-effect-free: its overlay copies rebellion objects, and the pass's pacification-window expiry is evaluated against the tick the row resolves on.
- **Frozen rows.** One row per family per season, exactly as before, now carrying its concrete outcome: rebellions (ignite / spread / crush / defect / secede / collapse, plus an `aged` list so unchecked risings still season), the single border flip with its cells, peace suits and treaty feelers per pair, spring conversions with their pressure (so the applied flips need no second roll), and per-state spring fiscal dispatches (the drift itself still runs in Phase A; the row gates the dispatch). Labels are the headline: "Sudmark Rising erupts in Sudmark; spreads into Nordmark", "Nordmark drifts from Aeloria to Khazadia", "Aeloria sues Khazadia for peace; 2 treaty feelers".
- **Determinism.** Forecasts roll with the seeded per-tag streams (`religion:drift`, `peace`, `treaty:�`), which are position-independent, so the display plan and the step-time rebuild produce byte-identical events; apply re-rolls nothing. `convertProvince` (the god-mode and console API) keeps its exact behavior � it is now pressure + roll + the shared `applyConversion`.
- **Guarded apply.** Every event re-checks its world (province and state alive, rebellion still present, garrison changes) and silently drops what no longer applies; the fiscal dispatch additionally requires the state in the tick's actual `fiscalChangedStates`, so a stale forecast cannot fabricate a headline.
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **310 files / 4,099 tests green** � including the 178-test `living-generator.test.ts` characterization suite unchanged (rebellion ignition, spread, crush, defect, secede, collapse and the flavor/drain lifecycle all behave as before). New plan tests: the ignite forecast is frozen with its concrete event and headline, pausing the row suppresses the rising and its news, the applied forecast lands verbatim (`done`), peace suits freeze per pair and a paused diplomacy row keeps the war while the resolved one signs it, and spring carries the religion row and delete-only fiscal dispatch rows. No Playwright.

---

## 12. Phase 4 completion record (done)

**Shipped:** `src/controllers/living-inspector.ts` (new - the inspector, villain-scheme god view and sandbox interventions, mounted by the editor), `src/controllers/living-inspector.test.ts` (new, 15 tests, ported from the retired HUD suite), `src/controllers/living-plan-editor.ts` (the dispatches band, eschaton and date-to-Legends, inspector mount, overlay lifecycle, an `inspect` entry), `src/controllers/living-plan-editor.test.ts` (+4 band tests), `src/controllers/index.ts` (the `LivingHud` registry entry removed), `src/ui/view-mode-switch.ts` and `src/app/map-commands.ts` (the Living World entries now open the editor), `src/controllers/political/burgs/burg-editor.ts` + `provinces-editor.ts` (their Living links call `LivingPlanEditor.inspect`), `src/locales/en.json` (196 catalog strings - the HUD's raw literals are now translated keys). **Deleted:** `src/controllers/living-hud.ts` and `src/controllers/living-hud.test.ts`.

- **One surface.** The bottom band docks everything the HUD did: the dispatches list (latest 8, click to zoom), the eschaton clock beside the date (the date opens the Legends browser), and the inspector panel below. The table keeps its own scroll; the band scrolls under it.
- **`LivingInspector`** owns the selection, the map-click wiring (`#map`/`#viewbox`: burg, then alt-cell, state, marker, cell), the overlay-popup clicks, and every card: state (fiscal chips with pins, works, upstream economy, agenda, manage, suppression, issues & crises, god mode), province, burg, cell, figure (vitals, doctrine, paths) and landmark - plus the villain-scheme god view on its own tab. Interventions report back through an `onChange` hook (the editor resyncs, redraws and refreshes its table) and an `onMessage` hook (the editor's status line). Mounting is additive: the module renders its own scoped style block, and `unmount` drops the selection and detaches the map listener.
- **Entry points**: the view-mode Living World button, the omnibar's "Open Living World" command, and the native editors' Living links all reach `LivingPlanEditor.open()` / `.inspect(kind, id)`. No `livingWorldHud` element exists any more.
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **310 files / 4,099 tests green**. The 15 inspector tests carry the retired HUD suite's coverage (cards, section order, fiscal chip rows, manage buttons, suppression, rebellions across the three inspectors, scheme god actions, map-click selection, clear), and 4 new editor tests cover the band: dispatches render and click-zoom, the eschaton clock, the date opening the Legends browser, and `inspect` docking a card. No Playwright.
---

## 13. Phase 6 completion record (done)

**Shipped:** `src/model/physical/living-schemes.ts` (`advanceScheme` per-scheme executor, `schemePushForecast` for the row, `tickSchemes` kept as the bulk path for the runtime suite), `src/model/physical/living-generator.ts` (`resolveSchemes` replaces the wholesale tick: schemes advance through their plan rows, a paused row lifts the push line and holds the design for a season; `villainRows` plans one row per active scheme outside the beat budget), `src/controllers/living-plan-editor.ts` (villain rows render the mastermind, the goal label and the scheme god actions Force / Expose / Abort / Re-roll, each resyncing the world through the intervention path), `src/renderers/draw-living-overlay.ts` (vectors carry `paused` and `user` from the coming season's plan rows; paused vectors draw faded with a tight dash and no flow animation, player-driven vectors gain the `data-origin="user"` accent, a bolder stroke and a pen mark on the label), and tests everywhere (+2 plan, +1 editor, +2 overlay: 26/12/11).

- **Beat economics preserved**: villain rows are not notable - they resolve in their own pass at `stepSchemes`' exact old slot (Phase A done, before `resolveNotable`), so every active scheme still pushes every season and never competes for the beat budget. Pausing a scheme row is the only way to hold a design, and it clears the scheme's expense line for that season.
- **Forecasts stay forecasts**: the row carries the active step's verb, label, channel progress and cell; resolution re-derives the push through the unchanged runtime (funding gates, covert-verb border checks, completion predicates) with the same seeded streams.
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **310 files / 4,104 tests green**. New tests: a scheme's push is frozen into its row (verb, mastermind, channel progress) and resolves with an attempt logged, pausing the row skips the push and marks the row skipped, the editor renders the villain row with its goal label and scheme buttons and `Force` runs the god API through the resync path, vectors read `paused` / `user` from the plan rows and render the paused (dashed, faded, non-animated) and player (`data-origin="user"`, pen-marked label) accents. No Playwright.
---

## 14. Playtest tuning (done)

**Shipped:** `src/types/living.ts` (`PlannedRow.targetLabel`), `src/model/physical/living-generator.ts`, `src/model/physical/living-schemes.ts`, `src/controllers/living-plan-editor.ts` (+ tests), `src/locales/en.json`. **Deleted:** `src/controllers/living-inspector.ts` and its test.

- **Readable actors.** Rebellion forecasts are now one row per afflicted province (actor = the province name, not "The provinces") and resolve in their own pass before the notable rows, outside the beat budget — the same throughput the old whole-realm pass had, with per-province rows you can pause individually. Rebellion rows count toward the season's headline room so their news is not clipped.
- **Short actions.** Forecast rows show a short verb in the Action cell (Uprising, Spreads, Crushed, Defects, Secession, Collapse, Drift, Peace, Conversions, Fiscal turn, Succession); villain rows show their active step verb; the full sentence stays as the row tooltip.
- **Army targets.** The Target cell reads the concrete aim: `Burg (attack)` / `Burg (siege)` when marching on a settlement, the enemy regiment's name when engaging one, `Place (fortify/encamp/ambush)` when holding. The action cell reads March / Engage / Siege / Hold.
- **Villain rows.** Actor = the mastermind, Action = the step verb, Target = the step's target names, Progress = seasons left; the Force / Expose / Abort / Re-roll buttons stay on the row.
- **Filters.** The toggles are real styled checkboxes with descriptive labels ("Show army rows", "Show standby rows", "Show last season") and tooltips — they render now (the old bare checkboxes were hidden by the global checkbox rule).
- **The inspector is gone.** The bottom band keeps only the dispatches; the same information lives in the editors that own it (States/Budget/Stability/Provinces/Burgs/Cell info, and the Characters editor's villain scheme sheet with the god actions). The native editors' Living links open the plan and zoom to the entity.
- **Verification**: `npx tsc --noEmit` clean; Biome clean; full unit suite **309 files / 4,089 tests green** — including the 178-test characterization suite. No Playwright.