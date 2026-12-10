# Plan — Watched Tactical Battles on the Lanchester Core

Updated: 2026-12-07. **Status: Phases 0-6 and 8 shipped; Phase 7 TBD (replay/report/export).**

Source of truth for the port: `azgaar/master` at `v1.161.0` (commit `3b2435b7`, plus the
post-release fixes through `2f7c7742`). This fork's last upstream sync is `74136292`
("goods improvements", the commit the `v1.158.0` merge pulled).

Companions: [Battle-Engine.md](../wiki/Battle-Engine.md) (Lanchester model),
[mod-merge-plan.md](mod-merge-plan.md) (in-tree mod discipline),
[living-fmg-native.md](living-fmg-native.md) §10 (why the Lanchester core is kept).

---

## 1. Goal

Add the watchable, order-driven battle from upstream FMG (`v1.159.0`) **without replacing** the
fork's combined-arms resolution:

- **Watch**: a real tactical battle on the map's ground — battalions, generals, tactics, flanks,
  morale, terrain, weather, day/night, player orders.
- **Auto-resolve**: the existing Lanchester + `MATCHUP` + magic engine, unchanged.
- **One outcome contract**: whichever path is used, losses land in `ArmyUnit[]` and the existing
  `BattleOutcome` / `BattleSideReport` / `BattleSummary` path applies capture, reports and map state.

The tactical engine is the **resolver while watched**. The Lanchester engine is the **fast resolver**.
They are allowed to disagree; auto-resolve is an estimate, a watched battle is the battle that happened.

---

## 2. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | Watched battles are **tactical-authoritative** | Orders and generals must actually change the result, otherwise the screen is a puppet show |
| D2 | Auto-resolve stays **Lanchester-authoritative** | Keeps the fork's roster fidelity, speed and seasonal AI cost |
| D3 | Magic and `MATCHUP` are injected into the tactical engine | The tactical engine has no fantasy layer; this is the only real fork patch |
| D4 | The tactical **engine and renderers** are ported; the upstream **controller is not** | Upstream's controller imports the v1.160 semantic-names module and the v1.159 Chronicle/events module, neither of which exists here |
| D5 | `finalizeBattle()` is the single writer of the outcome | One report shape, one capture path, one place to test |
| D6 | Battles are not persisted | Only results and (later) replay data are; no new `.map` record in v1 |

### Why not port the controller

`src/controllers/political/battle/battle-screen.ts` (2,427 lines) imports:

- `@/model/society/names/name-bases` and `.../names-generator` — the v1.160 semantic-names rewrite.
- `@/model/story/dates` and `@/model/story/events` — the v1.159 Chronicle, not present in this fork.

The engine itself is clean; `battle-site.ts` and `replay.ts` are the only model files that reach into
those modules. Porting the controller would drag in the whole semantic-names and Chronicle subsystems.
Instead, port the engine + renderers and write a fork-owned viewer on top (about 1.2–1.8k lines,
including the orders UI).

---

## 3. Architecture

```
                 ┌─────────────────────────────┐
  player flow →  │ src/controllers/political/  │
                 │ military/battle-screen.ts   │  (existing: setup, odds, report, capture)
                 └──────────────┬──────────────┘
                    Watch       │        Auto-resolve
                                ▼
                 ┌─────────────────────────────┐     ┌────────────────────────────┐
                 │ model/battle/tactical/      │     │ model/battle/battle.ts     │
                 │ adapter + type + magic     │     │ resolveBattle / stepRound  │
                 └──────────────┬──────────────┘     └─────────────┬──────────────┘
                                ▼                                  │
                 ┌─────────────────────────────┐                   │
                 │ model/political/battle/     │                   │
                 │ Battles.create/tick/...     │                   │
                 └──────────────┬──────────────┘                   │
                                ▼                                  │
                 ┌─────────────────────────────┐                   │
                 │ renderers/battle/*          │                   │
                 │ + controllers/.../viewer    │                   │
                 └──────────────┬──────────────┘                   │
                                ▼                                  ▼
                 ┌──────────────────────────────────────────────────┐
                 │ finalizeBattle(session, rng, tacticalResult?)     │
                 │ → BattleOutcome → applyResults / capture / report │
                 └──────────────────────────────────────────────────┘
```

### Ownership

| Layer | Owner | Path |
|---|---|---|
| Strategic army/session | fork | `src/model/battle/battle.ts`, `src/data/battle-config.ts`, `src/data/rosters/**` |
| Tactical engine | upstream (port) | `src/model/political/battle/**` |
| Tactical rendering | upstream (port) | `src/renderers/battle/**` |
| Adapter + magic + matchup | fork | `src/model/battle/tactical/**` |
| Watched-battle screen | fork | `src/controllers/political/battle/tactical-battle.ts` |
| Existing battle dialog | fork | `src/controllers/political/military/battle-screen.ts` |

---

## 4. Data mapping

### 4.1 Armies

| Fork | Tactical engine |
|---|---|
| `BattleSide { factionId, armyId, units }` | `BattleSide { regiments, ... }` built from `BattleRegiment[]` |
| `ArmyUnit { type, count, exp }` | `BattleRegiment.troops[type] = count` |
| `Regiment { state, i, name, units }` | `BattleRegiment { state, i, name, icon, troops, upkeep, stability, distance }` |
| `BattleModifiers` | `BattleSetup` field/type/weather/hour inputs |
| `SideMagic` | `Battle.magic` fork extension |

`BattleRegiment` is built in the adapter, not by porting upstream's `Military.getTroops()` setup path.

### 4.2 Unit stats

`UnitType` has `attack, defense, charge, missile` and no `speed`/`range`/`morale`. The mapping lives in
`src/model/battle/tactical/mapping.ts` and is tunable in one place:

| Tactical field | Source |
|---|---|
| `attack`, `defense` | `UnitType.attack`, `UnitType.defense` (rescaled to the tactical range) |
| `range` | `missile > 0 ? clamp(60 + missile * 40, 60, 300) : 0` |
| `speed` (km/h) | category table: `melee 4.3`, `ranged 4.0`, `cavalry 9.0`, `artillery 2.5`, `monster 6.0`, `spellcaster 4.0` |
| `morale` / `steadiness` | `0.6 + 0.04 * exp` clamped, by category baseline |
| `power` | upstream `getUnitPower(traits)`; our `power` is not written back |
| `category` | `UnitType.category` (fork extension on `MilitaryUnit`) |
| `type` | `cavalry/monster → mounted`, `artillery → machinery`, `ranged/spellcaster → ranged`, `melee → melee` |

Spellcasters are `ranged` in v1 and carry magic. A dedicated `caster` kind is Phase 6 optional.

### 4.3 Magic

Add `magic: Record<Side, SideMagic>` (default zeros) to `Battle` / `BattleSetup`. Effective values are
damped by the enemy's `resist` before use, exactly as `aggregateSideMagic` does today.

| Power | Tactical insertion point |
|---|---|
| `ward` | `Battles.fight()` — incoming `blows *= 1 - ward` |
| `hex` | `Battles.fight()` — incoming `blows *= 1 + hex` |
| `heal` | after `Battles.fight()` — restore men per round, capped at `battalion.initial` |
| `terror` | `Battles.steady()` — extra morale loss when losses land |
| `arcaneSiege` | `Battles.startRound()` / wall cover — reduce wall tier or cover |
| `resist` | adapter — damp enemy ward/hex/terror/arcaneSiege |

### 4.4 Matchup

`MATCHUP` is a 6×6 category table; the tactical engine has no equivalent. Add a `category` to each
`MilitaryUnit` and multiply the striker's `power` in `Battles.fight()` by
`MATCHUP[attacker.category][target.category]`. Keep the table in `src/data/roster-content.ts` as the
single source.

### 4.5 Terrain and modifiers

`BattleModifiers` map to the tactical setup, not to multipliers on armies:

| Modifier | Tactical representation |
|---|---|
| walls | `BattleType = "siege"` + `Battlefield` burg walls |
| river crossing | field water at the approach axis |
| encamped / ambushed | `BattleType = "ambush"` / initial formation |
| terrain | `Battlefield` from `pack.cells` (biome, height, river) |
| lord skill | side `tactic`/morale seed (v1), explicit trait later |

---

## 5. Port manifest

Baseline: `v1.161.0`. Paths are relative to the repo root.

### 5.1 Engine — port

| File | Decision |
|---|---|
| `src/model/political/battle/battle.ts` | port + patch (magic, matchup) |
| `src/model/political/battle/battalion.ts` | port |
| `src/model/political/battle/battle-balance.ts` | port |
| `src/model/political/battle/battle-rules.ts` | port |
| `src/model/political/battle/battle-scale.ts` | port |
| `src/model/political/battle/battlefield.ts` | port |
| `src/model/political/battle/cliffs.ts` | port |
| `src/model/political/battle/formations.ts` | port |
| `src/model/political/battle/general.ts` | port |
| `src/model/political/battle/keyframes.ts` | port |
| `src/model/political/battle/movement.ts` | port |
| `src/model/political/battle/pathfinding.ts` | port |
| `src/model/political/battle/sight.ts` | port |
| `src/model/political/battle/time.ts` | port |
| `src/model/political/battle/weather.ts` | port |
| `src/model/political/battle/works.ts` | port |
| matching `*.test.ts` files | port |

### 5.2 Engine — skip (v1)

| File | Reason |
|---|---|
| `battle-site.ts` | ported with a shim: `getPlaceName` uses `pack.cultures[...]?.name` instead of `Names.getCulture` |
| `replay.ts` | imports `@/model/story/{dates,events}`; Phase 7 |
| `battle.test.ts` fixture references | adapt to `getDefaultMilitaryUnits()` traits |

### 5.3 Renderers — port

`src/renderers/battle/`: `battle-camera.ts`, `draw-battle-burg.ts`, `draw-battle-cliffs.ts`,
`draw-battle-debug.ts`, `draw-battle-ground.ts`, `draw-battle-light.ts`, `draw-battle-overlay.ts`,
`draw-battle-relief.ts`, `draw-battle-scene.ts`, `draw-battle-weather.ts`, plus tests.

### 5.4 Controllers — do not port

`battle-screen.ts`, `battle-configure.ts`, `battle-animation.ts`, `battle-report.ts`. Write the
fork-owned viewer instead; port the export/replay pieces in Phase 7 if wanted.

### 5.5 Data and types — port/patch

| File | Work |
|---|---|
| `src/data/battle-options.ts` | copy verbatim |
| `src/data/id-labels.ts` | append `BATTLE_TYPE_LABELS`, `BATTLE_ORDER_LABELS`, `BATTLE_TACTIC_LABELS`, `BATTLE_OUTCOME_LABELS`, `BATTLE_STATUS_LABELS`, `BATTLE_ACTION_LABELS`, `getOutcomeLabel` |
| `src/types/military.ts` | not touched in Phase 0; the engine uses the fork's `BattleUnit` (`src/model/political/battle/battle-unit.ts`) |
| `src/model/political/military-units.ts` | fill the new traits in `getDefaultMilitaryUnits()` and `getAstralMilitaryUnits()`; keep `power` for existing callers |
| `src/model/units.ts` | add `LengthUnit`, `getLengthUnits`, `getLengthUnit`, `formatLength`, `getSpeedUnit` (from upstream) |
| `src/utils/path-utils.ts` | add `walkLine` (from upstream) |
| `src/utils/logger.ts`, `src/app/chrome/advanced-options.ts` | add the `battle` diagnostics mode and its Advanced options row |
| `src/types/gifenc.d.ts` | only if GIF export lands (Phase 7) |
| `scripts/battle-diagrams.mjs` | optional docs tooling |

### 5.6 Docs

| File | Work |
|---|---|
| `docs/wiki/Battle-Engine.md` | add "watch vs auto-resolve" and the adapter contract |
| `docs/wiki/Battle-Simulator.md` | rewrite to cover both modes; keep the Lanchester round table as auto-resolve |
| `docs/domain/battles.md` | port upstream domain doc, add a fork note at the top |
| `docs/architecture/data-model.md` | add `Battle.magic` / `MilitaryUnit` traits |
| `README.md` | one line in Core Features |
| `MERGING.md` | add the battle touch-points |

---

## 6. New fork files

| File | Responsibility |
|---|---|
| `src/model/political/battle/battle-unit.ts` | `BattleUnit`: the engine's unit shape (traits + category), decoupled from stock `MilitaryUnit` |
| `src/model/political/battle/test-units.ts` | stock units with tactical traits, for the ported engine tests |
| `src/model/battle/tactical/mapping.ts` | `UnitType → MilitaryUnit` traits, category→kind, matchup lookup |
| `src/model/battle/tactical/adapter.ts` | `toTacticalSetup(session)`, `applyTacticalResult(battle, session)`, `runTacticalHeadless(setup)` |
| `src/model/battle/tactical/type.ts` | `defineBattleType(attacker, defender, cell)` + empty/map field selection, adapted from upstream's controller |
| `src/model/battle/tactical/magic.ts` | `SideMagic` defaults, damping, per-power application helpers |
| `src/controllers/political/battle/tactical-battle.ts` | watched-battle screen: scene, controls, orders, callback |
| `src/controllers/political/battle/tactical-battle.test.ts` | controller-level tests |
| `src/model/battle/tactical/parity.test.ts` | Lanchester vs headless tactical calibration |

### Adapter signature sketch

```ts
export interface TacticalOptions {
  seed: number;
  hour?: number;
  lat?: number;
  settings?: BattleSettings;
}

export function toTacticalSetup(session: BattleSession, options: TacticalOptions): BattleSetup;
export function runTacticalHeadless(setup: BattleSetup, maxTicks?: number): Battle;
export function applyTacticalResult(battle: Battle, session: BattleSession): BattleSession;
```

`applyTacticalResult` rewrites `session.attackerUnits` / `defenderUnits` from
`Battles.getLosses` + `Battles.getCaptured`, sets the result, and returns the session for
`finalizeBattle`.

---

## 7. Phases

### Phase 0 — Spike (behind a dev flag) — **shipped**

1. Port only `battle.ts`, `battle-balance.ts`, `battle-rules.ts`, `battle-scale.ts`,
   `battlefield.ts`, `movement.ts`, `formations.ts`, `general.ts`, `battalion.ts`,
   `pathfinding.ts`, `sight.ts`, `works.ts`, `weather.ts`, `time.ts`, `cliffs.ts`, `keyframes.ts`.
2. Port `battle-options.ts`, the `MilitaryUnit` traits and the `units.ts` helpers.
3. Add a temporary `Controllers.TacticalBattleSpike` that builds a `BattleSetup` from two selected
   regiments and draws a static field.
4. Acceptance: `tsc` clean; selecting two regiments and running the spike shows a battlefield with
   unit names and counts; no console errors; no change to normal gameplay.

### Phase 1 — Engine port — **shipped**

1. Port the remaining engine tests; adapt fixtures to the new `MilitaryUnit` traits.
2. Exclude `battle-site.ts` and `replay.ts`; add TODO markers for Phase 7.
3. Run `npx vitest run src/model/political/battle`.
4. Acceptance: all ported engine tests pass; `npm run lint`; `npx tsc --noEmit`.

### Phase 2 — Renderer port — **shipped**

1. Port the 10 renderer sources and their tests.
2. Add `getRegimentStep` / `regimentTransform` only if the viewer needs them; otherwise leave
   `draw-military.ts` untouched.
3. Acceptance: a fixed battlefield renders in a jsdom test or a manual dev check; no dependency on
   layers, names or events.

### Phase 3 — Adapter + headless parity — **shipped**

1. Implement `mapping.ts`, `type.ts`, `adapter.ts`.
2. Implement `runTacticalHeadless`: `Battles.create` → `Battles.plan` → loop `Battles.tick` until
   `battle.result` or a tick cap → `Battles.settleLosses`.
3. Extend `finalizeBattle(session, rng, result?)` to accept an explicit winner/round count.
4. Tests:
   - `ArmyUnit[] → BattleRegiment[] → losses → ArmyUnit[]` round-trip preserves total men.
   - Headless is deterministic for a fixed seed.
   - Missing unit type throws the same clear error as the Lanchester engine.
5. Parity harness: same armies, 50 seeds, compare winner and casualty share. Record the baseline in
   the test output; do not fail the build until the tolerances are agreed.
6. Acceptance: a full battle can be resolved headlessly and written back to a `BattleSession`;
   `finalizeBattle` produces `BattleOutcome` with the tactical winner.

### Phase 4 — Watched viewer (core) — **shipped**

1. `TacticalBattle.open(session, { onFinish })`:
   - build the field and `Battles.create`;
   - render with `BattleSceneView`, `BattleOverlayView`, `BattleCamera`;
   - play / pause / step / step-back / speed;
   - show troops, losses, morale, phase, tactic, log;
   - close cleanly and call `onFinish(battle)`.
2. Wire `battle-screen.ts`:
   - add **Watch battle** and **Auto-resolve** actions;
   - Watch builds the tactical setup, opens the viewer, and on finish runs
     `applyTacticalResult` → `finalizeBattle` → existing `applyResults`.
3. Register `TacticalBattle` in `src/controllers/index.ts`.
4. Acceptance: the existing player flow can watch a full battle and the result is applied to both
   regiments and the map; dialog memory is cleared; `tsc`, lint, unit tests green.

### Phase 5 — Orders and generals — **shipped**

1. Pre-battle panel:
   - tactic list from `Generals.getTactics`;
   - wait / advance, fortify, weather, hour;
   - deployment start.
2. In-battle:
   - select a battalion (hit-test via the scene's positions);
   - issue `TaskKind` orders (`move`, `attack`, `hold`, `defend`, `skirmish`, `fortify`,
     `retreat`, `surrender`);
   - side orders from `Generals.getCommands`;
   - morale adjust (upstream's `MORALE_STEP` pattern).
3. Pause on `PAUSE_EVENTS` (`clash`, `rout`, `surrender`, `breach`, `broken`).
4. Acceptance: an order visibly changes the battle; interventions appear in the log; step-back
   replays the intervention script consistently.

### Phase 6 — Magic and matchup — **shipped**

1. Add `magic` to `Battle` / `BattleSetup` and initialize zeros in `Battles.create`.
2. Patch `Battles.fight()` for `ward`, `hex`, `category` matchup; `steady()` for `terror`;
   the round start for `heal` and `arcaneSiege`.
3. Adapter fills magic from `aggregateSideMagic` and category from `UnitType.category`.
4. Tests: each power changes the outcome in the expected direction; `resist` damps; caps hold.
5. Optional: add a distinct `caster` kind to the `KINDS` table in `battalion.ts` instead of mapping to `ranged`.
6. Acceptance: a spellcaster-heavy army shows a measurable tactical advantage, and the report lists
   the magic labels.

### Phase 7 - Replay, report, export (optional) — **TBD**

1. Port `replay.ts` only after deciding how to supply `Dates` / `Events`: either port the v1.159
   Chronicle modules or write small shims against the fork's own history.
2. Port `battle-report.ts`, `battle-animation.ts`, `battle-configure.ts` if watched-battle export
   (GIF / animated SVG / report) is wanted.
3. Add Chronicle rewatch only if the Chronicle itself is adopted.
4. Acceptance: a watched battle can be exported or replayed, or the phase is explicitly deferred.

### Phase 8 - Docs, merge hygiene, rollout — **shipped**

1. Update the docs listed in §5.6.
2. Add the battle section to `MERGING.md`.
3. Feature flag: `options.battle.watched` (default on for player-initiated battles, never for
   seasonal AI) or a hidden dev toggle until the parity report is accepted.
4. Run the full gate: `npm run lint`, `npx tsc --noEmit`, `npx vitest run src/model/battle src/model/political/battle src/data`, `npm run build`.
5. Playwright only on request (repo rule).
6. Acceptance: docs complete, build green, parity report recorded, no regression in the Lanchester
   seasonal path.

---

## 8. UI flow

```
Regiment A selected → "Attack regiment B"
        │
        ▼
Battle dialog (existing)
  odds, modifiers, rosters, history
        │
        ├── Auto-resolve ──► resolveBattle() ──► finalizeBattle ──► applyResults
        │
        └── Watch battle ──► TacticalBattle.open(session)
                                 │ play/pause/step, tactics, orders
                                 ▼
                           onFinish(Battle)
                                 │
                                 ▼
                     applyTacticalResult → finalizeBattle → applyResults
```

The round table stays as the auto-resolve view. The tactical screen is a separate dialog so the two
never share DOM lifetimes.

---

## 9. Testing

| Level | What | Where |
|---|---|---|
| Unit | `UnitType → MilitaryUnit`, kind/category, matchup | `src/model/battle/tactical/mapping.test.ts` |
| Unit | `BattleSession → BattleSetup → losses → BattleSession` | `src/model/battle/tactical/adapter.test.ts` |
| Unit | magic damping and each power's effect | `src/model/battle/tactical/magic.test.ts` |
| Unit | engine behavior (ported) | `src/model/political/battle/*.test.ts` |
| Unit | `finalizeBattle` explicit result | `src/model/battle/battle.test.ts` |
| Scenario | real-map headless battle | `src/model/battle/tactical/*.scenarios.test.ts` |
| Parity | Lanchester vs tactical over seeds | `src/model/battle/tactical/parity.test.ts` |
| Controller | viewer open/close, result callback | `src/controllers/political/battle/tactical-battle.test.ts` |
| E2E | optional, ask first | Playwright |

No test requires rendering the real map for the core path; use a fixed `BattleSetup` fixture.

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| Upstream controller drags in semantic names + Chronicle | Do not port it; build the viewer on the engine |
| `MilitaryUnit` trait change ripples through stock military code | Add fields as required, update the two default factories, keep `power`; run the full suite |
| Watched and auto results diverge | Accept by design; parity harness documents the spread; auto is an estimate |
| `draw-military.ts` signature drift (`drawMilitary(layer)` upstream) | Viewer calls only `moveRegiment`; do not port upstream's draw-military changes |
| Caster behavior | v1 maps spellcasters to `ranged`; magic carries the fantasy; add `caster` kind later |
| Magic patch grows | One module + four small insertion points, all documented; guard on `magic` being present |
| Replay/export needs events | Defer to Phase 7; do not block the watched mode on Chronicle |
| Performance (40 battalions, 600 ticks) | Headless uses no DOM; viewer ticks on `requestAnimationFrame`; measure in Phase 4 |
| Save format | No battle persistence in v1; results already flow through existing save paths |

---

## 11. Open questions

1. Should watched results become canonical for the Living World (e.g., player battles in a war), or
   only for the interactive screen? Default: canonical for the battle that was watched.
2. Do we want the tactical engine for important AI battles, or keep all AI on Lanchester? Default:
   Lanchester.
3. Is the reduced orders UI in Phase 5 enough, or should we port upstream's full drag/draw order
   interactions? Default: reduced list-based orders, expand later.
4. Do we port the v1.159 Chronicle to get replay/export, or write a local replay shim? Default: defer.
5. Should `MATCHUP` scale the tactical engine at all, or is unit stat mapping enough? Default: apply
   it; parity will show whether it over-constrains the tactical model.

---

## 12. Build order

| # | Slice | Size | Acceptance |
|---|---|---|---|
| 0 | Spike: engine + one battlefield, dev flag | M | battle renders from two regiments, `tsc` clean |
| 1 | Engine port + tests | M | ported engine tests green |
| 2 | Renderer port | M | fixed battlefield renders |
| 3 | Adapter + headless parity | L | battle resolves headlessly, losses round-trip |
| 4 | Watched viewer + Watch/Auto buttons | L | full watched battle applies results |
| 5 | Orders and generals | L | orders change the battle, log/step-back work |
| 6 | Magic + matchup | M | powers measurably affect the tactical outcome |
| 7 | Replay/report/export (optional) | L | **TBD** — needs Chronicle events/dates |
| 8 | Docs, merge checklist, rollout | S | **shipped** — build green, docs updated |

Phase 0 and 1 are the go/no-go gate: if the engine port cannot be made to compile against the fork's
`MilitaryUnit` and `units` without wide changes, stop and reassess before writing the viewer.

---

## 13. Phase 0 completion record (shipped)

Ported: the 16 tactical engine files plus `battle-site.ts` under `src/model/political/battle/`, and
`src/data/battle-options.ts`. Added `battle-unit.ts` (`BattleUnit`), and `FOOT_SPEED` / `getUnitPower`
to `src/model/political/military-units.ts`.

Added `src/controllers/political/battle/tactical-spike.ts` and a **Watch (dev)** button in the
existing battle dialog. The button is gated on `import.meta.env.DEV`, so production builds never
show it. The spike builds a `BattleSetup` from the first attacker and defender
regiments, creates a `Battle`, and draws a debug SVG of the field and battalions with a Step button.
It sets `battle.rehearsal = true` so Phase 0 skips the generals' planning.

Deviations from the plan:

- The engine uses `BattleUnit` rather than extending `MilitaryUnit`. This keeps stock military code
  and old saves untouched; the adapter in Phase 3 maps rosters into `BattleUnit`.
- `battle-site.ts` is ported with a shim (`getPlaceName` falls back to the culture name) instead of
  being skipped, because `battlefield.ts` needs `getSpacing` / `getShore` / `nearestOnLine`.
- No renderers yet; the spike draws its own SVG. Phase 2 brings `BattleSceneView` in.

Verification: `npx tsc --noEmit` clean, `npm run lint` clean, `npm run build` green, existing
`src/model/battle` + `src/model/political` suites (235 tests) green, and a new
`tactical-smoke.test.ts` builds battalions and advances a tick.

To try it: generate a map, open a regiment's **Attack foreign regiment**, pick a defender, then
click **👁 Watch battle** in the battle dialog. (The Phase 0 **Watch (dev)** spike was replaced by
this viewer in Phase 4.) Phase 1 is the remaining engine test port.

---

## 14. Phase 1 completion record (shipped)

Ported 12 upstream engine test files under `src/model/political/battle/`: `battle`, `battlefield`,
`battlefield.scenarios`, `cliffs`, `formations`, `keyframes`, `movement`, `pathfinding`, `tactics`,
`time`, `battle-scale` and `battle-site`.

Adaptations:

- Fixtures use `BattleUnit`, not stock `MilitaryUnit`. Added `test-units.ts`, which wraps the fork's
  `getDefaultMilitaryUnits()` with the upstream tactical traits.
- `battle-site.test.ts` runs against the fork's `battle-site.ts` shim (culture-name fallback).
- `replay.test.ts` is not ported; `replay.ts` still waits on the Chronicle events/dates modules
  (Phase 7). A TODO marks it in `battle.ts`.

Verification: `npx vitest run src/model/political/battle` — **12 files, 160 tests passed**;
`vitest --config vitest.scenarios.config.ts battlefield.scenarios` — **2 tests passed**;
`npx tsc --noEmit` and `npm run lint` clean.

---

## 15. Phase 2 completion record (shipped)

Ported the 10 battle renderer sources under `src/renderers/battle/`: `battle-camera`,
`draw-battle-burg`, `draw-battle-cliffs`, `draw-battle-debug`, `draw-battle-ground`,
`draw-battle-light`, `draw-battle-overlay`, `draw-battle-relief`, `draw-battle-scene` and
`draw-battle-weather`, plus their 3 test files.

Supporting stock-file additions:

- `src/data/id-labels.ts` — battle type, weather, period, condition, order, tactic, outcome,
  status and action labels.
- `src/model/units.ts` — `LengthUnit`, `getLengthUnits`, `getLengthUnit`, `formatLength`,
  `getSpeedUnit`.
- `src/utils/path-utils.ts` — `walkLine`.
- `src/utils/logger.ts` + `src/app/chrome/advanced-options.ts` — the `battle` diagnostics mode.

`draw-military.ts` is untouched; the viewer will call only `moveRegiment`.

Verification: `npx vitest run src/model/political/battle src/renderers/battle` — **15 files,
179 tests passed**; `npx tsc --noEmit` and `npm run lint` clean.

---

## 16. Phase 3 completion record (shipped)

Implemented under `src/model/battle/tactical/`:

- `mapping.ts` — roster `UnitType` → `BattleUnit`, category → tactical kind, missile → metres.
- `type.ts` — `defineBattleType` and the empty/map field selection.
- `adapter.ts` — `toTacticalSetup`, `runTacticalHeadless`, `applyTacticalResult`,
  `tacticalResult`.
- `test-fixtures.ts` — synthetic sessions and unit tables for the adapter and parity tests.

`finalizeBattle()` gained an optional `BattleResultOverride` (`winner`, `rounds`, `resolved`).
With `resolved: true` it skips the auto-resolve loser penalty, so tactical losses are not applied
twice.

Parity harness baseline (20 seeds each, no gating yet):

| Scenario | Winner agreement | Lanchester attacker wins | Tactical attacker wins | Avg loss-share gap |
|---|---:|---:|---:|---:|
| Mirror (infantry + archers both sides) | 50% | 20/20 | 10/20 | 0.83 |
| Cavalry counter (attackers have no horse) | 0% | 0/20 | 20/20 | 0.77 |

The split is expected at this stage: `MATCHUP` and magic are not injected into the tactical engine
until Phase 6, and the tactical engine lets routed troops survive while the Lanchester resolver
applies a flat 30% loser penalty. The harness records the baseline rather than failing on it.

Verification: `npx vitest run src/model/battle src/model/political/battle src/renderers/battle` —
**19 files, 191 tests passed**; `npx tsc --noEmit` and `npm run lint` clean.

---

## 17. Phase 4 completion record (shipped)

Added `src/controllers/political/battle/tactical-battle.ts`:

- Opens from the existing battle dialog with **👁 Watch battle**.
- Builds the tactical setup through the Phase 3 adapter and plans the generals.
- Renders with `BattleSceneView`, `BattleOverlayView` and `BattleCamera`.
- Play/pause, step, step-back (replays from the stored setup), speed select, live troops,
  losses, captured, morale, phase, tactic, clock, log and result.
- **Finish battle** calls `onFinish(battle)`; closing calls `onCancel`.
- On finish the battle dialog runs `applyTacticalResult` → `finalizeBattle(..., resolved)` →
  the existing `applyResults` path, so the map and regiments get the tactical outcome.

Sector-scale fix: `options.map.astral` sends the tactical setup to a **space theatre** instead of
the map ground: `Battlefields.createSpace(seed)` gives a seeded starfield at 1 field unit = 100 km,
and the battle dialog picks the **Line of Battle** (`void`) or **Missile Duel** (`missile`)
doctrine. See [space-battles.md](space-battles.md). The sector chart is measured in light-years per
pixel, so `Battlefields.build()` cannot read it at metre scale; its route smoothing tried to
subdivide a segment across trillions of metres and froze the browser. `Battlefields.smooth()` now
also caps subdivision at 2,000 steps for any pathological map scale.

Removed the Phase 0 `tactical-spike.ts` and its `Controllers.TacticalSpike` entry; the real viewer
replaced the debug SVG. `battle-screen.ts` no longer imports the spike.

Verification: `npx vitest run src/model/battle src/model/political/battle src/renderers/battle` —
**19 files, 193 tests passed**; `npx tsc --noEmit`, `npm run lint` and `npm run build` clean.
A temporary Playwright probe opened the viewer in ~200 ms, advanced by Step to tick 2 and by Play
to tick 12, and took a screenshot; it did not freeze. The probe scripts and screenshot were removed
after the check. The permanent Playwright suite was not run.

---

## 18. Phase 5 completion record (shipped)

Extended `src/controllers/political/battle/tactical-battle.ts` with the command layer:

- **Pre-battle**: tactic selector per side (`Generals.getTactics`), Wait / Advance / Fortify orders,
  hour and weather selectors, and morale ±5.
- **In battle**: click a battalion to select it, order Hold / Defend / Skirmish / Fortify / Retreat /
  Surrender, or Move here / Attack here (click the field or an enemy); side order selectors from
  `COMMANDS`; morale ±5.
- **Pause on events**: `clash`, `rout`, `surrender`, `breach`, `broken` stop playback and show
  `paused: <event>`.
- **Step-back replay**: interventions are kept in a script with their tick; step-back recreates the
  battle, applies the pre-battle changes, replays the script, and keeps future interventions pending.
  Hour is re-applied separately; a new intervention drops the abandoned future.
- Added `data-id` to the battle battalion groups in `draw-battle-scene.ts` for hit-testing.

Playwright probe verification: tactic selection persisted, a battalion selected, Hold issued (log
showed `task`), a side order selected, step/step-back moved 1 → 2 → 1, and playback paused on a
`clash` at tick 79 / round 13 after starting at 18:00 in rain. No page errors.

Verification: `npx tsc --noEmit`, `npm run lint`, `npm run build` clean;
`npx vitest run src/model/battle src/model/political/battle src/renderers/battle` — **19 files,
193 tests passed**.

---

## 19. Phase 6 completion record (shipped)

The tactical engine now reads the fork's magic and matchup rules:

- `Battle` / `BattleSetup` carry `magic: Record<Side, SideMagic>`; `Battles.create` defaults it to
  zeros, so all existing battles are unchanged.
- `fight()` applies **ward** (incoming blows), **hex** (outgoing blows), **category `MATCHUP`**, and
  **arcane siege** (less wall cover). **Terror** adds morale loss; **resist** damps hex, terror and
  arcane siege.
- `startRound()` applies **heal** at the start of each round, distributed across the side's wounded.
- `toTacticalSetup()` fills magic with `aggregateSideMagic()` over the session's rosters and the
  ruleset caps; `UnitType.category` was already on `BattleUnit`.
- `getWallCover()` exposes the arcane-siege wall maths for testing.

Tests: `magic.test.ts` covers ward, hex, resist, heal, terror, category matchup, arcane wall cover,
report labels and cap clamping. The Lanchester/tactical parity baseline improved for the
cavalry-counter case (35% agreement, up from 0%) once `MATCHUP` reached the tactical engine; the
remaining gap is the different rout/casualty model, not missing magic.

Verification: `npx vitest run src/model/battle src/model/political/battle src/renderers/battle` —
**20 files, 202 tests passed**; `npx tsc --noEmit`, `npm run lint` and `npm run build` clean.

---

## 20. Phase 7 — TBD

Replay, battle report/GIF export and Chronicle rewatch are **not** in this branch. They need the
v1.159 Chronicle `events`/`dates` modules and `replay.ts`; porting them would drag in the whole
semantic-names/Chronicle subsystem that Phase 0 deliberately avoided. A TODO marks the gap in
`src/model/political/battle/battle.ts`. The watched battle works without them.

---

## 21. Phase 8 completion record (shipped)

- **Docs**: `README.md` gained the watched-battle feature; `docs/wiki/Battle-Engine.md` now covers
  the two resolvers, the adapter, the viewer and tactical magic/matchup; `docs/wiki/Battle-Simulator.md`
  explains Watch vs Auto-resolve and keeps the stock phase tables as legacy reference.
- **Domain**: new `docs/domain/battles.md` documents the tactical modules, loop, army model, magic,
  orders, sector-scale fallback and verification.
- **Data model**: `docs/architecture/data-model.md` records that battles are runtime-only and
  describes `BattleSession`, `Battle`, `BattleUnit`, `BattleMagic`, `BattleOutcome` and
  `Intervention`.
- **Merge hygiene**: `MERGING.md` lists the ported engine, renderers, adapter, viewer, battle-screen
  actions, magic patch and supporting stock-file changes, with the rebase strategy.
- **Rollout**: `WATCHED_BATTLES` in `battle-screen.ts` is the switch; player battles can watch,
  seasonal AI always auto-resolves.

Gate: `npx tsc --noEmit`, `npm run lint`, `npm run build` and
`npx vitest run src/model/battle src/model/political/battle src/renderers/battle` — **20 files,
202 tests passed**. Playwright was not rerun for the docs-only pass; the Phase 5 probe already
covered the interactive path.