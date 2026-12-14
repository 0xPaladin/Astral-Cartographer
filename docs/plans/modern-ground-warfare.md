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
- `draft()` resolves a roster per state and `selectRosterUnitForCategory()` turns the branch into a
  faction-specific roster unit (`cel_paladin`, `crimson_corvettes`, …). `Regiment.u` keys are roster
  unit ids, and `unitOrigins`/`composition` map them back to branches. Phase 0.0 removes this from
  generation.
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
| D0 | **Rosters stop driving force generation** | New maps raise generic branch/class units; roster JSON stays as legacy content |
| D1 | **Era is explicit**, not inferred from unit stats | A map chooses medieval, industrial, modern or future rules |
| D2 | **Role and class are separate**, as in space | Role is the tactical counter; class is the unit type and stats |
| D3 | **Medieval remains the default** | Existing maps keep loading; new generation uses generic units |
| D4 | **Astral defaults to modern/future** | Its branches are already named for modern forces |
| D5 | **Extend the existing engine** | Reuse terrain, morale, formations, sieges and auto-resolve |
| D6 | **Support is off-map state** | Artillery, air, recon and EW are missions, not blocks that charge |
| D7 | **Suppression is separate from casualties** | Pinning is the defining modern fire effect; it must not be modelled as extra deaths |
| D8 | **Rosters are legacy content** | Keep the JSON, editors and resolved types; generation no longer selects from them |

### Non-goals

- Real-time 3D or exact ballistics.
- Per-bullet or per-shell simulation.
- Replacing the medieval engine.
- Deleting roster JSON, roster editors or legacy resolved roster data.
- Capturing systems or territory from a battle result.
- A full strategic air/naval war model.

---

## 4. Data model

### 4.0 Generic units (Phase 0.0)

Generation stops selecting roster units. The unit of account becomes the **branch** already defined
by `MilitaryUnit`:

- `u` keys are `MilitaryUnit.name` (`marines`, `armor`, `artillery`, `strike_wings`, …), not roster
  ids.
- A generic `UnitType` catalog supplies battle statistics for those keys. Phase 0.0 uses a baseline
  class/role table; Phase 0.1 replaces those rows with `GroundClass` stats.
- `unitOrigins` and `composition` are no longer produced for new maps. They remain readable for
  legacy maps and are not deleted.
- `state.rosterId` and `regiment.rosterId` stay on the objects for compatibility, but the generator
  ignores them.

```ts
export interface GenericUnit {
  id: string; // MilitaryUnit.name
  name: string;
  category: UnitCategory; // classic FMG class for Phase 0.0
  role?: GroundRole; // Phase 0.1
  quantity: number;
  attack: number;
  defense: number;
  charge: number;
  missile: number;
  cost: number;
  upkeep: number;
}
```

Classic FMG branches use the familiar categories: levies/melee → melee, ranged → ranged, mounted →
cavalry, machinery → artillery, naval → naval. Astral branches keep their branch keys and a baseline
category in Phase 0.0; Phase 0.1 replaces that with their real `GroundRole`, so `armor` and
`aviation` are never forced through the old roster category ladder.

`getUnitTypes()` returns the generic table plus legacy roster unit types, so an old map’s
`cel_paladin` still resolves. New maps contain only generic keys.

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
label, default role and default stats; a branch or generic unit’s `ground` block overrides them.

### 4.4 Branch mapping

- `MilitaryUnit.groundClass?: GroundClass` and `groundRole?: GroundRole` on the branches.
- `genericUnitType()` reads the branch class and role; classic branches fall back to their category.
- `selectRosterUnitForCategory()` is gone: generation raises branch units, and old maps resolve their
  roster ids through the retained `getUnitTypes()` table.
- Example Astral branch mapping:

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

The mapping is by branch, not by faction roster, so every culture uses the same generic classes.
Roster JSON may keep `groundClasses` as legacy content, but generation does not read it.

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

- `resolveArmyBattle()` passes the map/branch era and derives support from the state’s branches,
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
  - ground class/role fields for branches and generic units;
  - map battle era selector;
  - legacy roster editors stay available but do not affect new generation.

### 5.9 Content

- Add ground class/role and stats to the Astral branches.
- Map every Astral branch to a real class (no more `armor → coreMelee`).
- Add industrial/modern/future class variants by development.
- Add mission availability by branch and tech.
- Keep the medieval branch set and all roster JSON untouched.

---

## 6. Phases

### Phase 0.0 — Remove roster implementation from generation

Goal: new maps raise generic branch/class units. Roster JSON, editors and resolved roster types stay,
but military generation no longer resolves a roster or selects roster unit ids.

- [x] Add `genericUnitType()` / `genericUnitTypes()` from `MilitaryUnit` definitions, with
      `isMilitaryBranch()` to reject partial option entries.
- [x] Make `u` keys the branch names (`unit.name`), not roster unit ids.
- [x] Remove `getRoster()` and `selectRosterUnitForCategory()` from `draft()`, levy raising and
      burg/rural platoon creation.
- [x] Use `levyUnit.name` for the levy block, not a roster-resolved levy.
- [x] Make `getUnitTypes()` return generic types plus legacy roster types.
- [x] Keep `state.rosterId` / `regiment.rosterId` for compatibility; the generator ignores them.
- [x] Stop producing `unitOrigins` / `composition` for new maps; keep reading them for old maps.
- [x] Use branch icons/names for emblems and notes instead of roster units.
- [x] Audit Living World roster-based upgrade/tech selection: generic units use the branch/class
      path; legacy roster units keep the old path.
- [x] Roster content and editors stay; they become legacy/flavour, not generation input.
- [x] Tests: generic `u` keys, classic FMG branches, Astral branches, old-map fallback.

Acceptance:

- A new map has no roster-specific ids in `state.military[].u`.
- Classic FMG maps still raise levies, infantry, archers, cavalry, artillery and fleets.
- Astral maps raise branch units such as marines, armour, artillery and aviation.
- Old maps containing `cel_paladin` or another roster id still load and fight.
- Roster JSON is untouched and the roster editor still opens.

### Phase 0.1 — Foundation

Goal: era and ground class/role plumbing on top of generic units, no behaviour change for medieval.

- [x] Add `BattleEra`, `GroundRole`, `GroundClass`, `GroundUnitStats`.
- [x] Add `GROUND_CLASSES` and `groundStatsOf()`.
- [x] Add `options.map.battle.era` (default medieval; Astral modern).
- [x] Carry `era` through `BattleSession`, `Battle` and `TacticalOptions`.
- [x] Add `MilitaryUnit.groundClass` / `groundRole` and use the branch class in generic units.
- [x] Replace the Phase 0.0 baseline stats with class stats for Astral branches.
- [x] Tests: class stats, era default, generic branch mapping, medieval unchanged.

### Phase 1 — Fire, cover, suppression and armour

Goal: modern firefights feel different from medieval ones.

- [x] Direct/indirect range bands; indirect fire uses `indirectRange` and needs the side to see the target.
- [x] Modern cover layers and entrenchment.
- [x] Armour/penetration; small arms suppress but do not kill armour.
- [x] Suppression and pinned state.
- [x] Rate of fire and ammunition counts.
- [x] Tactical fire behaviour and HUD.
- [x] Auto-resolve role matchup and suppression/armour.
- [x] Tests: rifle vs armour, ATGM vs tank, suppression/recovery, cover, indirect fire, ammo, class mapping, modern auto-resolve.

### Phase 2 — Combined arms

Goal: artillery, air, recon, EW and logistics decide battles.

- [x] Artillery missions and counter-battery.
- [x] Air sorties, SEAD and air superiority.
- [x] Recon/drone spotting and ambush detection.
- [x] EW effects on command/support.
- [x] Logistics and ammunition.
- [x] Support UI and AI mission choice.
- [x] Tests: mission lifecycle, counter-battery, SEAD/air superiority, recon/ambush, EW delay, logistics.

### Phase 3 — Tactics, battle types and content

Goal: modern battles use modern vocabulary and every Astral branch is mapped.

- [x] Era-filtered tactic lists.
- [x] Modern battle types (`meeting`, `hastyDefence`, `urban`, etc.).
- [x] Map every Astral branch to a ground class and role.
- [x] Tech-gated industrial/modern/future variants.
- [x] Support availability by branch.
- [x] Docs and editor fields.
- [x] Tests: tactic filtering, battle-type choice, every branch’s mapping.

### Phase 4 — Balance, scale and polish

- [x] Tune ranges, casualties, suppression, cover and support.
- [x] Modern/future field scale and time.
- [x] Performance pass on battalions and support.
- [x] Full regression and determinism audit.
- [—] Optional small-unit firefight mode (squad/platoon), deferred until the scale is wanted.

---

## 7. Tests

New:

- generic generation: `u` keys are branch names, not roster ids;
- classic FMG branches and Astral branches generate unchanged;
- legacy maps with roster unit ids still resolve;
- class/role parsing and registry defaults;
- Astral branch-to-class mapping;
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
- `src/model/political/military-generator.test.ts` — generic `u` keys and branch/class mapping.
- `src/model/options/configuration-schema.test.ts` — `era`.
- `src/bridge/determinism.test.ts` — same-seed modern ground battle.

Commands per phase: `npx vitest run`, `npx tsc --noEmit`, `npx biome check --write`, regenerate
assistant context.

---

## 8. Risks and edge cases

- **Scope.** This is a family of mechanics, not one stat pass. Ship in vertical slices.
- **Backward compatibility.** Medieval maps must behave exactly as they do now; new fields are
  additive and only read when `era !== "medieval"`. Old maps keep roster unit ids and resolve them.
- **Roster migration.** New maps use generic branch keys; old maps keep roster ids. `getUnitTypes()`
  must resolve both, and a regenerated map should not mix the two silently.
- **Content cost.** Every Astral branch needs a class/role and stats; roster JSON stays as legacy
  content but no longer drives generation.
- **Balance.** Suppression, air and artillery can easily dominate; gate missions and ammo.
- **Performance.** More per-battalion state and support queries; keep the auto-resolve cheap.
- **UI complexity.** Support missions need a clear, limited palette; do not expose every system at
  once.
- **Determinism.** Era, support and mission choices must be part of the seed/log.

---

## 9. First slice

Do **Phase 0.0 + Phase 0.1 + Phase 1** for the Astral branch set:

1. Remove roster selection from generation; raise generic branch units.
2. Add era, ground classes and roles to the branches.
3. Map marines, garrison, armour, artillery, aviation, logistics and special operations to real
   classes.
4. Add range/penetration/armour/suppression/cover.
5. Show class, role, range and suppression in the battle screen.
6. Prove a modern armour/infantry/artillery fight feels different from the same fight with the
   current fantasy mapping.

That vertical slice answers the important question — “does a modern ground battle feel like modern
war?” — before touching other eras or the full support system. It also proves that generic branch
units can carry the whole model without rosters.
