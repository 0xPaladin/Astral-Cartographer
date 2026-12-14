# Battles

How a battle is fought on the tactical plan. This is the fork's adaptation of upstream FMG
v1.161.0: the field, generals and battalions are ported; the strategic army model, magic and
matchups are the fork's. The user guide is the [Battle Simulator wiki page](../wiki/Battle-Simulator.md);
the auto-resolve model is [Battle Engine](../wiki/Battle-Engine.md).

## Two resolvers

A battle can be resolved two ways:

1. **Auto-resolve** — `src/model/battle/battle.ts`, Lanchester attrition with roster `MATCHUP`,
   magic and a round log. Used by the existing table and every seasonal AI battle.
2. **Watch battle** — `src/model/political/battle/`, a deterministic tactical simulation of
   battalions on a field measured in metres, fought in ticks of eight seconds. The screen is
   `src/controllers/political/battle/tactical-battle.ts`.

`src/model/battle/tactical/adapter.ts` converts a `BattleSession` into a tactical `BattleSetup`,
runs it headlessly (`runTacticalHeadless`) or watched, and writes losses back
(`applyTacticalResult`). `finalizeBattle(..., { resolved: true })` turns the tactical result into the
same `BattleOutcome` and report as auto-resolve.

## Modules

| Module | Singleton | Holds |
| --- | --- | --- |
| `src/model/political/battle/battle.ts` | `Battles` | Battle state, tick, blows, losses, morale, magic, end |
| `movement.ts` | `Movement` | Ground, walls, ways round obstacles, steps and collisions |
| `general.ts` | `Generals` | Appraisal, tactic, deployment, phase and side orders |
| `formations.ts` | `Formations` | Places in a formation, by tactic |
| `battalion.ts` | `Battalions` | What one battalion does this tick |
| `battlefield.ts`, `pathfinding.ts` | `Battlefields`, `Pathfinding` | Ground grid and cheapest way over it |
| `battle-site.ts` | `BattleSite` | Shore, spacing, roads; the fork uses a culture-name fallback |
| `space.ts` | `SpaceCombat` | Space shields, point defence, salvoes and heat |
| `weather.ts`, `time.ts` | `BattleWeather`, `BattleTime` | Weather and the hour/daylight |
| `works.ts` | `Works` | Field works, wagon rings, building and shelter |
| `battle-rules.ts`, `battle-balance.ts`, `battle-scale.ts` | rules/numbers | Phases, commands, blows, morale, field size |
| `src/renderers/battle/**` | views | Field, battalions, light, weather, overlay, camera |
| `src/controllers/political/battle/tactical-battle.ts` | controller | Watched screen, orders and playback |

`replay.ts` and the upstream controller are **not** ported: replay needs the v1.159 Chronicle
events/dates modules, and the upstream controller needs v1.160 semantic names. They are TBD.

## The loop

- **Prepare** (`prepare`): both generals appraise, choose tactics and deploy; the defenders first.
- **Plan** (`plan`): the generals rehearse the battle in their minds and settle the final places.
- **Every round** (8 ticks): works stand, each general appraises anew, sets the phase and rewrites
  orders.
- **Every tick**: each battalion turns its order into an intent, then all move and blows are
  settled together.

The screen can step one tick, play at a speed, step back, or pause on `clash`, `rout`, `surrender`,
`breach` and `broken`.

## Army model

The tactical engine consumes `BattleUnit`, not the stock `MilitaryUnit`:

| Fork | Tactical |
| --- | --- |
| `ArmyUnit { type, count, exp }` | `BattleRegiment.troops[type] = count` |
| `UnitType.category` | `BattleUnit.category` and `Battalions.getKind` |
| `attack` / `defense` | `BattalionStats.attack/defense` |
| `missile` | range in metres (`60 + missile × 40`, clamped 60–300) |
| category speed | `melee 4.3`, `ranged 4.0`, `cavalry 9.0`, `artillery 2.5`, `monster 6.0`, `spellcaster 4.0` |
| `exp` | morale/steadiness |
| `ground` class/role | `BattleUnit.groundClass/groundRole`, armour, penetration, suppression, range |

`BattleUnit` keeps `category` optional so fixture units and old tests still work without changing
the stock military type or save format.

### Eras and ground classes

`options.map.battle.era` is `medieval` (default), `industrial`, `modern` or `future`. An Astral map
with no explicit era starts **modern**; a non-Astral map starts medieval. The era is copied into
`BattleSession.era` and the tactical `Battle`, so the same battle can be replayed with the same
rules. Medieval battles ignore every ground class field and keep the category matchup unchanged.

Modern/future units carry a **class** (`GroundClass`) and a **role** (`GroundRole`). The class
supplies stats and range; the role supplies the tactical counter. `GROUND_CLASSES`
(`src/data/ground-classes.ts`) holds the defaults, and a unit's `ground` block overrides them.
`groundStatsOf()` resolves class → unit override → land stats, so legacy units still work.

- **Class** — `rifleInfantry`, `mainBattleTank`, `selfPropelledGun`, `fighterBomber`, `sofTeam`,
  and so on. The class fixes armour, penetration, suppression, mobility, indirect range and the
  support identity.
- **Role** — `infantry`, `armor`, `artillery`, `aviation`, `airDefence`, `recon`, `logistics`,
  `specialOperations`, and so on. `GROUND_MATCHUP` multiplies blows by role against role.
- **Armour** — a target with armour reduces incoming power by `penetration / (penetration + armour)`.
  Small arms barely dent a tank; anti-tank and tank guns do.
- **Suppression** — automatic fire adds suppression separately from casualties. It reduces the
  battalion's power and stops it advancing at `0.8`; it decays every tick.
- **Indirect fire** — a battalion with `indirectRange` fires out to that range instead of its direct
  range. Beyond direct sight it needs the side to have seen the target; at night an unobserved
  target is out of reach. On the field this is observed artillery rather than a full mission system.
- **Cover and entrenchment** — woods and urban ground keep the old cover share; a stationary modern
  battalion digs in over time, and incoming fire tells on it less. Moving gives the entrenchment up.
- **Ammunition** — modern ground classes carry a volley count. A battalion that runs dry stops
  shooting and closes with the foe. Medieval units and legacy rosters have no limit.

### Modern scale and balance

`BattleScale` keeps a metre and eight seconds a tick for medieval battles. Industrial, modern and
future battles widen the field (×1.15, ×1.6, ×2.4) and lengthen the tick (10, 20 and 30 seconds), so
weapon ranges and movement stay in proportion instead of crossing the whole field in a minute. The
tactical tooltip converts pace back with the battalion's own era.

Modern fire uses `MODERN_KILL_RATE` (0.009) rather than the medieval `KILL_RATE` (0.0125): dispersed
troops survive longer, and support, suppression and armour decide more of the fight. Suppression is
tuned in one place (`SUPPRESSION`: added per shot, decay per tick, pin threshold and the power kept
while pinned). `groundStatsOf()` caches per unit type, and the map development used for branch
variants is sampled at most every 50 calls, so the extra modern state does not run on every tick.

The auto-resolver mirrors this: `groundUnitPower` adds armour, suppression and rate of fire, and
`effectivePower` switches to `groundRoleShares` and `GROUND_MATCHUP` when the era is not medieval.
`estimateOdds` and `stepBattleRound` take the same era.

### Combined-arms support

`BattleSupport` is a pool per side: `artillery`, `air`, `recon`, `ew`, `supply` and `antiAir`.
`supportFromUnits()` raises the pools from the roles a side fields (artillery, aviation, recon,
signals, logistics, anti-air), so the support comes from the army, not from a separate map stack.
`supportEffects()` turns the pools into power multipliers for the auto-resolver.

Missions are finite and queued on the tactical `Battle` (`src/model/political/battle/support.ts`):

- **Artillery** (`artillery`) — one round's delay, then casualties and suppression on the target.
  A hostile artillery battalion is counter-battery: extra damage and one enemy artillery mission lost.
- **Air** (`air`) — a shorter delay, then a strike. SEAD (`ew > 0`) opens the air-defence envelope;
  air superiority (`air > enemy air × 1.2`) and observed targets increase it.
- **Recon** (`recon`) — marks a target for sixteen ticks, so indirect fire can see it, and can spring
  an ambush early.
- **EW** (`ew`) — delays enemy missions in flight and makes later requests slower.
- **Supply** — replenishes part of every modern battalion's ammunition at the start of a round and
  scales support power.

The AI asks for one mission when nothing is in flight, preferring recon and EW before fires. The
tactical battalion menu shows the four mission cards and the battle screen shows both sides' pools.
Medieval and space battles have no support.

### Modern tactics and battle types

`MODERN_TACTICS` replaces the medieval list when `battle.era !== "medieval"`: fire and manoeuvre,
bounding overwatch, suppress and flank, hasty defence, dug in, urban clear, mechanised assault,
airmobile assault, delay and withdrawal. `Generals.getTactics()` filters them by side and by the
roles actually present (`mechanisedAssault` needs armour or mechanised troops, `airmobileAssault`
needs aviation, `urbanClear` needs a settlement on the field). The medieval list stays for medieval
battles.

Modern ground battles also choose an era-aware type in `defineBattleType()`: a meeting engagement by
default, a hasty defence when the defender is encamped or on strong ground, an ambush when the
attacker is ambushing, and a siege when walls or an assault are present. `meeting`, `hastyDefence`
and `urban` reuse the field phases and commands, so every existing order and tactic stays valid.

`MilitaryUnit.groundVariants` gives a branch a class ladder by development. `genericUnitType()`
picks the last variant at or below the map's sampled development; for example `armor` is an IFV at
low development and a main battle tank later, `aviation` a drone before a fighter-bomber. The
military unit editor exposes `groundClass` and `groundRole`, and the same fields are validated in
the options schema.

Generation no longer selects roster units. `draft()` raises the configured `MilitaryUnit` branch
(`marines`, `armor`, `artillery`, `strike_wings`, …) as a generic `UnitType`, so `Regiment.u` keys
are branch names rather than roster ids. Old maps keep their roster ids and still resolve through
the legacy unit table; the roster JSON and editors stay as flavour content.

## Magic and matchup

`Battle` and `BattleSetup` carry `magic: Record<Side, SideMagic>`, defaulting to zeros.
`toTacticalSetup` fills it with `aggregateSideMagic` over the session's rosters and the ruleset caps.

- **ward** — incoming blows are multiplied by `1 − ward`.
- **hex** — outgoing blows are multiplied by `1 + hex × (1 − enemy resist)`.
- **terror** — extra morale loss, damped by enemy `resist`.
- **arcaneSiege** — wall cover is reduced by `WALLS − arcaneSiege × (1 − enemy resist)`.
- **heal** — men restored at the start of each round, distributed across the wounded. Space battles
  do not apply it to hull counts; carriers and support ships repair shields instead, so a roster
  count never rises between rounds.
- **resist** — damps enemy hex, terror and arcane siege.

`MATCHUP` multiplies each striker's blows by its category against the target's category. The
session's `computeBattleSetup` already adds the magic labels (`warded`, `hexed`, `regeneration`,
`terror`, `spell resistance`) to the report.

## Orders and interventions

The watched screen records every user change as an `Intervention`:

- pre-battle: `tactic`, `order` (wait/advance/fortify), `weather`, `morale`;
- battle: `task` (move, attack, hold, defend, skirmish, fortify, retreat, surrender), `order`,
  `morale`.

`Battles.intervene` applies the change. Step-back recreates the battle, applies the pre-battle
entries, replays the script and keeps later interventions pending; a new order after a step-back
discards the abandoned future. The hour is kept separately and re-applied when replaying.

## Space battles

A battle is a **space theatre** when either side fields a fleet (`Regiment.n === 1`); two armies
fight on the ground even on an Astral map. The adapter chooses a space doctrine from
`options.map.battle.spaceDoctrine` (overridable in the battle dialog), the field is
`Battlefields.createSpace(seed)` (`open: "space"`, a seeded starfield, 1 field unit = 100 km), and
the type is `void` or `missile`.

Units carry a **domain** (`ground`, `space` or `dual`). Only units whose domain fits the theatre
enter the battle; the others are held out and restored to their regiments afterwards. A ship class
implies `space`; the legacy fallback is `dual`, so unmapped rosters keep their old behaviour.
Fleets and armies are separate echelons, and the Formation Inspector only offers same-echelon
targets.

- **Line of Battle** (`void`) reuses the naval phases: ships shell at range, then close to board.
- **Missile Duel** (`missile`) holds the range: `shelling` and `bombardment` phases, no boarding.

`BattleRules.isSpace` and `allowsBoarding` gate the space behaviour; the sea and air paths keep
their old rules. Space fleets draw up only in the fleet tactics (`lines`, `column`, `wedge`,
`envelopment`, `feignedRetreat`, `defensiveLine`, `refusedFlanks`; a missile duel drops the
boarding-minded ones). `SPACE_MATCHUP` keys the damage matchup by `spaceRole` instead of the land
category; the auto-resolver also switches to it whenever the session theatre is `space`. Units
carry optional `space` stats from their roster (`class`, `role`, `attack`, `defence`, `speed`,
`range`, `shield`, `shieldRegen`, `pointDefence`, `salvo`, `heat`). `SPACE_CLASSES`
(`src/data/space-classes.ts`) supplies the hull defaults for the class, and the roster overrides
them; a roster without a class falls back to its role and land stats. `SpaceCombat`
(`src/model/political/battle/space.ts`) applies shields and, in a missile duel, point defence,
salvo reload, heat and closing-speed fire control. Boarding bypasses shields. A shield hit still
marks the last loss, so a shielded exchange is not read as a lull. A carrier or support ship
screens friends within range with point defence and repairs their shields; a carrier near a fighter
or corvette feeds its strike craft. The space field is sized from the actual battalion size with a
minimum front, and ship marks keep a field-relative minimum width. Salvo ships cool only once
reloaded, and the shield-hit morale shake is small enough that intact shields alone do not rout a
fleet. The auto-resolver's
`spaceUnitPower` reads the same class stats, so shields, point defence, salvoes, heat, speed and
range change the quick estimate as well as the watched battle. Space orders are keyed by
`spaceRole` (not the land category), and the session's doctrine adds a small role modifier; the
quick estimate is still six rounds, so it remains an estimate rather than a replay.

Formation readiness and battle upkeep are a side power multiplier in both resolvers. The battle
screen and Living World take the troop-weighted value of the side's component regiments; the
watched battle passes it into the tactical `upkeep`, so a worn formation fields weaker battalions
there too.

The sector chart is measured in light-years per pixel, so it cannot be read at metre scale; the
ground builder would otherwise try to subdivide a route across trillions of metres.
`Battlefields.smooth` also caps subdivision at 2,000 steps as a guard.

## Verification

- Unit: `src/model/political/battle/*.test.ts`, `src/model/battle/tactical/*.test.ts` — engine,
  adapter, magic, matchup, reports.
- Scenario: `battlefield.scenarios.test.ts` — real-map fields.
- Parity: `src/model/battle/tactical/parity.test.ts` records the Lanchester/tactical winner
  agreement and casualty spread; it is a baseline, not a gate.