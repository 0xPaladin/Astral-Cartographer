# Plan — System society population & claims

Updated: 2026-12-11. **Status: shipped.** Population has two explicit modes. A fully **Auto** system
(Auto regime and Auto core worlds) is top-down: the sector burg's people are split by percentage
across worlds, belts and structures (all summing to 100%), and each world's share is split again
across its regions; head counts are calculated. Any explicit regime or explicit **One/Several** core
choice is bottom-up: region, belt and structure head counts are authored, and worlds, the system
total, the sector burg and every `% Pop` are calculated.

Decisions taken:
1. **Top-down shares in Auto**: the system total comes from the sector burg; worlds, belts and
   structures carry a `populationShare`, and their head counts are derived.
2. **Bottom-up head counts otherwise**: edit population on regions, belts and structures; every
   parent sum and share is recalculated.
3. **`targetBurgs` is area-derived** instead of a role constant.
4. **Megastructures and belts share the top-down budget** by population weight; in bottom-up mode
   their population is authored directly.

Inputs: `src/model/system/system-society.ts`, `src/model/system/system-society-readout.ts`,
`src/model/system/planetary-polity.ts`, `src/bridge/system/system-model.ts`,
`src/shell/shell-state.ts`, `src/model/physical/astral-naming.ts`,
`src/model/society/population-generator.ts`, [system-population.md](system-population.md),
[system-non-planetoids.md](system-non-planetoids.md).

## 1. Review: how system cultures and polities are made

`generateSystemSociety` (`system-society.ts`) is one deterministic pass:

| Stage | What happens | Key symbols |
| :--- | :--- | :--- |
| Regime & setting | `auto` resolves to near-future, sword & planet, sector colony or shattered; the regime picks the setting pack, development band and default Culture Set | `resolveSystemRegime`, `resolveSettingForRegime`, `defaultSystemCultureSetForRegime` |
| Habitability | Surface bodies can be uplifted (atmosphere, water, HI); the boosted copies are `effectiveBodies` and the model's real bodies | `applyHabitabilityBoost` |
| Cradle & cores | The cradle is the homeworld, else the first terran/surface world. `auto` cores are one world, or 2–3 when the system is not sector-colonised and has 2+ habitable worlds | `resolveCoreWorlds` |
| Root cultures | A budget of 3–6 cultures is spread across cores (one each, then round-robin). Cultures are drawn from the active Culture Set; the regime only sets development and distribution. Origin context can seed the sector's primary and minority cultures instead | `buildRootCultures` |
| Native shares | Each core's native roots draw a claimed total (0.6–0.9 of land), a dominant share, then shrinking shares | `nativeShares` |
| Core polities | One polity per native root, named by kind (`nation`/`house`); a foreign power can invade 25% of the time and take 10–25% | core loop, `buildPolityName` |
| Off-world roles | `native_romantic`, `colony_multi`, `charter`, `outpost` or `ruins` from HI and regime; sponsors are drawn by their core shares. With local cultures on, a diverged/synthesized culture is created from a parent and co-parent | `synthesizeOffworldCulture`, off-world loop |
| Belts & structures | Belts get 0–2 syndicates on 5–35% of the belt; authored structures start unclaimed | belt/structure loops |
| Surface handoff | `preparePlanetaryGenerationConfig` turns roles into culture/state/burg/religion limits; `seedPlanetaryCultures` pre-seeds the exact cultures; `applySystemPolityContext` renames states in polity order | `planetary-polity.ts` |
| Overrides | Only locked edits are persisted; the base is always regenerated from the seed | `extractSocietyOverride`, `applySocietyOverride` |

### 1.1 Shares and sectors

`SystemPolityRecord.share` is the **fraction of a world's land** a polity claims; the rest is
unclaimed. On a core it comes from `nativeShares`; on a colony from the charter's negotiated slice.
`BodyCultureShare.share` is derived from those claims by `culturePartition`: unclaimed land is
absorbed by the local cultures in proportion to their claims. On off-world bodies with no locals,
the remainder stays unassigned.

Belts use the same `share` for a share of the belt's claimable extent (no unit). Structures start
with no polities at all, so their `share` is only meaningful once the user adds a claim.

### 1.2 Population today

There are **two unrelated population systems**:

1. **Sector systems** are burgs. `burg.population` is an FMG point value; `peopleOf(burg)` converts it
   through the setting scale `peopleAtOne × points^exponent` (`astral-naming.ts`). This drives the
   star class, the system readouts and the sector population totals.
2. **Worlds** are full FMG maps. Their burgs get points from cell suitability and cell area
   (`population-generator.ts`: `cells.s` and `cells.area / meanArea`), then the same setting scale is
   applied when they are displayed. Their total is not connected to the sector burg that owns the
   star system.

The generator's settlement count is also fixed by role, not by the world: a core world always asks
for `targetBurgs = 36` (colony 24, charter 12, outpost 6), whether it is a moon or a super-Earth.
`targetStates` likewise follows the polity count, not the land or the people.

### 1.3 Area today

Nothing stores a physical area. `state.area`, `culture.area` and `pack.cells.area` are map units.
A body already has everything needed for real area: `astro.radius` (km) and `astro.hydrographics`
(water %). Land area is `4πR² × (1 − hydrographics/100)`; it is simply never computed. Structures
have `diameterKm`/`widthKm`, belts have an inner/outer AU extent.

## 2. Findings

| # | Finding | Effect |
| :--- | :--- | :--- |
| F1 | Polities, cultures and bodies carry no population field. | A claim cannot say how many people it holds. |
| F2 | `share` is a land fraction, but there is no land measure. | Claimed area is not derivable today; claimed people are not either. |
| F3 | Sector system people and world people are generated independently. | Entering a system can show a total unrelated to the sector system's population; summing a world's burgs can exceed the system's whole reading. |
| F4 | World population ignores body radius and hydrographics. | A small moon and a super-Earth with the same biome get similar populations. |
| F5 | `targetBurgs`/`targetStates` are constants by role. | Settlement density does not follow land area or carrying capacity. |
| F6 | Culture shares are land shares, not people shares. | A culture holding 30% of a frozen continent looks as populous as one holding 30% of a garden world. |
| F7 | Polities are bound to generated states by array index, and shares are not enforced on the surface. | A system claim and the surface state it becomes can diverge in both area and population. |
| F8 | The society resolver is keyed by burg id only (`getSystemSocietyMeta`). | Planet maps reuse burg ids; a planet burg can inherit the setting/regime of the active or a parked sector system with the same id. |
| F9 | Belts and structures have no capacity or settled fraction. | A syndicate's share or an orbital's claim has no people/area meaning. |
| F10 | Unclaimed land has no population bucket. | Culture totals can look complete while the frontier population is invisible. |

## 3. Brainstorm: how to know a world's population

### 3.1 Options

| Option | How it works | Pros | Cons |
| :--- | :--- | :--- | :--- |
| A. Budget split | The sector system's existing people are the budget; split it across bodies by capacity weights | Least invasive; sector map, star classes and markets keep their balance; works before any surface exists | Ties world size to a sector-scale number that was never generated from habitability; megastructures cannot fit a normal system budget |
| B. Absolute capacity | Estimate each world's people from land, HI, development and role; derive the system total from the sum | Physically consistent; one source of truth; handles megastructures | Re-derives sector populations and star classes; changes the existing sector map |
| C. Surface-first | Generate the world, sum its burgs, cache the result | Exact after materialization; matches the map the user sees | Nothing exists before entering; expensive to visit every world; resolution-dependent |
| D. Hybrid | Absolute/budget estimate for every world; reconcile with the generated surface; cache only user edits | Immediate, consistent, and exact once visited | More moving parts; needs a write-back rule |

**Recommendation:** D, starting from **A** for procedural worlds (it does not disturb the current
sector and star-class behaviour) and using **B** for authored megastructures. Treat surface
generation as a *renderer of the budget*, not a second source of truth: scale the generated burgs to
the world's allocated population, and store an override only when the user edits them.

### 3.2 Capacity as a relative weight

A capacity is a relative "people at full development" figure. It does not need to be an absolute
head count when the system budget supplies the absolute magnitude:

```
landKm2(body)   = 4π × radiusKm² × (1 − hydrographics / 100)
density(HI)     = [60, 12, 0.4, 0.02, 0, 0]      // people/km² at development 50
archetypeFactor = terran 1, volcanic 0.6, martian 0.45, lunar 0.25, icy_moon 0.15, titan 0.1
development     = dominant culture development, 1..100
roleFactor      = cradle 2.0, colony_multi 1.0, native_romantic 1.0, charter 0.35, outpost 0.08, ruins 0

openCapacity    = landKm2 × density(HI) × archetypeFactor × (development / 50)^1.5 × roleFactor
```

For hostile worlds (HI ≥ 3) people do not spread over the whole surface. Use a **sealed capacity**
and take the larger of the two:

```
sealedCapacity = settlements × peoplePerSettlement(development, tier)
settlements    = clamp(round(landKm2 / 5e6), 4, 60)   // replaces the fixed targetBurgs
```

`peoplePerSettlement` can be a small ladder (outpost 10k, station 250k, city 2M, arcology 50M at
development 70) scaled by `(development / 50)^2`. This is what lets a core moon or a habitat hold a
meaningful share of a system without pretending it has an Earth-sized biosphere.

### 3.3 Sharing the system budget

```
itemWeight(world)     = max(openCapacity, sealedCapacity) × jitter(body.id)   // 0.6..1.6
itemWeight(belt)      = estimateBeltPopulation(belt, development)
itemWeight(structure) = estimateStructurePopulation(structure, development)

populationShare(item) = itemWeight / Σ itemWeight       // worlds + belts + structures = 1
people(item)          = round(systemPeople × populationShare)   // largest-remainder, exact total

regionShare(region)   = regionWeight / Σ regionWeight    // per world = 1
regionPeople(region)  = round(worldPeople × regionShare)
```

`systemPeople` is `peopleOf(sectorBurg)` at adopt time, stored on the system model so a parked
system keeps it while the planet map is active. Worlds (planets and moons), belts and authored
structures all carry a `populationShare`; their head counts are calculated, never authored directly.
Editing one share scales the others so the system stays at 100%. If the weight sum is zero, the
budget stays on the cradle and the system reads as an outpost.

#### Auto world selection

In **Auto** systems the budget is not spread over every surface body. The settlement pool is:

- every planet/moon with **HI 1 or 2**, plus
- a seeded random draw of **2–4 planets/moons with HI 3 or 4**.

Other planets and moons are left **uninhabited**: no outposts, charters, polities, cultures, states or
burgs. They keep a 0-people region map for the regions editor, and shattered ruins keep scavengeable
scrap. The selected worlds, belts and structures split the budget by the weights above with
largest-remainder rounding, so their populations sum exactly to the top-level system population, and
each world's region map sums exactly to its allocation.

Auto systems are strictly **top-down**: the sector burg's people are parsed down into worlds, belts,
structures and regions through the editable `% Pop` columns. Region, world or surface edits are never
written back to the burg, the system total or the other items.

Any explicit regime or **One/Several** core choice is **bottom-up**: the authored values are the
region, belt and structure head counts. A world's population is the sum of its regions, the system
population is the sum of worlds, belts and structures, and every `% Pop` is derived. Returning to the
sector updates the burg's points with `systemPointsForPeople(system population)`.

### 3.4 What the absolute model looks like (for option B later)

If the project moves to a single absolute scale, the same capacity becomes the answer directly. A
terran world at development 72 would land around `1.48e8 km² × 60 × 2 = 1.8e10` before scaling, which
is too high; the density constants are tuned per setting (or normalized against `peopleAtOne`), not
invented once. The budget model avoids that tuning now.

### 3.5 Megastructures and belts

The estimate functions supply population *weights*; the system total still supplies the head count.

- **Station:** no land; weight by tier and role (habitat/arcology carry people, shipyard/mining
  mostly transient crews).
- **Orbital:** `π × diameterKm × widthKm`; use a **settled fraction** (default 5–25%) rather than
  assuming the whole band is inhabited.
- **Ringworld:** `2π × radiusAU→km × widthKm`; default settled fraction 0.1–2%. Full-area density
  would produce quadrillions on the default 1,600,000 km-wide ring.
- **Dyson:** weight is a function of `completionPct` and variant, not area.
- **Belt:** no land. Weight comes from anchored habitats and mining stations; a belt's `share`
  remains a resource-extent claim, not an area claim.

## 4. From world population to claims

Definitions:

```
world.landKm2        = landKm2(body)                       // bodies
world.landKm2        = settledArea(structure)              // orbitals/ringworlds
world.people         = allocated (budget model) or override

holding.areaKm2      = polity.share × world.landKm2
holding.people       = polity.share × world.people
culture.areaKm2      = Σ holding.areaKm2 over its claims + its share of unclaimed land
culture.people       = Σ holding.people over its claims + its share of unclaimed people
frontier.people      = (1 − Σ polity.share) × world.people
frontier.areaKm2     = (1 − Σ polity.share) × world.landKm2
```

- Compute holdings by `cultureId` for culture totals and by `originBodyId` for a power's portfolio
  (home claim + charters + syndicates).
- Keep the existing "culture shares absorb the unclaimed remainder" rule: it makes culture shares
  sum to 1 on settled worlds and gives the frontier a culture. Polity shares intentionally sum to
  less than 1; show the remainder explicitly as **Unclaimed**.
- For surface maps, convert map units to km² with `bodyLandKm2 / Σ cells.area over land`. Then
  `state.area` and `culture.area` can be shown in km² without changing the map data.
- F7 (shares vs generated states): easiest correct rule is to derive `polity.share` from the
  generated state's area after `applySystemPolityContext`, and to write the system claim back into
  the state's `area` only as a display. Enforcing shares *before* growth would require seeding state
  cells by share and is a separate change.

## 5. Data model

Add only what cannot be recomputed:

```ts
interface BodySociety {
  ...
  /** world people when the generated surface has been edited; absent = derive from the budget */
  population?: number;
}

interface StructureSociety {
  ...
  /** authored people; absent = derive from kind, dimensions and status */
  population?: number;
  settledFraction?: number;
}

interface BeltSociety {
  ...
  /** authored people in habitats; absent = derive from density and anchored stations */
  population?: number;
}
```

Everything else is a pure readout:

- `system-society-readout.ts` (new): `landAreaKm2(body)`, `sealedCapacity`, `worldWeights`,
  `claimReadout(body, society)`, `cultureTotals(society)`, `powerTotals(society)`.
- `SystemPolityRecord` and `BodyCultureShare` stay unchanged; population/area are joined on read.
- Persistence: the three optional fields above go into the existing `BodySocietySchema`,
  `StructureSocietySchema` and belt schema in `world-persistence.ts`. Older saves parse unchanged.
- Fix F8 by resolving the scale per view level, not by bare burg id: register the resolver only
  while the sector map is active, or pass an explicit scale/regime into `peopleOf` and
  `scaleBurgsToPeople` for planet burgs.

## 6. Rollout (shipped)

1. **Model + tests.** `system-society-readout.ts` holds area, capacity, allocation, claim and
   culture/power totals; `system-society.test.ts` covers budget splits, absolute megastructures,
   claims and the cradle/core rules.
2. **Budgeted generation.** `SystemModel.systemPoints` carries the sector burg's points; the
   generator allocates `systemPopulation` by capacity; `targetBurgs` is area-derived; the
   `bodyPopulation` pipeline step scales generated burgs to the world allocation.
3. **Readouts.** Population and Area columns are in the Polities & Claims, Cultures, Culture Claims,
   Planets, Moons, Belts and Structures editors; the footers sum each table.
4. **Authoring + write-back.** Body, moon, belt and structure population cells write overrides;
   leaving an edited world recomputes its population and the sector burg's points on return.
5. **Deferred:** the per-world km² factor for surface `state.area` / `culture.area` readouts, and
   deriving shares from generated state areas. The system-level area readout is already exact.

## 7. Decisions (resolved)

1. **Budget vs absolute.** A for procedural worlds; B for authored megastructures.
2. **Surface authority.** The estimate is authoritative until the user edits; edits create an
   override.
3. **Settlement count.** `targetBurgs` is area-derived (and therefore changes generated maps).
4. **Megastructure scale.** An explicit population field with a derived default and a settled
   fraction for Orbitals and Ringworlds.

## 8. Core and cradle selection

- `habitabilityScore` ranks lower HI, more water, a planet over a moon, and terran over other
  archetypes.
- `selectCradle` keeps a habitable homeworld (HI ≤ 2); otherwise it takes the best-ranked surface
  world.
- The cores are the cradle first, then the remaining habitable worlds in habitability order.
- When several cores are selected, every further core gets a synthesized native root if the Culture
  Set (or the origin context) did not already seat one, so each core has a native `nation`/`house`.