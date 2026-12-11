# Plan — Migrating Living World to Automation Scripts (Strangler-Fig)

**Created:** 2026-12-11  
**Status:** Phase 5 implemented — the seasonal tick runs as a named, toggleable phase preset; per-subsystem file extraction remains an optional cleanup follow-up  
**Parent Plan:** [automation-scripts.md](automation-scripts.md)  
**Companion Specs:** [automation-scripts-dsl.md](automation-scripts-dsl.md), [automation-scripts-schema.md](automation-scripts-schema.md), [living-action-plan.md](living-action-plan.md)

---

## 1. Goal & Strategy

Decompose the ~15,800-line Living World codebase (`src/model/physical/living-generator.ts` at 10,592 lines + 9 helper modules `living-*.ts` + `src/types/living.ts`) into:
1. **Tier 1 TypeScript Domain Primitives (`src/model/physical/living-primitives/` + `src/bridge/scripting/living-capabilities.ts`)**: fast, deterministic, pure/validated math & graph algorithms.
2. **Tier 2 Built-in Policy Scripts (`src/data/scripts/living/`)**: readable, customizable declarative scripts wired together into the built-in **`living/classic`** phased Simulation Preset.

### Hard Invariants During Migration
- **Zero big-bang rewrite:** `Living.tick()` stays functional at every single commit, delegating migrated phases to the `ScriptRunner` while unmigrated phases still run existing TS methods until their slice lands.
- **Characterization Gate:** All 171+ tests in `src/model/physical/living-generator.test.ts`, 24 tests in `living-plan.test.ts`, plus `living-threats.test.ts`, `living-schemes*.test.ts`, `living-armies.test.ts`, `living-fiscal.test.ts`, `living-rulers.test.ts`, `living-stash.test.ts`, `living-faction-economy.test.ts`, and `living-plan-editor.test.ts` must pass at every slice.
- **Save Backwards Compatibility:** Existing `.map` files carrying `pack.history.living` (`LivingWorldState`) load seamlessly via a bidirectional **Living State Store Adapter** (reading/writing `pack.history.living` directly for `living/classic` so zero `.map` format migration is required).
- **Performance Budget:** 40-season headless simulation benchmark must stay within ~1.2× of the current TS runtime (achieved by keeping per-cell loops in Tier 1 primitives).

---

## 2. Boundary Split: Math-in-Primitives vs. Policy-in-Scripts

| Subsystem | Tier 1 TS Primitives (Math / Heavy State Ops) | Tier 2 Built-in Script (Policy / Scoring / Rules / Proposals) |
|---|---|---|
| **Calendar & Eras** | `world.calendar.advanceSeason()`, `living.era.syncEndYear()` | `living/calendar-tick` — advances season/year, emits `tick:season` / `tick:spring` / `tick:year`. |
| **Snapshots** | `living.legends.captureSnapshot()` | `living/snapshots` — decides cadence (`year % snapshotIntervalYears == 0`), triggers snapshot. |
| **Eschaton Clock** | `living.eschaton.applyThreshold(level)` | `living/eschaton-clock` — tracks doom pressure as a standard Progress Clock (`clock.eschaton`), triggers threshold events & headlines. |
| **Mobile Burgs & Passive Timers** | `world.burg.advanceMobile(burg)`, `living.timers.stepDisruptionAndBuilds()` | `living/mobile-burgs-and-timers` — selects active mobile burgs & ticks passive timers. |
| **Development Diffusion** | `living.cells.diffuseDevelopment(decaySlack)` (Voronoi cell pass) | `living/development-diffusion` — sets `decaySlack`, marks `economyDirty`, emits `development:diffused`. |
| **Economy & Stash** | `living.economy.recalcUpstream()`, `living.faction.computeIncome(f)`, `living.stash.advance(owner)` | `living/economy-sync` — triggers upstream regen on spring or when `economyDirty`, iterates states/factions to advance stashes, posts splendor tier headlines. |
| **Rulers & Fiscal Policy** | `living.rulers.ensure(state)`, `living.fiscal.computeTarget(state)`, `living.fiscal.driftLines(state, stride)` | `living/rulers-and-fiscal` — stride rules by government form, grudge decay, war/rebellion/austerity adjustments, proposes fiscal dispatch rows when drift crosses threshold. |
| **Provinces & Troubles** | `living.troubles.syncLines(prov)`, `living.factions.syncSubversionLines()` | `living/provinces-and-troubles` — stability thresholds (`< 55` flavor, `< 40` for 2+ seasons → drain), cause selection, trouble escalation rules. |
| **Succession** | `living.rulers.succeed(state)` (heir/regent generation, figure chronicle) | `living/succession` — spring mortality/aging check per ruler, scores `92`, proposes succession row + headline. |
| **Religion Drift** | `living.religion.computePressure(prov)`, `living.religion.convertCells(prov, share)` | `living/religion-drift` — spring check on minority-faith provinces, pressure vs. resistance roll, scores `48`, proposes conversion row + majority-flip chronicle. |
| **Border Drift** | `living.cells.findBorderDrift(prov)` (Voronoi frontier geometry), `living.cells.transfer(cells, toState)` | `living/border-drift` — policy gates (`corruption > 35 & stability < 35` toward neighbor `stability > 70`), scores `80`, proposes border drift row. |
| **Diplomacy** | `living.diplomacy.signPeace(a, b)`, `living.diplomacy.offerTreaty(a, b, kind)`, `living.diplomacy.confederate(a, b)` | `living/diplomacy` — minimum 10-season war/truce rules, exhaustion thresholds, kin confederation checks, scores `45–72`, proposes peace/treaty rows. |
| **Rebellions** | `living.rebellion.ignite(prov)`, `spread(prov, to)`, `crush(prov)`, `defect(prov, to)`, `secede(prov)`, `collapse(prov)` | `living/rebellions` — stability `< 30` ungarrisoned ignite check, spread/crush/defect/secede (`2+` seasons `< 25%`) / collapse policy, emits per-province `PlannedAction` rows (Phase `always_run`). |
| **Villain Schemes** | `living.scheme.forecast(scheme)`, `advance(scheme)`, `force(scheme)`, `expose(scheme)`, `abort(scheme)` (reuses `living-schemes.ts`) | `living/villain-schemes` — emits one `PlannedAction` per active scheme (Phase `always_run`), handles pause-lifts-expense rule and exposes god-mode actions. |
| **State Agendas & Public Works** | `living.state.pickTargets(state, kind)`, `living.project.start/complete(state, def)`, `living.army.muster(state, unit)` | `living/state-agendas` — ruler-weighted agenda selection (`conquer`, `pacify`, `build_work`, `muster`, `suppress_faction`), urgency scoring (`60–84 + rotation`), editable Action Plan rows. |
| **Faction Agendas** | `living.faction.pickTargets(f, kind)`, `expandNetwork`, `buildAsset`, `subvert`, `launchRaid`, `ascend` | `living/faction-agendas` — archetype/agenda policy, patron severance, turf clashes, ascension gate (`dev >= 18`), urgency scoring (`62–88 + rotation`), editable Action Plan rows. |
| **Armies & Tactical Battles** | `living.army.forecastOrder(reg)`, `living.army.stepOrder(reg, target)`, `living.battle.resolve(a, b)` (reuses `living-armies.ts` & `src/model/battle/battle.ts`) | `living/armies-tactical` — emits one `PlannedAction` per combat regiment (Phase `always_run`), respects paused state/army holds, emits `battle:resolved` & `burg:captured` events. |
| **Director & News Capping** | `living.news.clampAndRecord(tick, cap)` | `living/director-budget` (phased pipeline budget rule) + `living/chronicle-and-news` — sorts candidate notable proposals by `score + rotation`, promotes top `beatBudget` + `STANDBY_ROWS`, caps headlines. |

---

## 3. Target Built-In Simulation Preset: `living/classic`

```jsonc
{
  "schemaVersion": 1,
  "meta": {
    "id": "living/classic",
    "title": "Living World (Classic)",
    "version": "1.0.0",
    "kind": "pipeline",
    "scopes": ["world2d", "globe3d"],
    "portable": true,
    "builtin": true,
    "tags": ["living-world", "simulation"]
  },
  "clock": {
    "unitSingular": "season",
    "unitPlural": "seasons",
    "startTick": 0,
    "ticksPerCycle": 4,
    "phases": ["Spring", "Summer", "Autumn", "Winter"],
    "displayTemplate": "Year {cycle} · {phase}"
  },
  "pipeline": {
    "mode": "phased",
    "defaults": { "beatBudget": 2, "snapshotIntervalYears": 10 },
    "phases": [
      { "id": "calendar", "label": "Calendar", "mode": "direct", "steps": [
        { "id": "cal", "scriptId": "living/calendar-tick", "enabled": true }
      ]},
      { "id": "background", "label": "Background Sync", "mode": "direct", "steps": [
        { "id": "rulers", "scriptId": "living/rulers-and-fiscal", "enabled": true },
        { "id": "snaps", "scriptId": "living/snapshots", "enabled": true },
        { "id": "dev", "scriptId": "living/development-diffusion", "enabled": true },
        { "id": "provs", "scriptId": "living/provinces-and-troubles", "enabled": true },
        { "id": "econ", "scriptId": "living/economy-sync", "enabled": true },
        { "id": "mobile", "scriptId": "living/mobile-burgs-and-timers", "enabled": true }
      ]},
      { "id": "always_run", "label": "Active Operations", "mode": "plan", "steps": [
        { "id": "armies", "scriptId": "living/armies-tactical", "enabled": true },
        { "id": "rebels", "scriptId": "living/rebellions", "enabled": true },
        { "id": "schemes", "scriptId": "living/villain-schemes", "enabled": true }
      ]},
      { "id": "director", "label": "Notable Beats", "mode": "plan", "budgetVar": "beatBudget", "standbyLimit": 6, "steps": [
        { "id": "succ", "scriptId": "living/succession", "enabled": true },
        { "id": "drift", "scriptId": "living/border-drift", "enabled": true },
        { "id": "diplo", "scriptId": "living/diplomacy", "enabled": true },
        { "id": "factions", "scriptId": "living/faction-agendas", "enabled": true },
        { "id": "states", "scriptId": "living/state-agendas", "enabled": true },
        { "id": "relig", "scriptId": "living/religion-drift", "enabled": true }
      ]},
      { "id": "post_tick", "label": "Post-Tick", "mode": "direct", "steps": [
        { "id": "eschaton", "scriptId": "living/eschaton-clock", "enabled": true },
        { "id": "news", "scriptId": "living/chronicle-and-news", "enabled": true }
      ]}
    ]
  }
}
```

---

## 4. Incremental 14-Slice Migration Schedule

Ordered from cleanest/smallest subsystems to most coupled, so every slice de-risks the next while keeping all characterization tests green:

| Slice | Subsystem Migrated | Why Here | Verification |
|---|---|---|---|
| **1** | **Living State Adapter + `living/calendar-tick`** | Establishes the `pack.history.living` ↔ `ScriptStore` bridge & `ScriptRunner` invocation inside `Living.tick()`. | All existing `living-*.test.ts` green. |
| **2** | **`living/snapshots`** | Tiny, self-contained spring cadence check. | Legends snapshot tests green. |
| **3** | **`living/eschaton-clock`** | Maps directly onto standard Progress Clocks (`clock.eschaton`). | Eschaton tests green. |
| **4** | **`living/mobile-burgs-and-timers`** | Clean background pass with zero plan rows. | Mobile burg & disruption recovery tests green. |
| **5** | **`living/development-diffusion`** | First Voronoi primitive extraction (`living.cells.diffuseDevelopment`). | Development diffusion & `economyDirty` tests green. |
| **6** | **`living/economy-sync`** | Wraps upstream `Production.produce()`, faction income (`living-faction-economy.ts`), and `living-stash.ts`. | Economy alignment & stash tests green. |
| **7** | **`living/provinces-and-troubles`** | Migrates stability/corruption thresholds & silent drain sync. | Trouble escalation tests green. |
| **8** | **`living/rulers-and-fiscal`** | Reuses `living-rulers.ts` & `living-fiscal.ts`; first script emitting optional forecast rows. | Fiscal drift, pin & dispatch tests green. |
| **9** | **`living/succession` & `living/religion-drift`** | First budgeted Director proposals (`phase: director`) proving `score + rotation` & `beatBudget` selection. | Succession & conversion forecast tests green. |
| **10** | **`living/border-drift` & `living/diplomacy`** | Completes emergent world/province Director proposals; proves pause-suppresses-event parity. | Border drift, peace & treaty tests green. |
| **11** | **`living/villain-schemes`** | Reuses `living-schemes.ts` (1,021 lines) cleanly; proves `always_run` plan rows + god-mode hook buttons. | `living-schemes*.test.ts` green. |
| **12** | **`living/rebellions`** | Extracts `applyRebellionEvents` into primitives; moves stability/spread/secede policy to script. | Rebellion forecast & pause tests green. |
| **13** | **`living/state-agendas` & `living/faction-agendas`** | Largest policy scripts; proves inline editable Action Plan dropdowns (`optionsQueryId`) & user overrides. | `living-plan.test.ts` edits/promote/revert green. |
| **14** | **`living/armies-tactical` & Retirement** | Migrates army rows + pause cascade; switches `Living.tick()` to pure preset execution; connects `LivingPlanEditor` to the generic Simulation Runner; deletes obsolete monolith orchestration from `living-generator.ts` (leaving `window.FMG.Living` as a thin compatibility facade). | Full Vitest suite + 40-season determinism & speed benchmark green. |

---

## 5. Unlocking Cross-Scale Living Simulations (Phase 6)

Because the runner, Action Plan, and Capability Registry are cross-scale from Phase 1, extending Living World beyond 2D planets becomes authoring new built-in script packs rather than building new engines:

- **`living/sector-classic` (`scopes: ["sector"]`):**
  - `sector/empire-diplomacy` — galactic empire rivalries, alliances, and border skirmishes.
  - `sector/vessel-operations` — advances docked/in-transit `SectorVessel` megaships along plotted courses (`src/model/astral/sector-vessels.ts`), trade runs, and fleet patrols.
  - `sector/hyperlane-hazards` — spawns/clears pirate raids and anomalies along busy FTL networks (`src/model/astral/networks.ts`).
  - `sector/system-prosperity` — rolls up system trade volume and megastructure output across the sector chart.
- **`living/system-classic` (`scopes: ["system"]`):**
  - `system/colony-growth` — grows population & shifts planetary polity claims across planets, moons, and belts (`src/model/system/system-population.ts`, `planetary-polity.ts`).
  - `system/megastructure-works` — advances `SystemStructure` construction statuses (`src/model/system/system-structures.ts`).
  - `system/trade-routes` — updates interplanetary route flow and wildland resource booms (`src/model/system/system-economy.ts`, `system-routes.ts`).
