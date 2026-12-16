# Plan — Astral Military: strategic force generation and placement

Updated: 2026-12-11. **Status: Phases 0–5 shipped (design locked; survey scoring and theater
partition; Astral formation generation; one map token per fleet/army with the Formation Inspector
and Armed Forces overview; doctrine branches, regime tailoring and origin-aware power; Living World
readiness, supply and rotation).** Branch `astral_military`, cut from `origin/dev-001`. Inputs:
`src/model/political/military-generator.ts`,
`src/model/political/military-units.ts`, `src/controllers/astral-mode.ts`,
`src/data/roster-content.ts`, `src/data/rosters/*.json`, and the Astral wiki's
[Astral Military Forces](../wiki/Astral-Cartographer.md#astral-military-forces).

---

## 1. Goal

Replace the Astral levy model — every peopled cell drafts troops, every province forms regiments,
every port forms a fleet stack — with a **strategic order of battle**:

- **Theaters** (sector commands) with an area of responsibility.
- **Numbered fleets** and **sector armies/corps** as the map-level formations.
- **Task forces and divisions** as their components.
- **Garrisons** and a **strategic reserve**.
- **Homeports and forward stations** chosen by strategy, not by province geometry.

The map shows one token per fleet/army. Clicking it drills into task forces, divisions and the
existing `Regiment` components. The fantasy military model outside Astral is untouched.

## 2. Locked decisions

1. **Strategic containers.** Add real `Theater` and `Formation` containers. `Regiment` stays the
   tactical component and the battle unit.
2. **Static posture first.** Generation sets homeports, stations and roles. Patrol, rotation and
   supply movement come later, in Living World.
3. **One map token per fleet/army.** Task forces and divisions are drill-down, not map clutter.
4. **Astral only.** Entering Astral swaps the units, rosters and formations; leaving restores the
   previous fantasy state.
5. **Keep `state.military` as the flattened tactical list.** Formations reference regiment ids, so
   the battle engine, Living World armies and old saves keep reading the same regiments. This also
   makes the change reversible.
6. **Deterministic.** Theater partition, homeports, stations and names are seeded from
   `${mapSeed}/astral/forces/${stateId}/...`.
7. **Modern-flavored, generic names.** Numbered fleets and armies, corps/divisions/task forces;
   no real-world proper nouns. Regime epithets stay Astral-specific.
8. **Reuse the existing draft in Phase 2.** The current per-cell/platoon draft already handles
   population, goods, levies, tech gates and rosters. Phase 2 aggregates it into formations; a
   national manpower/hull pool can replace it later without changing the containers. The hull pool
   shipped later: see [astral-fleet-support.md](astral-fleet-support.md).

## 3. Why the current model feels feudal

Verified in `military-generator.ts`:

- `Military.generate()` → `defineAlerts()` → `raise()` → `draft()` → `form()`.
- `draft()` turns every peopled rural cell and every burg into platoons. Astral fleets are skipped
  in rural space and only form in burgs that are a **capital or port**.
- `form()` groups platoons by **province**, merges them into regiments, and stations land regiments
  around the province capital and fleets at the province port.
- Astral then force-merges all fleets in a province into **one stack**.
- `state.military` is a flat `Regiment[]`; the map and globe draw every one.

So force size is tied to local population and force placement to province admin geometry. There is
no theater, no numbered fleet, no homeport-vs-station split, no reserve, no garrison/field split,
and no strategic value or threat in placement.

## 4. Target order of battle

```text
State / Empire
├─ Theater (2–5 per state)
│  ├─ Numbered Fleet
│  │  ├─ Task Force (carrier, battle, escort, patrol, logistics, survey)
│  │  │  └─ Regiment (component)
│  ├─ Army / Corps
│  │  ├─ Division (marine, armored, mechanized, light, fires, logistics)
│  │  │  └─ Regiment (component)
│  └─ Garrison Command
│     └─ Garrison (key systems)
└─ Strategic Reserve (capital)
```

Modern analogy:

| Modern | Astral |
|---|---|
| Geographic combatant command | Theater / sector command |
| Numbered fleet | `1st Sol Fleet` |
| Carrier Strike Group / ARG | Task force |
| Theater army / corps | Army / corps |
| Division / brigade | Division / regiment |
| Battalion / company | Existing `ArmyBlock` / roster unit |
| Home port / depot | Shipyard / bastion system |
| Sea lane / chokepoint | Hyperlane / junction system |
| Reserve / National Guard | Strategic reserve / planetary garrison |

## 5. Data model

New optional fields on `State` (`src/model/political/states-generator.ts`):

```ts
export interface State {
  // ...
  theaters?: Theater[];
  formations?: Formation[];
}
```

```ts
export type FormationEchelon = "fleet" | "army" | "corps" | "taskForce" | "division" | "garrison";

export type FormationRole =
  | "command"
  | "reserve"
  | "frontier"
  | "picket"
  | "patrol"
  | "strike"
  | "escort"
  | "logistics"
  | "survey"
  | "garrison"
  | "occupation"
  | "militia";

export interface Theater {
  i: number;
  state: number;
  name: string;
  systemIds: number[]; // burg ids / star systems
  hqSystem: number; // burg id
  fleetIds: number[]; // formation ids
  armyIds: number[]; // formation ids
  garrisonIds: number[]; // formation ids
}

export interface Formation {
  i: number; // unique within the state
  state: number;
  theater: number;
  parent?: number; // parent formation id
  echelon: FormationEchelon;
  role: FormationRole;
  name: string;
  icon: string;
  homeSystem: number; // burg id
  stationSystem: number; // burg id
  regimentIds: number[]; // components in state.military; leaf formations only
  childIds: number[]; // child formation ids; parents sum their descendants
  readiness: number; // 0..1; Living World posture and battle multiplier
  posture?: "deployed" | "patrol" | "home" | "reserve";
  since?: number; // tick the posture began
  supply?: number; // 0..1, from the homeport along hyperlanes
  deploySystem?: number; // forward station to return to after refit
  tags?: string[];
  note?: string;
}
```

`Regiment` gains one optional pointer:

```ts
formationId?: number; // the formation whose token shows this regiment
```

Top-level map formations are `echelon: "fleet" | "army"`. Task forces and divisions are children
with `parent`. Garrisons are children of a garrison command or the theater. The strategic reserve is
a top-level fleet/army at the capital.

Strength is computed, not stored: a formation's headcount is the sum of its components' `a`; its
power is the sum of `Military.getTroopsPower()` over them. This keeps one source of truth.

## 6. Generation pipeline

Phase 2 keeps `draft()` and replaces `form()` for Astral only:

1. **Survey** every living state's systems.
   - `value`: capital, port/shipyard, junction degree, population/development, world tags
     (`Major Spaceyard`, `Trade Hub`, `Bastion`), core/outpost.
   - `threat`: border system, hostile neighbour, neighbour alert, distance from capital.
   - `command`: value + centrality + capital.
   - `homePort`: shipyard/port systems; fall back to capital.
   - `chokepoint`: hyperlane junction degree ≥ 3 (betweenness later).
2. **Plan theaters.** Partition the state's systems into 2–5 commands by hyperlane distance and
   province geography. HQ is the highest `command` score. Name from direction/epithet, seeded.
3. **Allocate roles.** Split manpower and hulls by posture:
   - reserve at the capital (15–25%, rising with War Alert),
   - frontier on the threat axis,
   - pickets at junctions/chokepoints,
   - patrols at interior hubs,
   - garrisons at key systems,
   - the rest fills the theater fleets/armies.
4. **Form formations.** Group platoons by domain and role:
   - fleet platoons → one numbered fleet per theater, then task forces by type (strike, battle,
     escort, patrol, logistics, survey);
   - ground platoons → one army/corps per theater, then divisions by type (marine, armored,
     mechanized, light, fires, logistics);
   - unassigned/low-value platoons → garrisons at their systems;
   - reserve slice → capital formation.
5. **Station.**
   - Fleet homeport: best shipyard in the theater; station: HQ, frontier system, or junction.
   - Army home: theater HQ or best bastion; station: frontier or reserve.
   - Garrisons: their own system.
   - Offset multiple formations around a station to avoid overlap.
6. **Name and describe.** Number fleets and armies per theater; name task forces and divisions by
   role; use regime forms for the top-level name. Generate a short note like the current regiment
   note (formed/commissioned, homeport, station, composition).
7. **Flatten.** Set `regiment.formationId`, append formations to `state.formations`, keep every
   component in `state.military`. Battle and Living World code continue to see regiments.

### Phase 2 fallback

If a state has no port/shipyard, fleets homeport at the capital; if it has no fleets (low tech),
only armies/garrisons/reserve are generated. If a theater has no platoons, it still gets a command
formation with no components (or is omitted).

## 7. Placement model

| System role | Formation |
|---|---|
| Capital | Theater HQ, strategic reserve, main shipyard |
| Border system | Frontier fleet/army, highest readiness |
| Hyperlane junction | Picket squadron, fortress garrison |
| Shipyard / industrial | Fleet homeport, depot, construction |
| Stable core | Garrison, militia, low readiness |
| New conquest | Occupation garrison |
| Anomaly / deep space | Survey or patrol task force |

Placement rules are deterministic and testable:

- Reserve is always at the state capital.
- Every fleet's `homeSystem` is a shipyard/port when one exists in its theater.
- The frontier formation is at the highest-threat border system, not the province capital.
- A junction system with no frontier gets the picket.
- Garrisons stay at the system that raised them.

## 8. Composition and regimes

Phase 2 maps the existing 7 Astral branches into roles; no new unit types are required:

- Fleets: `strike_wings` (carrier/strike), `cruiser_squadrons` (escort/patrol),
  `capital_ships` (battle line), `void_fleets` (patrol/logistics backbone).
- Ground: `marines` (assault), `garrison` (defense), `militia` (reserve/garrison).
- Task force/division labels come from role, not from a new unit.

Regime variants:

- **standardSciFi** — balanced carrier/battle groups, corps/divisions, reserve at capital.
- **postScarcity** — fewer, elite automated fleets; smaller crews; `Sentinel` formations; reserve
  smaller but higher readiness.
- **stratified** — legacy capital ships plus mass subject legions; asymmetric fleet/army sizes.
- **alienDespotism** — swarm fleets/legions; swarm composition, minimal logistics.

Optional Phase 4: add doctrine branches (`armor`, `artillery`, `aviation`, `logistics`, `survey`,
`special_operations`). **Shipped:** the Astral table now has thirteen branches — the original seven
plus armored, artillery, aviation, logistics, special-operations and survey — and role labels
include the new divisions and the survey flotilla.

## 9. Map and UI

- `draw-military.ts` and `globe-stage.ts` detect Astral formations and draw **top-level**
  `fleet`/`army` tokens. Regiments with a `formationId` are not drawn individually in Astral.
- Token strength = sum of components; icon by echelon/role; name from the formation.
- Clicking a token opens a **Formation Inspector**: name, echelon, role, theater, homeport, station,
  readiness, component task forces/divisions/regiments, total troops and power.
- New **Armed Forces** overview: chain of command tree, theater table, fleet/army table, garrisons,
  reserve; filters by theater/role/echelon; CSV export.
- The existing Regiments overview remains the drill-down/legacy table; add a formation filter.
- Garrisons are hidden by default on the map, with a layer/style toggle.

## 10. Compatibility and migration

- Non-Astral maps never read `theaters`/`formations`; `state.military` is unchanged.
- Astral entry (`applyAstralMilitary`) regenerates formations every time, as it already regenerates
  units/rosters/regiments.
- Astral exit: add `theaters`/`formations` to the `Profile` snapshot in `astral-mode.ts` and restore
  them alongside `military`.
- Saves: `State` objects serialize whole, so optional fields ride `.map`/`.sector.gz` unchanged.
  Older Astral saves without formations simply regenerate on entry.
- Battle and Living World: components stay in `state.military`; formations are presentation and
  command metadata. A battle between formations flattens to their components.

## 11. Phases

| Phase | Scope | Output |
|---|---|---|
| **0** | This plan; lock decisions | `docs/plans/astral-military.md` |
| **1** | Types, survey, theater partition — **shipped** | `Theater`/`Formation` types, `surveySystems`, `planTheaters`; no behavior change |
| **2** | Formation generation — **shipped** | Reuse `draft()`, form fleets/armies/garrisons/reserve, names, `formationId`; Astral only |
| **3** | Placement and map — **shipped** | Homeports/stations, one token per fleet/army, Formation Inspector, Armed Forces overview |
| **4** | Doctrine and composition — **shipped** | New branches, task-force/division tailoring, regime variants |
| **5** | Living World posture — **shipped** | Readiness, supply, patrol/rotation |

**Phase 1 shipped.** `src/model/political/astral-forces.ts` adds the `Theater`/`Formation` types,
`surveyStateSystems()` (capital, shipyard, junction, border, value, threat, command) and
`planStateTheaters()` (capital-first seeds, farthest-system expansion, hyperlane-hop assignment
with a province tie-break, Euclidean fallback for disconnected charts). `writeStateTheaters()` is
available but not called by generation yet, so the current military is unchanged. Tests cover
scoring, full and unique assignment, determinism, the disconnected fallback, and an empty state.

**Phase 2 shipped (simplified 2026-12-16).** `Military.generate()`/`regenerate()` now form an Astral
order of battle from the existing `draft()` platoons: one numbered fleet and one army per theater,
plus a capital reserve (15–30% by alert, taken from the nearest platoons). Generated task forces,
divisions, garrisons and branch squadrons are gone; each top-level formation holds its forces by
type directly in one base component (ships for fleets, troops for ground). Components stay in
`state.military` with a `formationId`; formations hold only ids and are placed at their
homeport/station. `raiseUnits()` and `setRoster()` prune stale formation references and adopt new
regiments; fantasy generation deletes the Astral fields. Tests cover the top-level hierarchy,
component ownership, reserve placement, the ground-only low-tech case and the fantasy fallback.

**Phase 3 shipped.** `drawMilitary()` and the 3D globe pins now draw one token per top-level
fleet/army at its station, with component battle units hidden. Clicking a token opens the
**Formation Inspector** (`FormationEditor`): echelon, role, theater, homeport, station, readiness,
troops, power, editable forces/ships by type and user-created groups. The **Armed Forces** overview
(`AstralForcesOverview`, Editors ▸ Fleets & Armies and the `astralForces` command) lists every
top-level formation with its theater, station, troops and power, opens the inspector on click, and
exports CSV. The Regiments overview routes an Astral row to its formation. Tests cover formation
tokens, component summation and the one-token renderer.

**Phase 4 shipped.** The Astral table grows to thirteen branches: the original seven plus `armor`,
`artillery`, `aviation`, `logistics`, `special_operations` and `survey`. New ground branches are
gated by development (armor/artillery at TL3, aviation/special operations at TL4; logistics is
always available), while survey joins the fleet branches at TL4. Task forces and divisions gain
labels for the new branches, and regime doctrine multiplies unit shares: post-scarcity leans on
capital ships and automated hulls, stratified polities on subject legions and legacy capitals,
and alien despotisms on marine/aviation swarms with little logistics or survey. Power now reads each
regiment's `composition`/`unitOrigins`, so the config branch that raised a block decides its power
instead of a roster-category fallback. Tests cover the branch table, regime modifiers, low-tech
gating and origin-aware power.

**Phase 5 shipped.** Living World now steps Astral formation posture after army orders. Readiness
falls while deployed or engaged and recovers at home; supply runs from the homeport along hyperlanes
and is cut for foreign or unreachable stations. Formations rotate home after six seasons (or below
45% readiness), refit for two seasons and redeploy to their forward station; reserves stay home.
The readiness multiplier rides on `Regiment.formationReadiness`, so battle power and the upkeep need
follow it, and the Inspector and Armed Forces overview show posture, supply and readiness. The pure
rules live in `src/model/physical/formation-posture.ts` with tests; the seasonal step and component
movement live in `living-generator.ts`.

**Battle integration (post-phase hardening).** The Formation Inspector's **Engage** action lists
enemy fleets/armies and opens the battle screen with the formation's living battle units; both
resolvers use the space-role matchup when the session theatre is space, and formation readiness ×
battle upkeep is a troop-weighted side power multiplier in the preview, the auto-resolver and the
watched tactical battle. Living World Astral battles set the space theatre; battle casualties prune
empty groups/formations and redraw the military layer. **CAG/AG groups** are the battle units in
place of the old per-branch regiments: `strikeGroup` (ships) and `combinedArmsGroup` (ground) child
formations each back one combat component, while generated fleets/armies fight as one base force
until the player splits forces into groups.

**Ship classes (first pass).** Space now has a hull-class ladder on top of the six tactical roles:
fighter, corvette, frigate, destroyer, cruiser, carrier, battleship, dreadnought and support. The
class supplies attack, defence, speed, range, shields, point defence, salvo and heat; the role still
decides the matchup. `scifiFederationBase` is mapped across the full ladder through the roster's
`spaceClasses`, and nine fleet branches raise it. Auto-resolve reads the class stats, and the battle
roster and battalion tooltip show the class.

**Fleet support (shipped).** Fleet counts now come from the capacity-side economy rather than the
port population draft: a standard hull is 42 fleet power, a polity's systems base 115 standard hulls
per root-billion of people (after non-habitable systems keep a 5% void share), war alert sets the
footing (√(alert ÷ 4), clamped to half and double),
and the military priority caps the fleet at 4 capacity a standard hull a day, surge premium
included. Doctrine swings ship counts over twofold. The system population scale was raised
twenty-fold first (an average habitable system holds about a billion in Astral Trek), and the goods
equipment gate no longer demotes capacity polities' ships to militia. Generation no longer splits
squadrons; a fleet's blocks carry its whole strength. The full model, calibration and phases are in
[astral-fleet-support.md](astral-fleet-support.md).

**Formation editing and compatibility (post-phase hardening).** The Armed Forces overview turns
Homeport and Station into state-system selectors; `stationFormation` moves a formation, its
descendants and its regiments to a system and updates the top-level posture/deploy system, while
`setFormationHomeport` changes the homeport and moves a formation that was at home. The Formation
Inspector shows editable totals by type (`Military.setFormationForces`), a **Characters** table
above the group table (`formationCharacters`, `generateFormationCharacter`,
`attachFormationCharacter`, `detachFormationCharacter`) for attaching, generating and removing
commanders stored in `Formation.characterIds`, and user-created groups (`Military.addFormationGroup`,
`setFormationGroup`, `removeFormationGroup`): a **strike group** holds ships, a **combined arms
group** holds ground forces, and each group takes its selected type and number from the formation's
unassigned pool; editing/removing returns the difference to the pool. Totals cannot drop below what
groups already hold. `upgradeAstralUnits` backfills missing
`spaceClass`/`groundClass` metadata on older Astral unit tables, and `fleetHulls` falls back to the
branch's Astral class, so the overview's Ships column counts older saves instead of showing dashes.

**Theatre and domain hardening.** Units now carry `domain` (`ground`, `space`, `dual`); fleets make a
space battle, armies fight on the ground, and only compatible blocks enter the fight. The Formation
Inspector offers same-echelon targets, reinforcements filter by theatre, and Living World uses the
same rules. Space orders and the doctrine modifier now key off the ship role.

**Generation performance.** Astral force planning now surveys each state's systems once and reuses
the same route-distance map for the theater partition. The earlier code surveyed the state twice per
call and rebuilt the hyperlane distance map four times; `Military.generate` was the largest pipeline
step. `surveyState()` returns `{ systems, distances }`, `planStateTheaters()` accepts that survey,
and the route graph is converted to an adjacency list once per distance pass instead of being
re-read for every BFS. On a 1200×600, 6000-point Astral profile the military step fell from ~980 ms
to ~166 ms; provinces then became the largest generation step.

**Space feel.** The watched space field is sized from the actual fleet with a minimum front and
mark size, not the 300-man reference. Space has shorter stand-off distances and a lower morale loss
per hull. Carriers and support ships screen nearby friends, repair shields and feed strike craft;
salvo ships cool only once reloaded, so capitals build heat across salvoes.

Each phase: update this doc and the Astral wiki, run `npx vitest run`, `npx tsc --noEmit`,
`npx biome check --write`, regenerate assistant context, commit and push.

## 12. Tests

- Survey scoring: capital, shipyard, junction, border and threat outweigh a quiet interior system.
- Theater partition: every state system lands in exactly one theater; HQ is the best command
  system; deterministic across runs.
- Generation: one numbered fleet/army per theater with no generated sub-formations; reserve at
  capital; frontier at the highest threat border; picket at a junction; fleet homeport at a shipyard.
- Flattening: every component appears once in `state.military`; formation strength equals the sum;
  `Military.getPower` is unchanged.
- Renderer: Astral draws one token per fleet/army and no duplicate component tokens.
- Enter/exit: formations are restored with the previous fantasy military.
- Regime variants: post-scarcity and alien despotism produce different compositions under the same chart.
- Formation editing: homeport/station moves update descendants and component coordinates; totals edit
  per type; CAG/AG groups take from the unassigned pool, stay within formation totals, convert
  ships↔troop points and reject wrong-domain branches.
- Battle units: groups and direct forces are the battle units; Losses return to their components.
- Ship-class fallback: older Astral unit tables without `spaceClass` still count ships and are upgraded.

## 13. Risks and edge cases

- **Battle/Living World assumptions.** Keep components in `state.military`; formations are
  containers. Any code that moves a formation must move its components.
- **Map click/edit handlers.** Existing handlers expect a regiment. The formation inspector should
  open first, then route edits to a component; keep the old regiment editor as the drill-down.
- **No port/shipyard.** Fall back to the capital; landlocked/low-tech states are ground-only.
- **Non-contiguous systems.** Partition per state, by hyperlane distance; do not let a theater span
  another empire's space unless it is the only route.
- **Naming collisions.** Number per theater (`1st Sol Fleet`), not globally.
- **Save compatibility.** Optional fields only; never require them to load.
- **Performance.** Fewer map tokens should help; the overview groups on demand.
- **Determinism.** Use the project's seeded RNG, not `Math.random`, for partition and names.

## 14. Open questions

1. Should theaters align to provinces or be purely geographic clusters? (Recommended: merge
   provinces into 2–5 commands by hyperlane distance.)
2. What reserve share? (Recommended: 15–25%, scaled by War Alert.)
3. Should garrisons be visible on the map by default? (Recommended: hidden, toggleable.)
4. Do we add doctrine branches in Phase 4, or express roles with the existing 7? **Resolved:** 13
   branches shipped; regime modifiers and origin-aware power are in place.
5. Should the Armed Forces overview replace the Regiments overview in Astral, or sit beside it?
   (Recommended: replace the top-level view; keep Regiments as drill-down.)