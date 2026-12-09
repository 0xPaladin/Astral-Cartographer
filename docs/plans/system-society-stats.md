# Plan — System society stats: top-down and bottom-up

Updated: 2026-12-09. **Status: Phases 1–5 shipped; phase 6 planned.** Phase 1 adds
`src/model/system/system-stats.ts` — the `StatProfile`/`PolityPolicy` contract, state/world
snapshots, population-weighted aggregation and the regime ownership matrix — with unit tests in
`src/model/system/__tests__/system-stats.test.ts`. Phase 2 snapshots the sector state into
`SystemOriginContext`, carries profile/policy through `SystemModel` and `SystemSociety`, and
persists them as optional fields. Phase 3 seeds top-down regimes from that policy in the world
pipeline and writes the visible `Sector policy` stability line. Phase 4 measures the world after
the economy run, stores body/polity profiles and aggregates bottom-up systems. Phase 5 exposes the
effective profile in the Systems/States editors, Economy Overview and Stability Overview with
source labels and target/local/deviation values.
Inputs: [system-society-population.md](system-society-population.md),
[system-region-generation.md](system-region-generation.md),
`src/model/system/system-society.ts`, `src/model/system/system-society-readout.ts`,
`src/model/political/stability.ts`, `src/model/economy/prosperity.ts`,
`src/model/economy/accounts.ts`, `src/model/society/development-generator.ts`,
`src/model/political/states-generator.ts`, `src/controllers/astral-systems.ts`,
`src/controllers/political/states-editor.ts`, `src/controllers/economy/entities/*`,
`docs/domain/economy.md`.

## 1. The problem

Population is now a first-class system-society value, but the other stats are still read from
whichever `pack` is active:

- A sector burg is a star system. Its **product**, **prosperity**, **development**, **wealth**,
  **treasury** and state **stability** come from the sector map's own economy run
  (`astral-systems.ts` columns, `States` editor).
- A planet burg is a city. Its product, prosperity, development, treasury and its state's stability
  come from that planet's economy run.
- The two runs have no shared stat contract. A system can read rich and stable on the sector chart
  while every world inside it reads poor and unstable, or the reverse.

This is the same split population had. The fix is not another derived readout: **stability and
prosperity are outputs of the economy**, not independent numbers. Overriding them at the display
would make the Economy editor lie about its own ledger. The right boundary is:

- **Inputs flow down.**
- **Outputs flow up.**
- The **regime decides which layer owns the inputs and which owns the outputs**.

## 2. What each stat is

| Stat | Computed by | Nature | Aggregatable | Top-down lever |
| :--- | :--- | :--- | :--- | :--- |
| Population | world capacity / burg points | stock | yes (sum) | system budget |
| Development | `Development` from culture and land | stock, 0–100 | people-weighted average | culture development, cell development |
| Prosperity | `Prosperity` from demand/kept deals | output, 0–1 | people-weighted average | development, goods supply, infrastructure, trade |
| Stability | `Stability` from prosperity, court, army, remoteness, diversity, corruption, burden, adjustments | output, 0–1 | people/province-weighted average | court and army budget, taxes, corruption, stability adjustments |
| Product | `Accounts` rural + manufacturing + trade | flow | sum | development, deposits, industry, trade |
| Wealth | product / people | ratio | product ÷ people | development and industry |
| Tax burden | taxes / product | ratio | taxes ÷ product | tax rates |
| Corruption | `state.economy.budget.corruption`, `pocketed` | policy + run | people-weighted | copy sector budget |
| Treasury | economy run | stock | sum | starting treasury and adjustments |
| Living (needs, comfort, variety, infrastructure) | `Prosperity.measure` | output parts | people-weighted | same as prosperity |

Two consequences follow:

1. **Stability and prosperity cannot be set directly without faking the economy.** They can be
   *targeted* through the levers above, then measured from the run.
2. **The economy editor should keep showing the run.** Top-down policy belongs in an attributed
   profile, not in a rewritten `Prosperity.getBurg`.

## 3. The stat contract

One profile type is shared by the sector, the system, each world and each polity:

```ts
export type StatAuthority = "sector" | "system" | "world" | "estimate";

export interface StatProfile {
  people: number;
  development: number; // 0–100, people-weighted
  stability: number | null; // 0–1
  prosperity: number | null; // 0–1
  product: number;
  productPerPerson: number;
  taxBurden: number;
  corruption: number;
  /** the parts the economy editor already shows, when the profile came from a run */
  stabilityParts?: Record<StabilityPart, number>;
  living?: { urban: Living | null; rural: Living | null };
  authority: StatAuthority;
  /** true when read from an economy run, false when estimated */
  measured: boolean;
}
```

A top-down system also needs its policy inputs:

```ts
export interface PolityPolicy {
  form?: string;
  salesTax: number;
  pollTax: number;
  budget: StateBudget;
  corruption: number;
  stabilityAdjustments?: { name: string; value: number }[];
  treasuryPerPerson?: number;
}
```

Store the profile where the value is needed:

- `SystemOriginContext.profile?: StatProfile` — the parent sector polity's snapshot when the system
  is adopted.
- `SystemSociety.profile?: StatProfile` — the system's effective profile.
- `BodySociety.profile?: StatProfile` — the world's.
- `SystemPolityRecord.profile?: StatProfile` — the holding's.
- `BeltSociety.profile?`, `StructureSociety.profile?`.
- `SystemSociety.policy?: PolityPolicy` — top-down policy inherited from the sector state.

All new fields are optional in persistence; old saves load and estimate.

## 4. Ownership by regime

| Regime | Inputs | Outputs | Meaning |
| :--- | :--- | :--- | :--- |
| `nearFuture` | world | world | Bottom-up: the world economy is the truth; system and sector aggregate it |
| `swordAndPlanet` | world | world | Same; local dynasties are the source of their own stats |
| `sectorColony` | sector | world | Top-down: the sector policy seeds the world economy; the world realizes it |
| `shattered` | sector | world | Same, with lower targets and larger local deviation |
| `auto` | resolved | resolved | Follows the resolved regime |

Population stays as shipped: the sector system's people are the budget and procedural worlds split
it. It is a stock, not an economic output, so it does not need the input/output rule.

### 4.1 What "top-down" means concretely

At adoption, snapshot the sector state into a `StatProfile` + `PolityPolicy`:

- `Stability.get(stateId)` and its parts
- `Accounts.ofState(stateId)` (prosperity, wealth, product, living)
- `Development.getAverages(cells.state)[stateId]`
- `state.economy` (taxes, budget, corruption, treasury)
- `state.form`, stability adjustments and tariff rules

The system profile is the sector profile adjusted by role and distance. Each body profile is the
system profile adjusted by HI, archetype, development, role and a seeded deviation. Those profiles
then **seed the world generation**, before the economy runs:

- copy the form, sales/poll tax, budget, corruption and tariff rules into the generated state;
- seed culture development (already done through the Culture Set and setting band);
- seed `state.economy.treasury` and `burg.treasury` from the profile;
- write a named `Sector policy` stability line for the part the local run cannot produce from its
  own budget and geography (garrison, subsidy, imperial court). This is a visible, editable part,
  not a hidden override;
- use infrastructure and court provision to push prosperity and stability toward the profile.

What the run computes is the realization. It may differ; the difference is the *local deviation*.

### 4.2 What "bottom-up" means concretely

After the world economy run, measure the world:

- state-level `Stability.get(stateId)`, `Accounts.ofState(stateId)`, `Development.getAverages`;
- burg-level `Prosperity.getBurg`, `burg.product`, `burg.treasury`, cells' prosperity;
- write them into `BodySociety.profile` and each `SystemPolityRecord.profile`, weighted by the
  population share of the polity.

Aggregate on demand:

```
system.prosperity = Σ body.people × body.prosperity / Σ body.people
system.product = Σ body.product
system.wealth = system.product / system.people
system.stability = Σ body.people × body.stability / Σ body.people
system.development = Σ body.people × body.development / Σ body.people
```

A world that has never been materialized contributes an **estimate** from capacity and the system
baseline, marked `authority: "estimate"`. The moment it is opened, its measured profile replaces the
estimate. With [system-region-generation.md](system-region-generation.md), that estimate can come
from the world's RegionMap; a full surface remains the measured superset.

Sector states aggregate their systems the same way. The sector map's own run stays the detailed
ledger (trade, taxes, budgets), but the **Astral headline** for an interstellar state is the
aggregate of its systems.

## 5. Lower-level edits

- **Bottom-up:** editing a world's population, development, taxes or burg economy changes its
  measured profile; the system and sector aggregates change on return. Nothing else to store.
- **Top-down:** editing a world creates a deviation from the sector profile. Store it on the body
  profile with `authority: "world"` and keep the sector target in `SystemSociety.profile`. The
  editors show **Sector target**, **Local run** and **Deviation**. A `Promote` action makes the
  local profile the system target; `Reset` drops the deviation.

This gives the requested behaviour: top-down regimes stay top-down unless the user deliberately
changes the lower level, and the change is visible as a deviation rather than silently rewriting the
sector.

## 6. Where it lives

New module `src/model/system/system-stats.ts`:

- `profileFromState(stateId)` — snapshot the active pack's state: stability, accounts, development,
  policy.
- `profileFromWorld(pack, stateIds)` / `measureBodyProfile(bodySociety, pack)` — the same for a
  generated world, keeping the per-state parts.
- `estimateProfile(body, systemProfile, regime)` — an unmaterialized world.
- `aggregateProfiles(profiles, weightByPeople)` — system and sector totals.
- `policyFromState(stateId)` / `seedPolicy(pack, policy)` — top-down inputs.
- `statOwnership(regime)` — `top` or `bottom` for each stat.

Integration points:

- `SystemOriginContext` (`planetary-polity.ts` `extractSystemOriginContext`) adds the snapshot.
- `SystemModel` carries `sectorProfile` and `sectorPolicy`; `rebuildModelSociety` passes them into
  `generateSystemSociety`.
- `generateSystemSociety` fills the initial profiles: top-down from the sector snapshot, bottom-up
  from capacity estimates.
- `orogen-pipeline.ts` adds two steps:
  - `seedSocietyStats` before `production`, applying the top-down policy;
  - `measureSocietyStats` after `taxes`/`stateStatistics`, writing the measured profile.
- `shell-state.ts` syncs the body profile when parking a world and aggregates on return, beside the
  population sync.
- `world-persistence.ts` / `sector-file.ts` add optional profile fields.

Readout layer:

- `system-stats.ts` exposes `forSystemBurg(burgId)` and `forState(stateId)`:
  - bottom-up: aggregate the parked/active systems, estimates for the rest;
  - top-down: return the sector snapshot, with per-system estimates.
- `astral-systems.ts` reads that profile instead of `pack.burgs[system.id].product` /
  `Prosperity.getBurg` when an Astral profile exists. Columns gain a source badge.
- `states-editor.ts`, the Economy Overview and the Stability Overview read the same facade for
  their headline values. The detailed ledger keeps reading the run and says so.
- The system Polities & Claims and Cultures editors gain Development, Stability, Prosperity and
  Wealth columns, with a source badge (`Sector`, `System`, `World`, `Estimate`).

## 7. Phases

The combined order with the RegionMap plan is in
[system-society-roadmap.md](system-society-roadmap.md). Stats Phase 2 is next, then Region Phases
1–4, then Stats Phases 3–5, then the surface bridge and authoring.

1. **Profiles and tests — shipped.** `system-stats.ts` defines the contract, snapshots a state's
   stability, accounts, development and policy, snapshots a whole world, aggregates profiles by
   people/product, and maps each regime to its owning layer. Tests cover measures, missing runs,
   policy copying, weighted aggregation and ownership.
2. **Context and persistence — shipped.** `extractSystemOriginContext` snapshots the active sector
   state's `profile` and `policy`; `SystemModel`, `SystemSociety`, bodies, polities, belts, structures
   and the society override carry optional profile/policy fields; `.map`/`.sector.gz` schemas accept
   them and old records load without them. `SystemModel.sectorProfile`/`sectorPolicy` flow into
   `generateSystemSociety`, and the system profile starts from the sector snapshot.
3. **Top-down seeding — shipped.** Top-down bodies inherit the sector profile and policy.
   `seedCultureDevelopment` sets generated culture development; `applySectorPolicy` copies form,
   taxes, budget, corruption, tariffs and a population-proportional treasury into generated states
   and burgs. A named `Sector policy` stability line carries the target's gap from the local base,
   so the Stability overview shows it as a real part. Bottom-up regimes skip all of it.
4. **Bottom-up measurement — shipped.** After the world economy and taxes, `measureBodyProfile`
   stores the measured world profile on the body and each polity's state profile on the polity.
   `aggregateSocietyProfile` keeps measured worlds, estimates unmaterialized ones from people,
   culture development and the current baseline, and is applied when a bottom-up system is parked.
   Top-down systems keep the sector target while the body keeps its local measured realization.
5. **Readouts — shipped.** `forSystemBurg` and `forState` resolve the effective profile from the
   shell. The Systems Editor reads product, prosperity, development and wealth from it (with a
   source note); the States editor reads prosperity, stability, product, wealth and development
   from it; the Economy Overview shows the effective cards plus a target/local/deviation banner;
   the Stability Overview shows the source or the sector target → local realization and deviation.
   Bottom-up views read the measured aggregate; top-down views read the sector target.
6. **Authoring.** Promote/reset a deviation; optionally edit the top-down policy in the system
   editor.

## 8. Decisions and risks

- **Do not override derived prosperity or stability at read time.** It would break the Economy
  editor's own arithmetic and the Stability parts dialog. Target inputs, measure outputs.
- **Prosperity is consumption-based.** A top-down profile can set development, infrastructure,
  court, taxes, corruption and treasury, but a poor or isolated market may still live below the
  target. That is a feature; it shows as deviation.
- **The sector run remains a ledger.** Its trade, taxes and budget stay the sector map's own
  economy. The Astral profile is the headline for the interstellar polity, clearly attributed.
- **Unmaterialized systems need estimates.** Use capacity and the parent profile, not zero; mark
  them `estimate` and replace them on first materialization.
- **Global economy caches.** `Accounts`, `Stability` and `Prosperity` cache against the active
  `pack`. Snapshot while the correct pack is active (sector view, or inside the pipeline after the
  run), never from a parked world with globals swapped.
- **Tests.** Unit tests for aggregation, ownership, policy seeding and deviation; scenario tests for
  a near-future bottom-up system and a sector-colony top-down system.