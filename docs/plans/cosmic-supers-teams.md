# Plan — P6 & P7: Hero Strike Teams and Tier-Granting Relics

Updated: 2026-12-17. **Status: shipped — P6 (hero strike teams) and P7 (tier-granting relics) complete.** Inputs:
[cosmic-supers-powers.md](cosmic-supers-powers.md) (P5 shipped),
[villain-schemes.md](villain-schemes.md),
[astral-military.md](astral-military.md),
`src/model/battle/battle.ts`, `src/model/physical/living-armies.ts`,
`src/model/political/military-generator.ts`, `src/model/physical/living-schemes.ts`,
`src/model/physical/living-heroes.ts`.

---

## 1. Goal

**P6 — Hero strike teams.** The Guardians as a first-class thing: 3–7 named characters grouped
under a formation, with a leader, that **fights as a battle unit** — alone against a fleet or
alongside one — where each member's power is their tier, and where losing hurts: members take
injuries, get benched, and can fall.

**P7 — Tier-granting relics.** McGuffins that matter: a relic can carry a power tier, its holder
fights at the effective tier, and the existing `seize_relic` villain machinery becomes a
superhuman arms race — seize the Shard, ascend.

P6 is the bigger build; P7 is small and mostly wires into funnels P5 already created.

## 2. What exists today (audit)

| Piece | State |
|---|---|
| Battle engine | `ArmyUnit { type, count, exp }` over `UnitType` (stats, `quantity`); power = stats × exp × fill; losses in **integer men** (`battle.ts applyLosses`). Unit types merge generic branches + roster content in `Military.getUnitTypes()`; **roster content can author `quantity ≥ 1`** (a "1 dragon" unit is legal). |
| Attrition gotcha | The battle screen bridges blocks via **men** (`toBattleUnitsMen`, count = hp × quantity); a `quantity: 1` block takes no gradual losses — immortal until it instantly dies. Living-world battles use the `BATTLE_STRENGTH` (1000 abstract men) bridge instead. So champion blocks need a real `quantity`, not 1. |
| Formation groups | `Military.addFormationGroup/setFormationGroup/removeFormationGroup` — the template: child formation (`echelon: "strikeGroup" \| "combinedArmsGroup"`, `parent`, `regimentIds`) backed by one Regiment with unlimited blocks (`reconcileRegimentBlocks(..., MAX_SAFE_INTEGER)`; `normalizeArmy` skips the slot cap for formation components). |
| Pruning | `refreshAstralFormations` deletes non-fleet/army/garrison formations whose regiments are gone — a wiped team formation disappears unless added to a keep-list. |
| Character battle power | P5: attached figures feed `characterPowerMult` (clamped ×3) through `sideBattleMultiplier` from `regimentCharacterFigures` (formation `characterIds` + regiment `crew`, deduped, living). |
| Injuries | `HeroCondition.injuries` (`wounded`/`shaken`/`lost` + `untilTick`), `downUntilTick`, healed seasonally by `recoverHeroes`. **Battles never touch hero condition** — only delves and IF scripts do. |
| Relics | `Relic { i, name, kind, at, holder?, tags? }` on `pack.history.relics` (free-form `.map`, no schema). Created by the schemes generator; `holder` is **written in exactly one place** — a successful `seize_relic` push hands the relic to the villain (`living-schemes.ts:671`) — and read only by the completion predicate. Villain death/succession rewrites `villainFigure` but leaves `holder` stale. |
| Relic UI | None beyond scheme cards — and seize steps render as "Seize a relic" **without naming the relic**. |

## 3. Proposed decisions (for review)

**P6**

1. **A team is a child formation** (`echelon: "heroTeam"`) of a top-level formation, mirroring the
   strike-group pattern — same parent/child links, same inspector placement, same CSV/overview
   treatment. Membership is 3–7 living figures of the state; the first member is the leader.
2. **The team fights through one backing Regiment of champion blocks** — one block per member,
   typed by the member's *effective* tier (`champion_t1..t6` unit types). Team blocks are
   **dual-domain** (fight in space and ground battles) with `quantity: 100` abstract men per
   member so attrition is gradual, not all-or-nothing.
3. **Champion unit stats are calibrated in engine power units** (P6-C measures typical formation
   engine power and tunes each tier's stats), *not* the P5 tier table — the engine's power scale
   is what the battle actually sums. A tier-3 member should read like a strike group in the
   odds bar.
4. **No double counting**: a team's members are fielded as units, so their regiment's `crew` is
   excluded from `regimentCharacterFigures` (the P5 multiplier). Attached characters *not* in a
   team still add the multiplier.
5. **Casualties hit condition, not obituaries**: a destroyed block benches its member (a
   `wounded`/`shaken` injury + `downUntilTick` two seasons out); a wiped team gives every member
   the `lost` injury (lasts until healed — dramatic, recoverable). **Characters never die
   automatically**; death stays a deliberate act (god tool, editor, scheme finale).
6. Teams are created and edited in the **Formation Inspector** (a Teams section beside Groups)
   and can **Engage alone or with their parent formation**.

**P7**

7. **`Relic.grantsTier?: number`** (1–6, absent = mundane). Generation rolls it only under a
   powers pack; roughly **one relic in four** grants, weighted low (mostly tiers 1–3; a
   cosmic-granting relic is once-a-sector).
8. **Effective tier** = `max(own powerTier, tiers of relics the figure holds)`, resolved at the
   P5 funnel (`battle-power.ts`) so every consumer — manual battle, seasonal auto-resolve, the
   champions line — sees it without new call sites.
9. **Heirs inherit**: when a villain dies and the scheme passes to an heir, held relics
   transfer to the heir (fixes the stale `holder` gap and keeps the arms race alive).
10. **The scheme card names the relic** on seize steps — a fix worth shipping regardless of P7's
    power content — and a successful seizure pushes news that says what changed ("Nerath seizes
    the Crown of Dawn — his power grows").

## 4. P6 design

### 4.1 Data model

- `Formation.echelon: "heroTeam"` (extend the echelon union); membership on
  `formation.characterIds` and the same ids on the backing regiment's `crew`.
- Champion unit types — `CHAMPION_UNIT_TYPES` in `src/data/character-powers.ts`, merged into
  `Military.getUnitTypes()` output (id `champion_t1..t6`, dual domain, `quantity: 100`, stats
  placeholder until P6-C calibration). Shipping them there — not as roster content — keeps them
  global, testable and independent of the active roster pack.
- Regiment shape: one `ArmyBlock { type: champion_tN, hp, exp }` per member, `exp` from the
  member's hero level (`figureLevel`), created through the group-regiment path
  (`a: 0` + `applyFormationComposition`-style block write + `syncRegimentTotals`).

### 4.2 APIs (mirroring the group trio)

`src/model/political/military-generator.ts`:

- `addFormationTeam(stateId, formationId, name, memberIds): number` — validates 3–7 living
  figures, creates the child formation + team regiment with per-member blocks, attaches members
  (`characterIds` + `crew`).
- `setFormationTeam(stateId, formationId, teamId, memberIds, name?)` — membership edits
  re-sync blocks (added members get blocks, removed members lose theirs; tiers re-read).
- `removeFormationTeam(stateId, formationId, teamId)` — disbands unharmed (members detached,
  regiment deleted, formation unlinked).
- `syncHeroTeamBlocks(stateId, teamId)` — re-reads membership and **effective tiers** (P7's
  `effectivePowerTier`) and rewrites blocks; called by the setters **and before a team enters a
  battle**, so a relic picked up mid-season changes the block type at the next engagement.

### 4.3 Battle pipeline

- `formationRegiments` already includes the team regiment (`a > 0` from champion blocks) — a
  team engaging alone or inside its parent's formation battle flows through the existing
  pipeline untouched (dual domain keeps it in both theatres).
- **Exclusion from the multiplier**: `regimentCharacterFigures` skips figures whose only
  attachment is a team regiment's `crew` (detect via the regiment's formation echelon).
- **Wipe pruning**: add `heroTeam` to the `refreshAstralFormations` keep-list only if we want
  wiped teams to persist as broken shells; the proposal is *not* to — a wiped team's formation
  is pruned with its regiment, and the members live on benched.

### 4.4 Casualty write-back

In `applyEntryResults` (battle-screen) and `resolveArmyBattle` (living-generator), for team
regiments only: diff per-tier block counts before/after —

| Outcome | Member effect |
|---|---|
| block survives (hp > 0) | none; `exp` gain via existing block exp |
| block destroyed | `wounded`/`shaken` injury (seeded pick) + `downUntilTick = tick + 2` |
| team regiment wiped | every member gets `lost` injury + down |

Injuries go through `ensureHeroGuildState`/`ensureHeroSheet` (both exist); the living tick comes
from `Living.getState()` where available. A `note` line on the team regiment records the bout
("Lost to the 2nd Fleet at Meridian Reach").

### 4.5 UI

- Formation Inspector: **Hero Teams** section beside Groups — create (name + member picker over
  the state's living figures), edit membership, disband; the member table reuses the Characters
  table with the Tier column.
- Armed Forces overview: teams listed under their parent with a members/tier summary.
- Battle screen: teams already render as units; the champions line still shows non-team attached
  figures. Optional polish (P6-C): a small team glyph on the map token.

### 4.6 Tests

- API trio: creation validation (3–7, living, state membership), block/member sync, disband.
- Champion types present in `getUnitTypes`; dual domain; engine power sanity.
- Battle: a team regiment alone vs a fleet runs end-to-end; member blocks excluded from the
  multiplier; casualties produce injuries/down; wipe produces `lost` injuries and prunes the
  formation.
- Scenario (P6-C): a 4-member tiered team beats/outfights a comparable regiment per the
  calibration; a losing team benches its members.

### 4.7 Phases (each ends with docs, commit, push)

- **P6-A — the team.** ✅ Echelon, champion unit types, API trio, inspector UI, overview row,
  multiplier exclusion. Unit + UI tests. (Champion types ship `champion_t0..t6` — baseline members
  get a t0 block — and merge into `Military.getUnitTypes()` only under a powers pack.)
- **P6-B — the fight.** ✅ `syncHeroTeamBlocks` runs before the first blow (blocks carry per-type
  health/experience forward, so damage sticks between battles and tier changes take effect); the
  casualty helper `hero-team-casualties.ts` maps destroyed blocks to member injuries (wounded or
  shaken, two seasons down) and a wiped team to the lasting `lost` injury for everyone, wired into
  `battle-screen.ts` and all three Living World battle resolvers (`resolveArmyBattle`,
  `resolveStateFactionBattle`, `resolveFactionBattle`). Battle tests incl. a jsdom battle-screen
  run.
- **P6-C — calibration & docs.** ✅ `cosmic-supers-teams.scenarios.test.ts` generates a Cosmic
  Supers sector and pins the engine calibration: champion block engine power ≈ tier power × 0.39
  (the measured engine-per-power ratio: median formation 1,472 engine power over 3,750 raw
  power), giving tiers 0–6 engine powers 5 / 10 / 97 / 585 / 3,510 / 23,400 / 156,000. Against the
  sector's measured formations — armies median 317 (max 4,262), fleets median 32,067 (min 1,574,
  p90 95,542, max 243,415) — tier 3 is about a strike group (~1.85× a median army), tier 5 is on
  the order of a median fleet, tier 6 stands above the p90 fleet, and a tier-3-led strike team of
  four outpowers a median army but not the smallest fleet. Wiki: [Characters.md](../wiki/Characters.md)
  *Hero teams*, [Astral-Cartographer.md](../wiki/Astral-Cartographer.md) inspector bullet. Map-token
  glyph skipped: teams share their parent formation's token and the overview Teams column covers
  them.

## 5. P7 design

### 5.1 Data model & generation

- `Relic.grantsTier?: number` — free-form `.map` pass-through, no migration.
- `createRelic` (schemes-generator) rolls `grantsTier` only when the active pack has powers:
  ~25% of relics grant, tier weighted `[t1: 50, t2: 30, t3: 15, t4: 4, t5: 0.9, t6: 0.1]`
  (tuned in the scenario). Roll keys off the relic's seed (`relic:${i}`).
- Names need no change — "The Sundered Crown" carrying a tier reads fine.

### 5.2 Effective tier

`src/data/character-powers.ts` gains a pure helper and the model funnel uses it:

```ts
/** max of the figure's own tier and any tiers its held relics grant */
export function effectivePowerTier(figure: { i: number; powerTier?: number }, relics: readonly { grantsTier?: number; holder?: { kind: string; id: number } }[]): number
```

`battle-power.ts` maps `regimentCharacterFigures(...)` through `effectivePowerTier(fig, pack.history.relics ?? [])`
before `characterPowerMult`/`characterPowerSummary` — one funnel, every consumer. The champions
line marks granted power (`Nerath (Cosmic, relic)`). `syncHeroTeamBlocks` (P6) uses the same
helper, so teams re-tier when their members seize or lose relics.

### 5.3 Arms race & succession

- Seize push (`living-schemes.ts`): on success, the news line names the relic and its tier when
  it grants ("seizes the Crown of Dawn — his power grows"); the effective tier jumps at the next
  battle automatically through the funnel.
- `ensureVillain` succession: held relics' `holder` transfers to the heir.
- God tools unchanged (`forceSchemeStep` still bypasses the roll — noted as-is).

### 5.4 UI

- Scheme card seize steps render the relic name (and a "grants Galactic" tag when it does).
- Character sheet: a **Wields** line listing granting relics with tier labels; the Tier select
  still edits the innate tier only (the granted part is read-only, shown beside it).

### 5.5 Tests

- `effectivePowerTier` resolution (own max, multiple relics, non-figure holders ignored).
- Generation rarity + powers-pack gating; determinism.
- Battle funnel: a villain holding a tier-4 relic swings the multiplier at tier 4.
- Scenario: on a generated Cosmic Supers sector, some relics grant; a forced seize raises the
  villain's effective tier and the battle multiplier; succession transfers the holder.
- Scheme card shows the relic name (render test).

### 5.6 Phases

- **P7-A — the power.** ✅ `Relic.grantsTier` (1..6, absent = mundane); `createRelic` rolls it
  deterministically from `relic:${id}` under powers packs only (~25% of relics, tier weights
  50/30/15/4/0.9/0.1); `effectivePowerTier(figure, relics)` feeds the `battle-power.ts` funnel
  and `syncHeroTeamBlocks`; `ensureVillain` passes held relics to the heir; a successful seize
  push announces `seizes {relic} — {Tier} power awakens`. Unit, generator, scheme-runtime and
  sector-scenario tests.
- **P7-B — the read.** ✅ Scheme cards name the relic on seize steps (with its granted tier and
  a `— seized` mark when held); the battle champions line tags relic-granted tiers
  (`Nerath (Cosmic, relic)`); the character sheet gains a **Wields** line listing granting relics
  held; wiki: [Characters.md](../wiki/Characters.md) *Tier-granting relics*.

## 6. Out of scope

- Hero-vs-hero duel resolution (teams fight through the formation engine; single combat stays
  narrative).
- Relic crafting/economy, relic map layer (relics stay scheme-anchored).
- Team rosters beyond membership (no roles/positions inside a team in this pass).
