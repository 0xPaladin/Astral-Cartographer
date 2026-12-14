# Battle Engine

The combined-arms battle engine resolves every Living World field battle and siege. It lives in
`src/model/battle/`, uses roster content from `src/data/rosters/`, and is driven by the seasonal
tick in `src/model/physical/living-generator.ts`.

## Two resolvers

| Mode | Resolver | Path |
| :--- | :--- | :--- |
| **Auto-resolve** | Lanchester + `MATCHUP`/`SPACE_MATCHUP` + magic, round by round; readiness × upkeep power multiplier | `src/model/battle/battle.ts` |
| **Watch battle** | Ported FMG tactical engine: field, generals, tactics, orders, morale | `src/model/political/battle/**` + `src/renderers/battle/**` |

`src/model/battle/tactical/adapter.ts` is the seam:

- `toTacticalSetup(session)` maps `ArmyUnit[]` to `BattleRegiment[]` and `UnitType` to
  `BattleUnit`, and fills `battle.magic` from the roster's `powers`/`resistArcane`.
- `runTacticalHeadless(setup)` runs the tactical engine without a screen; `Battles.tick` is the
  watched step.
- `applyTacticalResult(battle, session)` writes fallen and captured troops back into the
  session; `finalizeBattle(..., { resolved: true })` then produces the same
  `BattleOutcome`/report shape as auto-resolve.

Auto-resolve remains the fast path for player battles (the **Auto-resolve** button) and for every
seasonal AI battle. A watched battle is the actual battle that happened; the two resolvers may
disagree by design.

On Astral maps the auto-resolver uses the space-role (`SPACE_MATCHUP`) table instead of the land
category table. Formation readiness and battle upkeep enter both resolvers as a side power
multiplier: the battle screen and Living World take the weighted value of the side's component
regiments, and the watched battle passes the same value into the tactical regiments' `upkeep`.

## Watched battles

- `src/controllers/political/battle/tactical-battle.ts` renders the field with
  `BattleSceneView`, `BattleOverlayView` and `BattleCamera`; it offers play/pause, step, step-back,
  speed, click-to-select battalions, task orders, side orders, morale and pre-battle tactics,
  stance, fortify, weather and hour.
- Pauses on the playback events enabled in the battle options (`clash`, `rout`, `surrender`, `breach` and `broken`); none by default.
- Step-back replays the recorded interventions; a new order after a step-back discards the
  abandoned future.
- Sector-scale maps (`options.map.astral`) use a space theatre: a seeded starfield at 1 unit = 100
  km. The battle dialog picks **Line of Battle** (`void`) or **Missile Duel** (`missile`) and
  remembers the choice in `options.map.battle.spaceDoctrine`. `SpaceCombat` gives ships shields,
  and a missile duel adds salvo reloads, heat, point defence and closing-speed fire control. Space
  generals draw up only in fleet tactics and use `SPACE_MATCHUP` by `spaceRole`. Ship classes
  (`SPACE_CLASSES` in `src/data/space-classes.ts`) supply hull attack, defence, speed, range,
  shields, point defence, salvo and heat; role supplies the counter. The auto-resolver uses both,
  keys space orders by role and applies the session's doctrine as a role modifier, so the quick
  estimate and the watched battle read the same class stats. The space field is sized from the
  actual fleet with a minimum front; carriers and support ships screen and repair nearby friends,
  and a carrier feeds nearby strike craft. Space battalions use a higher kill rate than 300-man land
  battalions, so a small hull battalion can take losses inside a battle. A star chart measured in
  light-years cannot be read as a metre-scale battlefield.

### Magic and matchup in the tactical engine

`Battle` and `BattleSetup` carry `magic: Record<Side, SideMagic>`; it defaults to zeros. The
tactical `fight()` step applies:

| Power | Effect |
| :--- | :--- |
| `ward` | reduces incoming blows |
| `hex` | increases outgoing blows (damped by enemy `resist`) |
| `terror` | extra morale loss (damped by enemy `resist`) |
| `arcaneSiege` | reduces wall cover (damped by enemy `resist`) |
| `heal` | restores wounded at the start of each round; space uses shield repair instead |
| `resist` | damps enemy hex, terror and arcane siege |

`MATCHUP` multiplies each striker's blows by the attacker-category × target-category factor. The
magic labels (`warded`, `hexed`, `regeneration`, `terror`, `spell resistance`) come from the
session's `computeBattleSetup` and appear in the final battle report.

## Units and army stacks

A regiment is an army of up to 20 `ArmyBlock`s (`{ type, hp, exp }`). Unit stats come from the
resolved roster (`src/data/roster-content.ts`):

```
unitPower = (attack + defense + charge / 2 + missile * 0.6) * expMult * fill
```

`MATCHUP` is a 6×6 category matrix applied to both sides, so composition matters:

- cavalry beats ranged (×1.3) and casters (×1.5);
- ranged punishes slow melee (×1.1) and monsters (×1.25);
- spears blunt cavalry (×0.8);
- casters punish dense melee (×1.25) and artillery (×1.2);
- monsters overrun melee (×1.3), artillery (×1.4) and casters (×1.4).

## Attrition

The engine blends Lanchester's linear law (melee frontage) with the square law (aimed fire).
Effective power is shared between the sides and converted into a per-round loss rate:

```ts
const aEff = effectivePower(attackerUnits, defenderUnits, attackerMult, types);
const dEff = effectivePower(defenderUnits, attackerUnits, defenderMult, types);
const totalEff = aEff + dEff;

const aLossRate = Math.min(0.45, (dEff / totalEff) * pressure);
const dLossRate = Math.min(0.45, (aEff / totalEff) * pressure);
```

An army breaks when it falls below `routThreshold` (25% by default, raised by enemy `terror`), so
a decisive winner usually routs the loser instead of annihilating it.

### Lanchester background

The engine sits between Lanchester's two classical laws:

- **Linear law** (limited frontage, melee, unaimed area fire): casualties scale with the fighting
  line, `dB/dt = -k_R · R · B`, so combat power is proportional to `N`.
- **Square law** (aimed fire, concentration of fire): `dB/dt = -a · R`, with the invariant
  `b(B₀² − B²) = a(R₀² − R²)`, so combat power is proportional to `N²`.

Melee categories lean linear, ranged and artillery lean square, and `MATCHUP` shifts the effective
mix; walls, river crossings and entrenchment compress the attacker's usable frontage.

## Modifiers

`BattleModifiers` (`src/model/battle/battle.ts`) carries the strategic situation into the fight:

| Modifier | Effect |
|---|---|
| walls | +30% defender per fortification tier (reduced by `arcaneSiege`) |
| encamp / fortify | +10% defender |
| ambush | +30% attacker on contact |
| river crossing | +15% defender; drains the attacker's remaining movement |
| terrain | +25% defender on hill / forest / jungle / marsh |

Stances feed these values (`src/model/physical/living-generator.ts`): **march** grants ×1.5
movement but cannot open a battle, **encamp/ambush** grant ×0.7 movement, and a war army resting
in the open outside its own land conceals itself for an ambush.

## Magic

Magic bends the attrition rate rather than adding headcount:

- `ward` / `hex` scale the loss fraction, clamped to `[0.02, 0.50]`;
- `heal` restores casualties up to each unit's battle-start strength on the ground; in space it is
  not applied to hull counts (carrier/support shield repair is used instead);
- `arcaneSiege` cancels wall tiers before combat;
- `resistArcane` dampens enemy `ward`, `hex` and `terror`.

## Where it is used

- `src/model/physical/living-generator.ts` — seasonal battles, sieges and capture policies.
- `src/controllers/political/military/battle-screen.ts` — steppable, round-by-round simulator.
- `src/controllers/political/battle/tactical-battle.ts` — watched tactical battle: generals,
  orders, magic and playback.
- `src/renderers/battle/**` — battlefield, battalions, light, weather and overlay.
- `src/data/battle-config.ts` — tunable constants and defaults.
- `src/data/rosters/*.json` — shipped faction rosters.

## Further reading

- Watched battle UI and controls: [`Battle-Simulator.md`](Battle-Simulator.md)
- Tactical engine domain model: [`../domain/battles.md`](../domain/battles.md)
- Army model and economy: [`docs/plans/living-fmg-native.md`](../plans/living-fmg-native.md)
- Seasonal simulation: [`docs/wiki/Living-World.md`](Living-World.md)
- Living World player guide: [`Living-World.md`](Living-World.md)
