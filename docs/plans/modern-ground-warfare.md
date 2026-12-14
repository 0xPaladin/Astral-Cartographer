# Plan — Era-Aware Ground Battles

Updated: 2026-12-14. **Status: planned.**

Companions: [battles.md](../domain/battles.md), [Battle-Engine.md](../wiki/Battle-Engine.md),
[Battle-Simulator.md](../wiki/Battle-Simulator.md),
[battle-tactical-integration.md](battle-tactical-integration.md),
[astral-military.md](astral-military.md).

---

## 1. Goal

Ground battles currently run on a late-medieval/early-modern formation model. Modern and future
forces are reskinned into the same categories: armour becomes melee infantry, aviation becomes
cavalry, artillery is direct-fire at 300 m, and the tactical vocabulary is still wedges, wagenburgs
and feigned retreats.

This plan gives ground battles an **era switch** plus a **ground class/role layer**, so the same
engine can run medieval, industrial, modern and future battles without pretending they are the same
kind of war.

The medieval path stays the default and must remain behaviour-compatible. Astral maps opt into the
modern/future model.

---

## 2. What exists today

- `src/model/battle/tactical/mapping.ts` maps every ground unit to one of six fantasy kinds:
  melee, ranged, cavalry, artillery, monster, spellcaster. Armour and aviation inherit cavalry
  speed and charge behaviour.
- `rangeOf()` caps every direct-fire weapon at 300 m. A rifle, a tank gun and a field gun share the
  same band. There is no indirect fire, spotting or ammunition.
- `src/model/political/military-generator.ts` maps the Astral branches back to fantasy blocks:
  `armor → coreMelee`, `aviation → coreCavalry`, `logistics → coreMelee`,
  `specialOperations → coreMelee`.
- `src/model/political/battle/formations.ts` offers assault, oblique, envelopment, wedge,
  feigned retreat, wagenburg, crossing, ambuscade and ring.
- `src/model/political/battle/battle-balance.ts` rewards charge impetus, flank/rear blows and
  casualties. Cover is woods or a burg (0.6); works are stakes, a ditch and wagons.
- `src/model/battle/tactical/type.ts` only ever chooses `field` or `siege` for a ground battle;
  `air`, `landing`, `bombardment` and `ambush` are written but not part of a normal ground fight.
- Auto-resolve uses the same fantasy `MATCHUP`: `charge` boosts cavalry/monster, `skirmish` boosts
  ranged/artillery/spellcaster.

The engine is a good formation simulator. It is not yet a modern combined-arms model.

---

## 3. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | **Era is explicit**, not inferred from unit stats | A map or roster chooses medieval, industrial, modern or future rules |
| D2 | **Role and class are separate**, as in space | Role is the tactical counter; class is the unit type and stats |
| D3 | **Medieval remains the default** | Existing maps and rosters keep current behaviour |
| D4 | **Astral defaults to modern/future** | Its branches are already named for modern forces |
| D5 | **Extend the existing engine** | Reuse terrain, morale, formations, sieges and auto-resolve |
| D6 | **Support is off-map state** | Artillery, air, recon and EW are missions, not blocks that charge |
| D7 | **Suppression is separate from casualties** | Pinning is the defining modern fire effect; it must not be modelled as extra deaths |
| D8 | **Content is additive** | Existing rosters work; modern rosters opt in with `groundClasses` |

### Non-goals

- Real-time 3D or exact ballistics.
- Per-bullet or per-shell simulation.
- Replacing the medieval engine.
- Capturing systems or territory from a battle result.
- A full strategic air/naval war model.

---

## 4. Data model

### 4.1 Era

```ts
export type BattleEra = "medieval" | "industrial" | "modern" | "future";
```

- `options.map.battle.era: BattleEra` defaults to `"medieval"`.
- Astral maps default to `"modern"`; high-development/post-scarcity maps may use `"future"`.
- `BattleSession` and `Battle` carry `era`.
- The tactical and auto resolvers read `era`; the medieval path ignores the new fields.

### 4.2 Ground role and class

```ts
export type GroundRole =
  | "infantry"
  | "mechanized"
  | "armor"
  | "artillery"
  | "airDefence"
  | "aviation"
  | "recon"
  | "engineer"
  | "signals"
  | "logistics"
  | "specialOperations";

export type GroundClass =
  | "rifleInfantry"
  | "assaultInfantry"
  | "machineGun"
  | "antiTank"
  | "mainBattleTank"
  | "infantryFightingVehicle"
  | "selfPropelledGun"
  | "rocketArtillery"
  | "samBattery"
  | "fighterBomber"
  | "drone"
  | "reconTeam"
  | "engineerTeam"
  | "ewTeam"
  | "supplyColumn"
  | "sofTeam";
```

`GroundClass` supplies the stats; `GroundRole` supplies the counter row. This keeps the matchup
table small while letting a main battle tank, an IFV and a recon vehicle differ.

### 4.3 Unit stats

`UnitType` gains an optional ground block, mirroring `space`:

```ts
export interface GroundUnitStats {
  class?: GroundClass;
  role?: GroundRole;
  attack?: number;
  defense?: number;
  range?: number; // direct fire, metres
  indirectRange?: number; // metres
  rateOfFire?: number;
  penetration?: number;
  armor?: number;
  suppression?: number; // suppression added by a hit
  stealth?: number;
  recon?: number;
  electronicWarfare?: number;
  antiAir?: number;
  mobility?: number;
  ammo?: number;
}
```

`SPACE_CLASSES` is the model to follow. `GROUND_CLASSES` lives in `src/data/ground-classes.ts` with
label, default role and default stats; a roster’s `ground` block overrides them.

### 4.4 Roster and branch mapping

- `ResolvedRoster.groundClasses?: Partial<Record<GroundClass, string>>`, parsed like
  `spaceClasses`.
- `MilitaryUnit.groundClass?: GroundClass` on the Astral branches.
- `selectRosterUnitForCategory()` checks `options.groundClass` first, then falls back to the old
  category mapping. This is where `armor → coreMelee` and `aviation → coreCavalry` disappear for
  modern rosters.
- Example `scifiFederationBase` mapping:

| Branch | Class | Role |
|---|---|---|
| marines | assaultInfantry | infantry |
| garrison | rifleInfantry / machineGun | infantry |
| armor | mainBattleTank / infantryFightingVehicle | armor / mechanized |
| artillery | selfPropelledGun / rocketArtillery | artillery |
| aviation | fighterBomber / drone | aviation |
| logistics | supplyColumn | logistics |
| special operations | sofTeam | specialOperations |
| militia | rifleInfantry | infantry |

The other five Astral rosters follow in Phase 3.

### 4.5 Battle support

```ts
export interface BattleSupport {
  airSorties: number;
  artilleryMissions: number;
  reconMissions: number;
  ewMissions: number;
  supply: number; // 0..1
}
```

Each side carries support in the session. Missions are finite, requested in the battle screen or
chosen by the AI, and resolved by the engine. They are not map regiments.

---

## 5. Engine changes

### 5.1 Ground classes and roles

- Add `GROUND_CLASSES` and `groundStatsOf(unit)`.
- `toBattleUnit()` uses ground class attack, defence, range, rate of fire, penetration, armour,
  suppression and mobility when `era !== "medieval"`.
- `BattleUnit` and `Battalion` carry `groundClass`, `groundRole`, `armor`, `penetration`,
  `suppression`, `indirect`, `antiAir`, `recon`, `ew` and `ammo`.
- Auto-resolve uses `GROUND_MATCHUP[role]` for modern/future; medieval keeps `MATCHUP`.

### 5.2 Direct fire, indirect fire and cover

- Direct fire uses `range` and line of sight.
- Indirect fire uses `indirectRange`, a spotter/recon requirement, a delay and an area effect.
- Add cover layers: foxholes, trenches, buildings, rubble, woods and vehicle hull-down.
  `COVER` becomes a per-battalion value rather than only a woods/burg 0.6.
- Small arms cannot damage armour; they only suppress.
- `penetration` versus `armor` gates vehicle kills.
- Ammunition is consumed by fire missions and by sustained fire.

### 5.3 Suppression and pinning

- `suppression` 0..1 per battalion, separate from morale.
- Incoming fire adds suppression; nearby leaders, cover and rest reduce it.
- Above a threshold the battalion is **pinned**: it cannot advance, its fire is weaker, and it
  recovers slowly.
- Suppression can force a unit to break even without heavy casualties.
- The HUD shows a suppression bar alongside morale and energy.

### 5.4 Combined arms

- **Artillery**: preparation, counter-battery, smoke, interdiction; off-map missions with delay.
- **Air**: CAS sorties, air superiority/SEAD, drones; weather and enemy air defence affect them.
- **Recon**: spots indirect fire, reveals ambushes, improves support accuracy.
- **EW**: degrades command, support requests and coordination.
- **Logistics**: ammunition/fuel state; low supply reduces rate of fire and support availability.
- Support missions are limited per battle and interact: SEAD enables CAS; recon enables artillery;
  EW can delay enemy support.

### 5.5 Tactics and battle types

Modern tactics, filtered by era:

- fire and manoeuvre
- bounding overwatch
- suppress and flank
- hasty defence
- dug in
- urban clear
- mechanised assault
- airmobile assault
- delay
- withdrawal

The medieval tactic list remains for `era === "medieval"`. `wagenburg`, `wedge`, `feignedRetreat`
and `crossing` are not offered in modern/future battles.

`defineBattleType()` becomes era-aware and can choose:

- `meeting`
- `hastyDefence`
- `urban`
- `ambush`
- `landing`
- `bombardment`

`air` stays its own battle when both sides are aviation-only.

### 5.6 Auto-resolve

- `effectivePower()` uses `GROUND_MATCHUP[role]` for modern/future and support modifiers
  (air, artillery, recon, EW, supply).
- Orders become role-based: `overwatch`, `suppress`, `assault`, `bound`, `digIn`, `withdraw`.
- `estimateOdds()` includes era, support and cover.
- `chooseOrder()` in Living World uses roles, not `categoryShares`.
- The six-round estimate remains a quick estimate; the watched battle is the detailed fight.

### 5.7 Living World

- `resolveArmyBattle()` passes the map/roster era and derives support from the state’s branches,
  stance and supply.
- `armyBattleModifiers()` adds entrenchment, air superiority, EW and logistics instead of only
  walls/river/terrain.
- Sieges use the same era: modern fortifications, urban cover, precision fires.
- Readiness and supply continue to scale battle power.

### 5.8 UI

- Battle screen:
  - era badge;
  - ground class and role;
  - range, penetration, armour, suppression;
  - support mission cards for artillery, air, recon and EW.
- Tactical screen:
  - suppression bar;
  - cover/entrenchment state;
  - ammo/supply state;
  - support mission panel;
  - era-specific orders and tactics.
- Editors:
  - ground class/role fields for roster units and branches;
  - map battle era selector.

### 5.9 Content

- Add `groundClasses` and ground stats to the Astral rosters.
- Map every Astral branch to a real class (no more `armor → coreMelee`).
- Add industrial/modern/future class variants by development.
- Add mission availability by branch and tech.
- Keep the medieval rosters untouched.

---

## 6. Phases

### Phase 0 — Foundation

Goal: data model and era plumbing, no behaviour change for medieval.

- [ ] Add `BattleEra`, `GroundRole`, `GroundClass`, `GroundUnitStats`.
- [ ] Add `GROUND_CLASSES` and `groundStatsOf()`.
- [ ] Add `options.map.battle.era` (default medieval; Astral modern).
- [ ] Carry `era` through `BattleSession`, `Battle` and `TacticalOptions`.
- [ ] Add `groundClasses` to `ResolvedRoster` and parsing.
- [ ] Add `MilitaryUnit.groundClass` and branch selection.
- [ ] Map `scifiFederationBase` across the ground ladder.
- [ ] Tests: parser, class stats, era default, medieval unchanged.

### Phase 1 — Fire, cover, suppression and armour

Goal: modern firefights feel different from medieval ones.

- [ ] Direct/indirect range bands and line of sight.
- [ ] Cover layers and entrenchment.
- [ ] Armour/penetration; small arms suppress but do not kill armour.
- [ ] Suppression and pinned state.
- [ ] Ammunition and rate of fire.
- [ ] Tactical fire behaviour and HUD.
- [ ] Auto-resolve role matchup and suppression/armour.
- [ ] Tests: rifle vs armour, ATGM vs tank, suppression/pin/recover, cover, indirect spotting.

### Phase 2 — Combined arms

Goal: artillery, air, recon, EW and logistics decide battles.

- [ ] Artillery missions and counter-battery.
- [ ] Air sorties, SEAD and air superiority.
- [ ] Recon/drone spotting and ambush detection.
- [ ] EW effects on command/support.
- [ ] Logistics and ammunition.
- [ ] Support UI and AI mission choice.
- [ ] Tests: mission lifecycle, SEAD enables CAS, recon enables artillery, EW delays support.

### Phase 3 — Tactics, battle types and content

Goal: modern battles use modern vocabulary and every Astral roster is mapped.

- [ ] Era-filtered tactic lists.
- [ ] Modern battle types (`meeting`, `hastyDefence`, `urban`, etc.).
- [ ] Map all six Astral rosters to ground classes.
- [ ] Tech-gated industrial/modern/future variants.
- [ ] Support availability by branch.
- [ ] Docs and editor fields.
- [ ] Tests: tactic filtering, battle-type choice, every roster’s mapping.

### Phase 4 — Balance, scale and polish

- [ ] Tune ranges, casualties, suppression, cover and support.
- [ ] Modern/future field scale and time.
- [ ] Performance pass on battalions and support.
- [ ] Full regression and determinism audit.
- [ ] Optional small-unit firefight mode (squad/platoon) if wanted later.

---

## 7. Tests

New:

- class/role parsing and registry defaults;
- branch-to-class mapping for `scifiFederationBase`;
- modern auto-resolve role matchup;
- armour vs small arms; ATGM/tank penetration;
- suppression, pinning and recovery;
- indirect fire with/without recon;
- air sorties with/without SEAD/air superiority;
- EW and logistics modifiers;
- era-filtered tactics and battle types.

Updated:

- `src/model/battle/auto-resolve.test.ts` — era/role cases, medieval regression.
- `src/model/political/battle/*.test.ts` — suppression/cover/indirect.
- `src/model/political/military-generator.test.ts` — class mapping.
- `src/model/options/configuration-schema.test.ts` — `era`.
- `src/bridge/determinism.test.ts` — same-seed modern ground battle.

Commands per phase: `npx vitest run`, `npx tsc --noEmit`, `npx biome check --write`, regenerate
assistant context.

---

## 8. Risks and edge cases

- **Scope.** This is a family of mechanics, not one stat pass. Ship in vertical slices.
- **Backward compatibility.** Medieval maps must behave exactly as they do now; new fields are
  additive and only read when `era !== "medieval"`.
- **Content cost.** Six Astral rosters need class maps and stats; start with federation.
- **Balance.** Suppression, air and artillery can easily dominate; gate missions and ammo.
- **Performance.** More per-battalion state and support queries; keep the auto-resolve cheap.
- **UI complexity.** Support missions need a clear, limited palette; do not expose every system at
  once.
- **Determinism.** Era, support and mission choices must be part of the seed/log.

---

## 9. First slice

Do **Phase 0 plus Phase 1** for `scifiFederationBase` only:

1. Add era, ground classes and roles.
2. Map marines, garrison, armour, artillery, aviation, logistics and special operations to real
   classes.
3. Add range/penetration/armour/suppression/cover.
4. Show class, role, range and suppression in the battle screen.
5. Prove a modern armour/infantry/artillery fight feels different from the same fight with the
   current fantasy mapping.

That vertical slice answers the important question — “does a modern ground battle feel like modern
war?” — before touching all six rosters or the full support system.
