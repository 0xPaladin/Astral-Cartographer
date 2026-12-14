# Plan — Space Battles in the Watched Battle Simulator

Updated: 2026-12-09. **Status: Phases 0-3 shipped.**

Companions: [battles.md](../domain/battles.md) (engine and adapter), [Battle-Simulator.md](../wiki/Battle-Simulator.md)
(user guide), [battle-tactical-integration.md](battle-tactical-integration.md) (the port this builds on),
[data-model.md](../architecture/data-model.md) (battle records).

---

## 1. Goal

A map author on an Astral map can attack a foreign fleet and choose **how the space battle is fought**,
then watch it run on the tactical screen.

Two doctrines ship:

- **Line of Battle** — capital ships close to broadside range; shields hold, boarding parties decide.
- **Missile Duel** — fleets hold the range; salvo timing, point defence and heat decide.

The choice is remembered per map and can be overridden per battle. Both run on the existing tactical
engine, in a 2D plane, with a cinematic tone. The outcome still writes back to regiments and a
battlefield marker, exactly as a land battle does today.

### What exists today

- The auto-resolve model is Lanchester (`src/model/battle/battle.ts`).
- The watched model is the tactical engine (`src/model/political/battle/`), driven by
  `src/model/battle/tactical/adapter.ts` and shown by
  `src/controllers/political/battle/tactical-battle.ts`.
- `BattleRules` already defines `naval`, `air`, `siege`, `ambush`, `landing` and `bombardment`
  phases, postures and commands (`battle-rules.ts`), but `defineBattleType()` only ever returns
  `"field"` or `"siege"`. The richer types are written and unused.
- Astral battles currently reuse a flat `sky` field and the `field` type
  (`src/model/battle/tactical/type.ts`). Scifi rosters map ships onto the six land categories, so a
  cruiser is `artillery` and a carrier is a `monster`.

This plan adds a **space theatre** and two **space battle types**, then wires the author choice
through the existing battle screen and tactical screen.

---

## 2. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | Space is a **theatre**, not a separate engine | Reuses movement, morale, formations, orders, step-back and reports |
| D2 | The author chooses a **doctrine**, not a battle type | Doctrine is the user-facing idea; `BattleType` is an implementation detail |
| D3 | Per-map default **and** per-battle override | The map author's taste persists; a single battle can still differ |
| D4 | Launch with **Line of Battle** and **Missile Duel** | One reuses the naval shape; one proves a distinct space feel |
| D5 | Cinematic by default | Shields regenerate, ships flare and explode, no delta-v or orbital mechanics |
| D6 | **2D battle plane only** | The renderer and engine are 2D; altitude is not worth the cost |
| D7 | Outcome is **regiments + battlefield marker only** | No system capture, no lane control, no new map state |
| D8 | Auto-resolve stays **doctrine-neutral** in v1 | The watched battle is the battle that happened; auto is the fast estimate |
| D9 | Space units are **abstract blocks** | The engine counts blocks, not hulls or crew; the UI says "ships" / "crews" |
| D10 | Additive options only; no save migration | `parseSections` fills a new `options.map.battle` from defaults |

### Non-goals

- 3D movement, orbital mechanics, vector thrust, fuel or ammunition tracking.
- Capturing star systems, stations or lanes from a battle result.
- New strategic AI that chooses a doctrine.
- A third doctrine in this pass (Orbital Assault, Strike Craft, Admiral's Plot stay on the shelf).
- Changing the Lanchester model for auto-resolve.

---

## 3. Doctrines

`SpaceDoctrine = "line" | "missile"`.

| Doctrine | Battle type | What the author sees | Feel |
|---|---|---|---|
| Line of Battle | `void` | Two walls of capitals close; broadsides, shield flares, boarding | Age of sail in space |
| Missile Duel | `missile` | Fleets hold range; salvos arrive in waves; point defence and heat | Cinematic hard SF |

### 3.1 Line of Battle

- **Phases** (both sides): `shelling → boarding → chase → withdrawal`, plus `surrendering`.
- **Postures**: `apart: shelling`, `close: boarding`, `chase: chase`, `run: withdrawal`.
- **Commands**: `hold/skirmish → shelling`, `attack → boarding`, `defend → shelling`,
  `pursue → chase`, `retreat → withdrawal`, `surrender → surrendering`.
- **Closing**: ranged ships hold and fire; melee/assault ships close and board. Boarding ignores
  shields.
- **Tactics**: line, column, wedge, envelopment, refused flank, feigned retreat. Land-only tactics
  (`wagenburg`, `garrison`, `crossing`, `ambuscade*`) are filtered out.

### 3.2 Missile Duel

- **Phases** (both sides): `shelling → bombardment → chase → withdrawal`, plus `surrendering`.
- **Postures**: `apart: shelling`, `close: bombardment`, `chase: chase`, `run: withdrawal`.
- **Commands**: `hold/skirmish → shelling`, `attack/defend → bombardment`, `pursue → chase`,
  `retreat → withdrawal`, `surrender → surrendering`.
- **Closing**: no boarding. Every ship stands off and fires.
- **Salvo**: each ship has a reload in ticks. A salvo fires when ready, then the reload runs.
- **Heat**: firing adds heat; a ship at full heat cannot fire until it cools.
- **Point defence**: the target's `pointDefence` cuts missile damage.
- **Closing speed**: a high closing vector multiplies damage; a stern chase cuts it.
- **Assault ships** screen instead of boarding: they add point defence and short-range fire.
- **Tactics**: line, column, refused flank, defensive line.

---

## 4. Architecture

```
battle-screen.ts
  ├─ picks theatre from options.map.astral
  ├─ picks doctrine (map default + per-battle override)
  └─ Watch → TacticalBattle.open(session, { theatre, doctrine })
                         │
                         ▼
              adapter.toTacticalSetup
                ├─ type: void | missile
                ├─ field: Battlefields.createSpace()
                ├─ populationScale: SPACE_POPULATION_SCALE
                └─ units: toBattleUnits(..., { space: true })
                         │
                         ▼
              Battles.create / plan / tick
                ├─ BattleRules: void | missile
                ├─ SpaceCombat: shields, PD, salvo, heat
                └─ renderers/battle: backdrop, ships, shields
                         │
                         ▼
              finalizeBattle → losses to regiments + battlefield marker
```

Ownership:

| Layer | Owner | Path |
|---|---|---|
| Doctrine data and picker copy | fork | `src/data/battle-options.ts` |
| Space rules | fork | `src/model/political/battle/battle-rules.ts`, `space.ts` |
| Space field and scale | fork | `battlefield.ts`, `battle-scale.ts` |
| Adapter and unit mapping | fork | `src/model/battle/tactical/` |
| Tactical screen | fork | `src/controllers/political/battle/tactical-battle.ts` |
| Battle dialog | fork | `src/controllers/political/military/battle-screen.ts` |
| Space renderer | fork | `src/renderers/battle/` |
| Outcome contract | fork | `src/model/battle/battle.ts`, `events.ts` |

---

## 5. Data model

### 5.1 Battle runtime

`BattleTheatre` and `SpaceDoctrine` live in `src/data/battle-options.ts` with the doctrine copy,
so the model, adapter and controller share one definition:

```ts
export type BattleTheatre = "ground" | "sea" | "space";
export type SpaceDoctrine = "line" | "missile";
```

Add to `Battle` and `BattleSetup` (`src/model/political/battle/battle.ts`):

```ts
interface Battle {
  theatre: BattleTheatre;
  doctrine: SpaceDoctrine | null;
  // ...existing
}
```

`create()` defaults `theatre: setup.theatre ?? "ground"` and `doctrine: setup.doctrine ?? null`.
Battles stay runtime-only: neither field is saved.

Add to `BattleSession` (`src/model/battle/battle.ts`):

```ts
theatre?: "ground" | "space";
```

`initBattleSession` accepts it and copies it through. The watched and auto paths share one session.

### 5.2 Unit stats

Add an optional block to `UnitType` (`src/data/roster-content.ts`):

```ts
export interface SpaceUnitStats {
  role?: "fighter" | "corvette" | "capital" | "carrier" | "support" | "assault";
  shield?: number;       // 0..0.9, initial shield
  shieldRegen?: number;  // per tick, after a quiet delay
  pointDefence?: number; // 0..0.8
  salvo?: number;        // ticks between salvos; 0 = continuous fire
  heat?: number;         // 0..1 added per shot
}

interface UnitType {
  space?: SpaceUnitStats;
  // ...existing
}
```

The roster compiler (`UNIT_KEYS` in `roster-content.ts`) accepts `space` and validates the ranges.
Existing rosters need no edit: `spaceStatsOf(unit)` in `mapping.ts` derives defaults from the land
stats.

| Field | Fallback |
|---|---|
| `role` | `melee → assault`, `ranged → escort`, `cavalry → corvette`, `artillery → capital`, `monster → carrier`, `spellcaster → support` |
| `shield` | `clamp(ward * 2.5 + defense / 500, 0, 0.6)` |
| `shieldRegen` | `0.02` for capitals and carriers, `0.04` for escorts |
| `pointDefence` | `clamp(missile / 60, 0, 0.6)` |
| `salvo` | `8` capital, `5` carrier, `3` corvette, `0` fighter/escort |
| `heat` | `0.18` capital, `0.12` carrier, `0.08` others |

`BattleUnit` (`src/model/political/battle/battle-unit.ts`) carries the tactical copy:

```ts
interface BattleUnit {
  spaceRole?: SpaceUnitStats["role"];
  shield?: number;
  shieldRegen?: number;
  pointDefence?: number;
  salvo?: number;
  heat?: number;
  // ...existing
}
```

`SpaceRole` maps to the tactical `BattleUnit.type`:

| Role | Tactical kind | Speed (field units/tick) |
|---|---|---|
| fighter | mounted | 8 |
| corvette | mounted | 5 |
| capital | machinery | 2.5 |
| carrier | machinery | 2 |
| support | ranged | 3.5 |
| assault | melee | 4 |

### 5.3 Battlefield

Extend `Battlefield` (`battlefield.ts`):

```ts
open: "sea" | "sky" | "space" | null;
seed?: number;                 // deterministic starfield
scale: { unit: "m" | "km"; metresPerUnit: number };
```

`createEmpty()` defaults `scale: { unit: "m", metresPerUnit: 1 }`. Add:

```ts
createSpace(seed = 0): Battlefield {
  const field = this.createEmpty("space");
  field.seed = seed;
  field.scale = { unit: "km", metresPerUnit: 100_000 }; // 1 field unit = 100 km
  return field;
}
```

No terrain arrays are filled: open space has no walls, water, woods or works. `field.open` already
short-circuits the ground code; adding `"space"` is the compile-time guard that finds every
`open === "sea"` / `open === "sky"` comparison.

### 5.4 Options

Add to `mapSchema` (`src/model/options/options-schema.ts`) and the default map options:

```ts
battle: z.strictObject({
  spaceDoctrine: z.enum(["line", "missile"]).default("line")
});
```

`Options.applyLoaded` builds the map from defaults with `parseSections`, so an older `.map` without
`battle` gets the default. No `auto-update.ts` entry is needed.

`options.map.battle.spaceDoctrine` is the per-map default. The picker writes it when the author leaves
"Remember for this map" checked.

---

## 6. Engine changes

### 6.1 `battle-rules.ts`

- Extend `BattleType` with `"void" | "missile"` and `BATTLE_TYPES`.
- Add `PHASES`, `POSTURES` and `COMMANDS` entries as in §3.
- Reuse the existing phase names (`shelling`, `boarding`, `bombardment`, `chase`, `withdrawal`) so
  `PHASE_COMMAND`, `getStance` and `isBeaten` keep working unchanged.
- Add helpers:

```ts
isSpace(type: BattleType): boolean;        // void | missile
allowsBoarding(type: BattleType): boolean; // true for void/naval; false for missile
```

- `isOpen()` includes `void` and `missile`.
- `getName()`: `Battle at X` for both; the doctrine is shown separately.
- `getTypeName()`: `line battle` / `missile duel`.

### 6.2 `battalion.ts`

- `getKind(type, range, open, battleType)`:
  - space types return `KINDS[type] ?? "melee"` instead of forcing `"melee"`.
  - sea/sky keep today's behaviour.
- `closes()`:
  - melee closes when `BattleRules.allowsBoarding(battle.type)`.
  - ranged ships never close in `missile`.
- `decide()`:
  - `boarding` becomes `Boolean(field.open) && bold && battalion.kind === "melee" &&
    BattleRules.allowsBoarding(battle.type)`.
  - before a shot, `SpaceCombat.canFire(battle, battalion)`; a ship reloading or overheated holds
    its place instead of firing.
- `getTasks()`: no `fortify` in space (works are already skipped when `field.open`).

### 6.3 `battle.ts`

- `create()` copies `theatre`/`doctrine`.
- `addBattalions()`:
  - space speed is already in field units per tick: `speed: battle.theatre === "space" ? unit.speed :
    BattleScale.toMetresPerTick(unit.speed)`.
  - initialise `shields`, `shieldRegen`, `pointDefence`, `salvo`, `reload`, `heat` from the unit.
- `fight()`:
  - after the existing power calculation, apply `SpaceCombat.getFireControl()` (closing speed,
    phase, boarding immunity).
  - before hull damage, `SpaceCombat.soak()` splits damage into shield and hull. Boarding
    (`kind === "melee"` and adjacent) bypasses shields.
  - a shield hit still sets `battalion.hit`, `battalion.shieldHit`, `battle.lastLoss` and a small
    morale shake, so a shielded exchange is not read as a lull.
  - log shield, salvo and overheat events.
- `tick()`: call `SpaceCombat.tick(battle)` once per tick to regenerate shields, cool heat and
  advance reloads.
- `getBattalionSize()`: no change; `toTacticalSetup` passes `populationScale = 10` for space so a
  battalion is 1–30 ships.
- Add `shields`, `shieldMax`, `shieldRegen`, `shieldHit`, `pointDefence`, `salvo`, `reload` and
  `heat` to `Battalion`.
- Extend `LogEvent` with `"salvo" | "shield" | "overheat"`.

### 6.4 New `space.ts`

`src/model/political/battle/space.ts` exports `SpaceCombat`, with pure helpers and one singleton:

```ts
const SHIELD_SHARE = 0.65;   // share of a blow a full shield absorbs
const SHIELD_DELAY = 20;     // ticks without a hit before regen
const PD_SHARE = 0.5;        // share of missile damage point defence may cut
const COOL_RATE = 0.02;      // heat shed per tick
const MAX_CLOSING = 8;       // field units/tick that give the full closing bonus

SpaceCombat.init(battle, battalion, unit);
SpaceCombat.canFire(battle, battalion): boolean;
SpaceCombat.didFire(battle, battalion): void;
SpaceCombat.soak(battle, battalion, blows): number; // hull damage after PD and shields
SpaceCombat.getFireControl(battle, striker, target): number;
SpaceCombat.tick(battle): void;
```

The module is deterministic and has no DOM access.

### 6.5 `mapping.ts` and `adapter.ts`

- `toBattleUnit(type, { space, doctrine })` uses `spaceStatsOf` and the role table above. In
  `missile`, an `assault` unit becomes `type: "ranged"` with a short range and extra point defence
  instead of a boarder.
- `toBattleUnits(types, ids, { space, doctrine })` passes both through.
- `TacticalOptions` gains `theatre?: BattleTheatre` and `doctrine?: SpaceDoctrine`; `astral` stays as
  an alias for `theatre: "space"` for one release.
- `SPACE_POPULATION_SCALE = 10` lives with the adapter; with `Battles.getBattalionSize`, it keeps a
  space battalion at 1–30 ships instead of the land scale's hundreds.
- `toTacticalSetup()`:
  - `space = options.theatre === "space" || options.astral`
  - `type = options.type ?? (space ? defineSpaceType(options.doctrine) : defineBattleType(...))`
  - `field = options.field ?? (space ? Battlefields.createSpace(options.seed) : createField(...))`
  - `populationScale = options.populationScale ?? (space ? SPACE_POPULATION_SCALE : 1000)`
  - `theatre` and `doctrine` are copied into the setup.

`defineSpaceType` lives in `src/model/battle/tactical/type.ts`:

```ts
export function defineSpaceType(doctrine: SpaceDoctrine = DEFAULT_SPACE_DOCTRINE): BattleType {
  return doctrine === "missile" ? "missile" : "void";
}
```

---

## 7. Renderers

### 7.1 Backdrop

- `PAPERS.space = "#050811"` in `draw-battle-scene.ts`.
- `drawField()` draws a deterministic starfield from `field.seed` into `#battleTerrain` when
  `field.open === "space"`, then returns before the ground code.
- A faint nebula band is optional; stars are enough for v1.
- `drawLight()` returns early for space: no sun, no weather tint, no mud or frost.
- `draw-battle-overlay.ts` hides the clock and North arrow in space and draws the scale bar in km
  using `field.scale`.

### 7.2 Ships

Add `src/renderers/battle/draw-battle-space.ts`:

```ts
BattleSpaceView.getBackdropMarkup(field, seed): string;
BattleSpaceView.getBattalionMarkup(battalion, sideColor, darkColor): string;
BattleSpaceView.getShieldMarkup(battalion): string;
BattleSpaceView.getHeatMarkup(battalion): string;
```

- `drawBattalions()` branches on `battle.theatre === "space"`:
  - a chevron/dart hull instead of a rectangular block;
  - a shield ring whose opacity and radius follow `battalion.shields`;
  - a small heat bar when `battalion.heat > 0.5`;
  - the existing health line, flags and selection halo stay.
- `battleMissiles` already draws shots; missile-doctrine salvos use the same layer with a thicker
  trail. A shield hit flashes the ring.
- `getBattalionTip()` says "Shields", "Heat" and "Reload" instead of terrain lines.

### 7.3 Look

In `tactical-battle.ts`, the space look starts from:

```ts
const LOOK_SPACE = {
  ...DEFAULT_BATTLE_OPTIONS.rendering,
  relief: "none",
  woods: false,
  props: false,
  light: false,
  weather: false,
  flags: false
};
```

The land look is unchanged.

---

## 8. Battle screen and tactical screen

### 8.1 Battle screen

`src/controllers/political/military/battle-screen.ts`:

- `ActiveBattle` gains `theatre` and `doctrine`.
- `open()`:
  - `const theatre = options.map.astral ? "space" : "ground"`
  - `const doctrine = options.map.battle.spaceDoctrine`
  - space modifiers: `walls: 0`, `attackerCrossedRiver: false`, `defenderEncamped: false`,
    `defenderAmbushed: false`, `assault: false`.
  - space name: `Battle at <system>`; no "Siege of".
- `renderDialog()` inserts a **Doctrine** row above the modifiers when `theatre === "space"`:
  - two cards with the labels and one-line blurbs from `SPACE_DOCTRINES`;
  - a "Remember for this map" checkbox, on by default;
  - changing the card updates `activeBattle.doctrine`; if the checkbox is on, writes
    `options.map.battle.spaceDoctrine`.
  - land modifiers stay hidden in space.
- `watchBattle()` passes `theatre` and `doctrine` to `TacticalBattle.open` instead of `astral`.
- `applyResults()`:
  - marker stays `type: "battlefields"` so the Markers overview and filters do not change;
  - space icon is `Icons.glyph("💥")` (or a ship glyph if one exists);
  - narrative uses "crews", "ships" and "squadrons" instead of "men", and "Battle at" instead of
    "Siege of";
  - `applyEntryResults()` note uses the same wording.
- `disablePreBattleControls()` disables land modifier buttons; in space only the doctrine cards stay
  live.

### 8.2 Tactical screen

`src/controllers/political/battle/tactical-battle.ts`:

- `LOOK` is chosen by `current.theatre`.
- The pre-battle "Field" card is hidden for space; show a read-only "Doctrine" line and the
  engagement scale ("1 unit = 100 km").
- The hour/weather controls are hidden for space.
- `TASKS` hides `fortify` for space.
- `sideBlock()` shows doctrine and, for `missile`, the average heat/reload state.
- The log displays `salvo`, `shield` and `overheat` events.
- The title uses `Battles.getName`; both space types read "Battle at X".

### 8.3 UI copy

`src/data/battle-options.ts`:

```ts
export const SPACE_DOCTRINES = [
  {
    id: "line",
    label: "Line of Battle",
    blurb: "Capital ships close to broadside range. Shields hold, boarding parties decide.",
    type: "void"
  },
  {
    id: "missile",
    label: "Missile Duel",
    blurb: "Fleets hold the range. Salvo timing, point defence and heat decide.",
    type: "missile"
  }
] as const;

export const DEFAULT_SPACE_DOCTRINE: SpaceDoctrine = "line";
```

---

## 9. Outcome and reports

The contract does not change:

- `applyTacticalResult()` writes tactical losses into the session's `ArmyUnit[]`.
- `finalizeBattle()` produces the same `BattleOutcome` / `BattleSummary`.
- `battle-screen.applyResults()` writes losses to regiments, moves the winner, and adds the marker.

Space differences are labels only:

| Land | Space |
|---|---|
| men | crews / ships |
| casualties | losses |
| Siege of X | Battle at X |
| ⚔️ | 💥 |

No system, station, lane or route is captured. `pack.states`, `pack.burgs` and `pack.routes` are
untouched by a space battle result beyond the regiments and the marker.

Auto-resolve stays the Lanchester model with no doctrine modifiers. If the author wants the
doctrine's feel, they watch the battle.

---

## 10. Phases

### Phase 0 — Foundation

Goal: an Astral battle can open in a space theatre, both doctrines are selectable, and the author's
choice is remembered. Both use their basic phase set; the depth comes in Phases 1 and 2.

- [x] Add `BattleTheatre` / `SpaceDoctrine` types and `SPACE_DOCTRINES`.
- [x] Add `options.map.battle.spaceDoctrine` to the schema and defaults.
- [x] Add `"space"` to `Battlefield.open`, `scale`, `seed` and `Battlefields.createSpace`.
- [x] Add `void` and `missile` to `BattleType`, `BATTLE_TYPES`, `PHASES`, `POSTURES`, `COMMANDS`.
- [x] Add `isSpace` / `allowsBoarding`; teach `battalion.ts` the space kind and boarding rules.
- [x] Add a minimal `SpaceCombat`: `canFire` returns true, `soak` passes damage through, `tick` is
      empty. The hooks exist; Phase 1 and 2 fill them.
- [x] Audit `Generals`, `Movement`, `Works` and `Sight` for land-only `type ===` branches; guard each
      with `BattleRules.isSpace` or an open-field test.
- [x] Add `theatre`/`doctrine` to `Battle`, `BattleSetup`, `TacticalOptions` and `toTacticalSetup`.
- [x] Add `defineSpaceType`; keep `defineBattleType` ground-only.
- [x] Pass `theatre`/`doctrine` from `battle-screen`; add the doctrine cards and map default.
- [x] Add the starfield paper, space look, scale bar and the ship-glyph branch.
- [x] Hide hour, weather, land modifiers and `fortify` in space.
- [x] Add the space marker icon and narrative wording.
- [x] Tests: both types in `PHASES`/`POSTURES`/`COMMANDS`; space field and adapter; ground path
      unchanged.
- [x] Update `docs/domain/battles.md` and `docs/wiki/Battle-Simulator.md`.

Acceptance:

- On an Astral map, attacking a foreign fleet shows **Line of Battle** and **Missile Duel**.
- Both open a starfield with ship marks, no terrain, no weather and no walls; both reach a result.
- The choice persists across battles on the same map and can be changed per battle.
- A ground map is byte-for-byte unchanged in behaviour.

#### Phase 0 completion record (shipped)

- `BattleTheatre`, `SpaceDoctrine`, `SPACE_DOCTRINES`, `DEFAULT_SPACE_DOCTRINE` and
  `SPACE_POPULATION_SCALE` are in `src/data/battle-options.ts`.
- `options.map.battle.spaceDoctrine` is in the schema and defaults, and survives `Regenerate` via
  `Options.generate`'s previous-map copy.
- `Battlefield` now carries `open: "space"`, `scale: FieldScale` and a seeded `createSpace()`.
- `void` and `missile` are full `BattleType`s with phases, postures and commands; `isSpace`,
  `isOpen` and `allowsBoarding` gate them.
- `Battle`/`BattleSetup` carry `theatre`/`doctrine`; `BattleSession` carries `theatre`; the adapter
  chooses `void`/`missile`, the space field and `populationScale: 10`.
- `mapping.ts` maps roster categories to space roles, speeds and optional shield/PD/salvo/heat
  stats; a missile duel turns assault ships into short-range screens.
- The battle dialog has two doctrine cards and **Remember for this map**; the tactical screen
  hides hour/weather/fortify and draws a starfield, dart hulls, a km scale bar and the existing
  record/report path.
- `SpaceCombat` is a transparent hook: `canFire`, `soak` and `tick` are no-ops until Phase 1/2.
- Verification: `npx vitest run` (394 files, 4,941 tests), `npx tsc --noEmit`, `npm run lint` and
  `npm run build` pass.

### Phase 1 — Line of Battle

Goal: Line of Battle plays differently from a land battle.

The shield half of this phase shipped with Phase 2, because the missile duel's acceptance depends on
shields collapsing before hull loss.

- [x] Add `SpaceCombat` shields and the `fight()` soak hook.
- [x] Add `shields`/`shieldRegen` to `Battalion` and `BattleUnit`; render shield rings.
- [x] Filter land-only tactics for space; add the line/column/wedge set.
- [x] Add `SPACE_MATCHUP` to `roster-content.ts`, keyed by `spaceRole` (defaults to 1).
- [x] Tests: capitals fire at range; assault ships board; sea boarding still works.

Acceptance:

- Capital ships hold the line and fire; assault ships close and board.
- Shields flare, deplete and regenerate; boarding bypasses them.
- A Line of Battle reaches the existing result contract and writes losses + marker.

#### Phase 1 completion record (shipped)

- `Generals.getSpaceTactics` returns only the fleet sets: `lines`, `column`, `wedge`,
  `envelopment`, `feignedRetreat`, `defensiveLine` and `refusedFlanks` for Line of Battle;
  `lines`, `column`, `defensiveLine` and `refusedFlanks` for Missile Duel. `wagenburg`, `crossing`,
  `ambuscade*`, `garrison`, `ring` and the other land-only tactics are never offered.
- `rateSpaceTactics` scores the fleet sets, so `getTactics`, `getChoices`, `chooseTactic` and the
  pre-battle tactic picker all use the space list.
- `SPACE_MATCHUP` (`roster-content.ts`) keys by `spaceRole`; `Battles.getMatchup` uses it when the
  theatre is space and both units have a role, falling back to the land `MATCHUP`.
- `Battalions.closes` and the space boarding rule let assault ships board in a line battle while
  capitals stand off; the sea boarding path is unchanged.
- Tests cover the tactic lists, capital/assault closing, sea boarding and the matchup table.
- Verification: `npx vitest run` (394 files, 4,950 tests), `npx tsc --noEmit`, `npm run lint` and
  `npm run build` pass.

### Phase 2 — Missile Duel

Goal: Missile Duel has its own rhythm.

- [x] Add salvo reload, heat and point defence to `SpaceCombat`.
- [x] Add closing-speed fire control.
- [x] Teach `battalion.ts` to hold fire while reloading or overheated.
- [x] Add heat bars, shield-hit flashes and log events.
- [x] Tests: no boarding; salvo cooldown; PD cuts damage; heat silences; deterministic result.

Acceptance:

- Ships stand off and fire in waves; a ship at full heat stops firing until it cools.
- Point defence visibly cuts incoming salvos; shields collapse before hull loss.
- The battle ends through morale/withdrawal like any other, and the same result contract applies.

#### Phase 2 completion record (shipped)

- `Battalion` now carries `space`, `shields`, `shieldMax`, `shieldRegen`, `shieldHit`,
  `pointDefence`, `salvo`, `reload`, `heat` and `heatRate`; `addBattalions` fills them from the
  `BattleUnit` space stats.
- `SpaceCombat` implements:
  - shields that absorb 65% of a blow while up, drain 5% per hit and regenerate after 20 quiet
    ticks;
  - point defence, cutting up to 40% of a missile blow;
  - salvo reload, heat build-up and cooling; `canFire` holds fire while reloading or at full heat;
  - closing-speed fire control (±25% for a head-on pass or stern chase).
- `Battles.fight` now applies fire control, shield/PD soak, `didFire` (salvo/heat) and the
  `salvo`/`shield`/`overheat` log events. Boarding bypasses shields (`SpaceCombat.soak`).
- The space renderer draws a shield bubble that flashes on a hit and a heat bar that fills with
  `heat`; the battalion tooltip shows shields, heat and reload.
- Tests cover shield soak and drain, PD, boarding bypass, salvo cooldown, heat silencing, closing
  speed and the ground path.
- Verification: `npx vitest run` (394 files, 4,946 tests), `npx tsc --noEmit`, `npm run lint` and
  `npm run build` pass.

### Phase 3 — Content and polish

- [x] Add explicit `space` blocks to the six Astral rosters (`scifi_*`, `verse_*`); the fallback
      keeps every other roster working.
- [x] Balance the constants against a real Astral map; record the numbers in `space.ts`.
- [x] Add the "Remember for this map" default to the docs.
- [x] Update `docs/architecture/data-model.md` (runtime battle fields, options).
- [x] Update `battle-tactical-integration.md` §"Sector-scale battles" to point at this plan.
- [ ] Add an Astral screenshot or two to the wiki page if the docs team wants one.

#### Phase 3 completion record (shipped)

- All six Astral rosters (`scifi_federation`, `scifi_imperial`, `verse_celestial`,
  `verse_hegemony`, `verse_technocrat`, `verse_xothian`) now carry explicit `space` blocks on every
  unit: role, shield, shield regeneration, point defence, salvo and heat. The fallback in
  `mapping.ts` still covers any other roster.
  - Assault ships: boarding marines, hoplites, archons, shock troops, boarding pods and levies.
  - Corvettes: strike corvettes, torpedo gunboats, storm-corsairs and void raiders.
  - Capitals: cruisers, battlecruisers, superdreadnoughts, battle hulks and leviathans.
  - Carriers: the Concord bastion and the Huijhoh leviathan.
  - Support: guard cohorts, astrogators, shipminds, hierophants, savant cores and sentries.
  - Fighters: the Haven Sentinel drones.
- Tuning notes are recorded at the top of `src/model/political/battle/space.ts`: capital shields
  0.4-0.58, escorts 0.1-0.3, point defence 0.2-0.42, salvoes 3/5/8-9, heat 0.06-0.2. A capital
  overheats after about five salvoes; a full shield lasts about twenty hits.
- The plan, domain note, wiki pages and data model now describe the doctrine choice, the default
  **Line of Battle**, the space stats and the space tactics/matchup.
- Verification: `npx vitest run` (394 files, 4,953 tests), `npx tsc --noEmit`, `npm run lint` and
  `npm run build` pass.

### Phase 3b — Ship classes (first pass, shipped)

Goal: give space its own unit-type ladder without changing the six-role counter table.

- [x] Add `SpaceClass` and `SPACE_CLASSES` (`src/data/space-classes.ts`): fighter, corvette,
      frigate, destroyer, cruiser, carrier, battleship, dreadnought, support.
- [x] Extend `SpaceUnitStats` with `class`, `attack`, `defence`, `speed` and `range`; the class
      supplies the defaults and the roster overrides them.
- [x] Map `scifiFederationBase` across the whole ladder, exposed as `spaceClasses` in the roster.
- [x] Raise the ladder from nine fleet branches: strike wings, corvette/frigate/destroyer/cruiser
      squadrons, carrier groups, capital ships, void fleets and survey.
- [x] Carry `spaceClass` into the tactical `BattleUnit` and `Battalion`; badge it in the battle
      roster and show it in the battalion tooltip.
- [x] Make auto-resolve read class attack, defence, speed, range, shields, point defence, salvo and
      heat through `spaceUnitPower`.
- [x] Tests: class stats/overrides, the federation class map, the raised branch ladder, and
      class-aware auto power.

Other Astral rosters keep their role-derived stats until they are mapped across the ladder. The
class is stats only: `SPACE_MATCHUP` still keys by role, so a frigate and a destroyer can share a
counter row while differing in hull, speed, range and cost.

### Phase 3c — P0 hardening (shipped)

Goal: make the theatre and drafting rules match the fleets and armies the game actually fields.

- [x] Add `UnitType.domain` (`ground`, `space`, `dual`); a ship class implies `space`, and the
      legacy fallback is `dual`. `scifiFederationBase` marks its ships `space`, its marines `dual`
      and its garrison/guard units `ground`.
- [x] Filter battle units by domain; held-out blocks are restored to the regiment after the battle.
- [x] Derive the theatre from the engaged forces (`Regiment.n`): a fleet makes it space, two armies
      fight on the ground.
- [x] `Formation Inspector ▸ Engage` lists only same-echelon targets; reinforcements filter by
      theatre and domain.
- [x] Living World uses the same theatre and domain rules, and clears ground-only modifiers in
      space.
- [x] Space orders use `spaceRole`; the session doctrine is a role modifier in the quick estimate.
- [x] Label auto-resolve in the battle dialog as a six-round estimate.

The remaining P1 work is the space scale/round retune, support/carrier fleet abilities and the
deferred class-based counters.

### Phase 3d — P1 space feel (shipped)

Goal: make the watched battle read as a fleet action, not a land battle with ship icons.

- [x] Size the space field from the actual battalion size with a minimum front (`SPACE_MIN_FRONT`),
      instead of forcing the 300-man reference. A 13-battalion fleet now fights on a ~250-unit field
      rather than a ~1,360-unit one, so first contact is much sooner.
- [x] Keep small ship marks visible with a field-relative minimum mark width.
- [x] Give space its own stand-off distances (`SPACE_EVADE`/`SPACE_LEASH`) and a lower
      `SPACE_MORALE_LOSS`, so a two- or three-ship battalion is not routed by one hull loss.
- [x] Give carriers and support ships fleet effects: a nearby carrier/support screens friends with
      point defence, a support/carrier repairs nearby shields, and a nearby carrier gives fighters
      and corvettes a strike bonus.
- [x] Fix the heat model: salvo ships cool only once reloaded, so a capital overheats after about
      six salvoes as documented.
- [x] Reduce the shield-hit morale shake so an intact shielded fleet does not rout from absorbed
      hits alone; update the shield/heat comments.
- [x] Give space a higher kill rate (`SPACE_KILL_RATE`), so a two- or three-ship battalion takes
      casualties inside a normal battle rather than after a hundred rounds.
- [x] Do not apply the ground `heal` power to space hull counts; carriers and support ships repair
      shields, so a ship that was lost does not reappear in the roster.

Remaining P1 content: map the other five rosters across the class ladder and add more carrier
strike-craft behaviour if the first pass feels too abstract.

### Phase 3e — P2 presentation and coverage (shipped)

- [x] The battle roster shows each ship's class, role, shields, point defence, salvo and heat.
- [x] The battalion tooltip adds role, point defence and salvo.
- [x] The doctrine bar says that odds and auto-resolve include doctrine and class stats; auto-resolve
      remains a labelled six-round estimate.
- [x] Tests assert a real result and casualties in both doctrines, class shields/PD in auto power,
      doctrine in the quick estimate, reinforcement theatre filtering and a one-ship fleet.

### Phase 4 — Deferred

- Space modifiers for auto-resolve (doctrine-neutral today).
- Asteroid, debris and nebula cover.
- Orbital Assault, Strike Craft and Admiral's Plot doctrines.
- Per-battle doctrine changes inside the tactical screen (today it is chosen before opening).

---

## 11. Tests

New:

- `src/model/battle/tactical/space.test.ts`
  - doctrine → type; `createSpace` open/scale/seed;
  - `toTacticalSetup` space population scale, units and field;
  - ground setup is unchanged.
- `src/model/political/battle/space.test.ts`
  - `PHASES` / `POSTURES` / `COMMANDS` for `void` and `missile`;
  - `isOpen`, `allowsBoarding`, `isSpace`;
  - shield soak and regen; PD; salvo reload; heat;
  - a line battle produces a result; a missile battle never boards;
  - same seed → same result.
- `src/renderers/battle/draw-battle-space.test.ts`
  - starfield is deterministic for a seed;
  - shield/heat markup appears only when the state says so.

Updated:

- `src/model/battle/tactical/adapter.test.ts` — astral/space path.
- `src/model/political/battle/battle.test.ts` — new type exhaustiveness through helpers.
- `src/model/options` tests — default `spaceDoctrine`.

Commands:

- `npm run test`
- `npm run lint`
- `npm run build`

Do not run Playwright for this change unless asked; the manual flow below covers the UI.

Manual:

1. `npm run dev`, open an Astral map.
2. Select a fleet, attack a foreign fleet, confirm the doctrine cards.
3. Watch both doctrines on the same map; confirm the per-map default survives a second battle.
4. Apply a result; confirm regiment losses and a `battlefields` marker with space wording.
5. Repeat one battle on a ground map; confirm no doctrine row and no space look.

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| `field.open` comparisons assume `sea`/`sky` | The union change is compile-checked; grep `open ===` and add tests for paper, movement and light |
| `getKind(open)` forces melee for every open field | Gate the new behaviour on `BattleRules.isSpace`; add a sea regression test |
| Boarding logic catches capital ships | Restrict boarding to `kind === "melee"` and `allowsBoarding` |
| Scifi rosters lack space stats | `spaceStatsOf` fallback; explicit blocks are content polish |
| Auto-resolve and watched play diverge | Accepted by D8; docs say so |
| Space lighting reuses land assumptions | Early return in `drawLight`, hide the clock and weather |
| A space battle on a non-Astral scifi map is missed | Detect `options.map.astral` in v1; Phase 4 can detect fleet-vs-fleet by `ASTRAL_FLEET_UNIT_NAMES` |
| Save compatibility | Options are additive and defaulted; battles are runtime-only |

---

## 13. Open questions

1. **Ship glyphs**: is a chevron enough, or does the fork want per-role silhouettes (fighter, capital,
   carrier) in v1?
2. **Marker icon**: `💥` is generic; a ship or squadron glyph would read better but needs an icon id.
3. **Doctrine labels**: "Line of Battle" and "Missile Duel" are the working names. The copy can change
   without touching the engine.
4. **Balance target**: should a Line battle run about as long as a field battle at the same odds, or
   should space battles be shorter and more decisive?
5. **Explicit roster content**: add `space` blocks to all Astral rosters now, or ship the fallback and
   tune from real maps?