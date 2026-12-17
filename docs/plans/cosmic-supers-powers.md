# Plan — P5: Power Tiers, or The Being Who Outweighs a Fleet

Updated: 2026-12-17. **Status: shipped — P5-A, P5-B and P5-C complete.** Inputs:
[cosmic-supers.md](cosmic-supers.md) (P1–P4 shipped),
[villain-schemes.md](villain-schemes.md),
[astral-military.md](astral-military.md),
[characters.md](characters.md),
`src/types/character.ts`, `src/types/history.ts`,
`src/controllers/political/military/battle-screen.ts`,
`src/model/physical/living-generator.ts`, `src/model/physical/living-heroes.ts`.

---

## 1. Goal

Give exceptional individuals a **power tier** — a street-to-abstract axis on characters — and make
it **matter in battle**: a formation with a cosmic-tier commander fights measurably above its
weight, and at the top of the ladder one being outweighs a fleet. This is the foundation the
later hero-team phase (P6) builds on: a team's combat value will be the sum of its members' tiers.

Everything else in the Cosmic Supers vertical so far has been content. P5 is the first mechanic.

## 2. What exists today (audit)

| Piece | State |
|---|---|
| Figures | `pack.history.figures: HistoricalFigure[]` — roles, alignment, virtues/vices, `seedKey` determinism, `manual`/`lock` protection; `hero?: HeroSheet` for the adventuring layer (attributes, action dice, xp/level, condition, doctrine). |
| Battle power | **Characters contribute nothing.** `battle-screen.ts` `sidePowerMultiplier` (≈L242) averages `Military.getBattleMultiplier(regiment)` weighted by troops; the engine sees only `modifiers.attacker/defenderPowerMult` (`src/model/battle/battle.ts` ≈L44, 381). The seasonal auto-resolve `living-generator.ts resolveArmyBattle` (≈L4928, modifiers ≈L4972) is the same, regiments only. |
| Attachment points | `Formation.characterIds` (formation-characters, editor-only today) and `Regiment.crew` (specialist commanders, trouble-resolution only). Neither feeds power math. |
| Hero stats | Attributes, action dice, vitals, levels — consumed by delves and IF runtime only; no battle surface reads them. |
| Villains & relics | Delivered by [villain-schemes.md](villain-schemes.md): mastermind villains as figures, schemes, and `pack.history.relics` (`Relic { i, name, kind, at, holder, tags }`) with `seize_relic` steps. No power axis on villains. |
| Save format | `.map` history record is free-form JSON — new figure fields pass through. The Astral bridge's zod `SystemCharacterRecordSchema` (`src/bridge/world-persistence.ts` ≈L810) **strips unknown keys** — new character fields must be added there. |

## 3. Proposed decisions (for review)

1. **Tier lives on `Character`, not `HeroSheet`** — `powerTier?: number`. Exceptional beings aren't
   only adventuring heroes: a doom-cult mastermind, a world-devourer's herald or an attached
   Warlord general may have no hero sheet but still outweighs a division. Absent = tier 0
   (baseline person); heroes, villains and attaches all share the axis.
2. **Seven tiers, 0–6, in shared battle-power units** (the same units regiments' `a` uses), so a
   tier converts directly into side-power math.
3. **Pack-scoped opt-in** — a new optional `SettingPack.powers` config carries tier labels,
   rarity weights and an optional power-table override. Cosmic Supers ships the full ladder;
   every other pack (fantasy included) defaults to *no powers* and is byte-for-byte unchanged.
4. **Generation is rolled, deterministic and rare** — tiers roll from `seedKey`-seeded weights at
   hero/villain creation; background figures stay tier 0. Rarity curve means most supers are
   street/city level; a galactic tier appears a handful of times per sector; abstract once in a
   blue moon.
5. **Battle expression is a side multiplier, clamped at ×3** — tier power converts to
   `(sidePower + tierPower) / sidePower`. One being swings a battle, never makes an undefended
   stack invincible.
6. **Both attachment points count**: `Formation.characterIds` (the formation's whole side) and
   `Regiment.crew` (the regiments actually fielded). Manual battle and seasonal auto-resolve get
   the same math from one shared helper.
7. **Villains get a bias, not a guarantee** — the mastermind election's instantiated villain
   figures roll one tier-band higher than civilians of the same seed; a tier-5 villain with a
   Divine Ascension scheme is the sector's Infinity War.

## 4. Data model

### 4.1 The tier axis

`src/data/character-powers.ts` — the ladder and the math (the fleet-support/fleet-power idiom):

```ts
export interface PowerTier {
  level: number;        // 0..6
  label: string;        // pack may relabel; these are the defaults
  power: number;        // battle-power units; 0 for tier 0
}

export const POWER_TIERS: readonly PowerTier[] = [
  { level: 0, label: "Baseline",      power: 0 },
  { level: 1, label: "Enhanced",      power: 25 },
  { level: 2, label: "Metahuman",     power: 250 },
  { level: 3, label: "Planetary",     power: 1_500 },
  { level: 4, label: "Galactic",      power: 9_000 },
  { level: 5, label: "Cosmic",        power: 60_000 },
  { level: 6, label: "Abstract",      power: 400_000 }
];
```

Calibration anchors (against the P2–P4 fleet numbers: a standard hull is 42 power; a hundred-system
wartime polity fields 4,000–6,000 hulls ≈ 1.7–2.5 × 10⁵ power):

| Tier | Power | Reads as |
|---:|---:|---|
| 1 | 25 | a platoon — wins street fights, nothing more |
| 2 | 250 | a battalion — sways skirmishes |
| 3 | 1 500 | a strike group / division — the sector's famous cape |
| 4 | 9 000 | a fleet — one being per front |
| 5 | 60 000 | a war polity's main formation — *outweighs a fleet* |
| 6 | 400 000 | beyond any single polity — the sleeping god at the core |

`tierPower(tier)` reads the table (pack override respected); `characterPowerMult(figures, sidePower)`
returns the clamped multiplier; `rollPowerTier(seedKey, settingId)` rolls from the pack weights.
Constants live beside the table, tuned in the P5-C calibration scenario.

### 4.2 On the figure

```ts
// src/types/history.ts — Character
/** innate power tier 0..6; absent = 0. See docs/plans/cosmic-supers-powers.md */
powerTier?: number;
```

Only ever written at generation or by the user; regeneration of a `manual`/`lock` figure never
touches it; migration is unnecessary (absent reads as 0).

### 4.3 Pack config

```ts
// src/data/settings/types.ts
export interface SettingPowersConfig {
  /** tier labels by level, over the defaults; shorter arrays cap the ladder */
  labels?: string[];
  /** rarity weights for tiers 0..N among hero/villain rolls; default = no powers (all 0) */
  weights?: number[];
  /** battle-power units per tier, over the shared table */
  power?: number[];
}
// SettingPack
powers?: SettingPowersConfig;
```

Cosmic Supers profile: the default labels; weights `[55, 25, 12, 5, 2, 0.9, 0.1]` (so ~45% of
rolled supers are above baseline, a tier-5 once per ~100 rolls, abstracts once per ~1,000);
power table default. Resolved through `getSettingPack(id).powers` like every other pack surface,
with `resolveTerms`-style display helpers (`powerTierLabel(level, settingId)`).

## 5. Generation rules

| Population | Rule |
|---|---|
| Background figures (rulers, specialists, chronicle cast) | tier 0; never rolled |
| Hero promotion (`Characters.promoteToHero`, `ensureHeroSheet` backfill) | roll from pack weights via `seedKey`; only when the pack defines powers |
| Formation characters (`generateFormationCharacter`) | roll from pack weights — a Warlord general can be the sector's tier 3 |
| Mastermind villains (schemes election) | roll one band up: weight index shifted +1, clamped at the ladder top |
| Manual adds / user edits | user-selected in the editors; generation never overwrites |

Determinism: every roll keys off the figure's `seedKey` (minted at creation), so the same map
regenerates the same tiers. Backfill for existing saves: a figure with no `powerTier` under a
powers pack reads as tier 0 unless it is a hero (heroes roll lazily on first load — idempotent,
result cached on the figure).

## 6. Battle expression

One shared helper, consumed by both battle paths:

```ts
// src/data/character-powers.ts
export function characterPowerMult(figures: HistoricalFigure[], sidePower: number): number {
  const tierPower = sum(figures, f => tierPowerOf(f));
  if (!sidePower || !tierPower) return 1;
  return Math.min(1 + tierPower / sidePower, 3);
}
```

- **Manual battle** (`battle-screen.ts`): `sidePowerMultiplier(regiments)` gains the attached
  figures — `Formation.characterIds` of the regiments' formations plus each regiment's `crew`,
  resolved to living figures. The modifiers line already printed for the player gains the why:
  `Admiral Vex (Cosmic) +18%`.
- **Seasonal auto-resolve** (`living-generator.ts resolveArmyBattle`): same helper on the two
  regiments' crews and their formations' attaches.
- **Casualties do not touch characters** — the battle engine stays troop-only in P5. A side whose
  characters carried it to victory keeps them (comic immortality for now; loss rules are P6 team
  material).

## 7. Persistence

- `.map` history: free-form JSON; `powerTier` passes untouched. No migration.
- Astral bridge: add `powerTier: z.number().int().min(0).max(6).optional()` to
  `SystemCharacterRecordSchema` (`src/bridge/world-persistence.ts`) — **without this the zod
  strip silently deletes the field** on system-view save/reload. Round-trip test included.
- `characters-migration.ts`: untouched (nothing to migrate).

## 8. UI surfaces

| Surface | Change |
|---|---|
| Characters editor table | **Tier** column with the pack label; edit via select (0–6) in the sheet dialog |
| Character sheet dialog | Tier readout with the reads-as line ("outweighs a fleet") |
| Formation editor Characters table | Tier column — the commander's contribution at a glance |
| Battle screen | The attached-character contribution in the modifiers line |
| Armed Forces overview | No change (characters are formation-level, not per-unit) |
| Characters map layer | Optional polish, deferred: glyph ring for tier ≥ 4 |

## 9. Tests

- `character-powers.test.ts`: ladder/table resolution, pack override, weight-roll determinism,
  rarity distribution over 10k seeded rolls, `characterPowerMult` math (zero side, clamp ×3,
  stacking two attaches).
- `settings.test.ts`: cosmicSupers ships `powers`; the other packs don't; `powerTierLabel`.
- `battle-screen` tests: side multiplier with an attached tier-3 vs tier-0; crew counted;
  formation attaches counted once.
- `living-generator` resolveArmyBattle: same via the shared helper.
- `world-persistence` test: `SystemCharacterRecordSchema` round-trips `powerTier`.
- `formation-editor` / characters-editor: tier column renders and edits.
- `cosmic-supers-powers.scenarios.test.ts`: on a generated sector — some living figures above
  tier 0, no more than one tier ≥ 5, a battle between two formations swings by the documented
  multiplier when a tier-5 is attached, villains skew higher than heroes.
- Full suite + scenarios + `tsc` + biome + assistant context per repo workflow.

## 10. Phases (each ends with docs, commit, push)

- **P5-A — the axis.** ✅ `character-powers.ts`, `Character.powerTier`, pack config +
  cosmicSupers profile, persistence schema, generation hooks (heroes, formation characters,
  villain bias — `materialize` tiers both existing rulers and minted masterminds), power-tier UI
  on the characters editor/sheet. Unit + persistence tests.
- **P5-B — the swing.** ✅ `battle-power.ts` (`sideBattleMultiplier`, `sideCharacterPower`)
  consumed by both `battle-screen.ts` and `living-generator.ts resolveArmyBattle`;
  `regimentCharacterFigures` resolves top-level formation attaches plus crew commanders (deduped,
  living only); the battle dialog gains the champions line
  (`Admiral Vex (Planetary) +150% → ×2.50`); the Formation Inspector Characters table gains the
  Tier column. Battle tests.
- **P5-C — calibration & flavor.** ✅ `cosmic-supers-powers.scenarios.test.ts` generates a
  Cosmic Supers sector and pins: only exceptional figures roll tiers and the top of the ladder
  stays rare (at most one tier ≥ 5 per sector; the calibrated seed yields its four mastermind
  villains at tiers 1, 5, 1, 2 — one cosmic-class threat); villains sit exactly one band above
  their seeded roll; a tier-5 champion attached to a formation swings the battle multiplier by
  the documented formula (60 000 power clamps at ×3 against a median 4 248-power regiment and is
  ×1.86 against a 69 638-power capital fleet). Wiki: [Characters.md](../wiki/Characters.md)
  *Power tiers*, [Setting-Packs.md](../wiki/Setting-Packs.md) Cosmic Supers section;
  [cosmic-supers.md](cosmic-supers.md) §9 updated. No table or weight tuning was needed.

## 11. Out of scope (the follow-ups this unlocks)

1. **P6 — hero strike teams** — planned in [cosmic-supers-teams.md](cosmic-supers-teams.md):
   formations whose battle units are 3–7 characters (champion blocks typed by tier), with
   battle casualties mapped to hero injuries. Depends on P5's axis.
2. **P7 — relics that grant tiers** — planned in [cosmic-supers-teams.md](cosmic-supers-teams.md):
   `Relic.grantsTier`, an effective-tier funnel, and the `seize_relic` machinery as a superhuman
   arms race. Small, once P5 lands.
3. Mission/delve bonuses from tier (action-die bumps at high tier) — a flavor touch-up, not a
   battle mechanic.
