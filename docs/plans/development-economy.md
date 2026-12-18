# Plan — PF2e Settlement Buildings as System Developments (Economy Bridge)

**Created:** 2026-12-17
**Status:** Phase 5A–5D shipped — catalog coverage, resolver/provider, non-market economy integration and setting-pack reskin; Phase 5E optional
**Branch:** `astral-system-developments` (fast-forwarded to `origin/dev-001` at `c82e765f`)
**Related:** [system-developments.md](system-developments.md), [astral-system-economy.md](astral-system-economy.md), [astral-economy-modes.md](astral-economy-modes.md), [astral-spaceports.md](astral-spaceports.md), [kingdom-sheet.md](kingdom-sheet.md), [setting-content.md](setting-content.md)

### Implementation status (2026-12-17)

**Phase 5A shipped:** 56 new templates were added to the 23 existing ones — **79 templates** now cover **75 unique PF2e structures**; `rubble` is explicitly excluded. `DevelopmentDef` gained `effectProfile`, optional `effects`, `requiresCapital` and `source`; `DevelopmentEffects` now carries the ledger-aligned fields. `src/data/development-effect-profiles.ts` holds 24 starting profiles.

**Phase 5B shipped (2026-12-17):** `resolveDevelopmentEffects` sums active/damaged developments with tier scaling, caps and contributor lines; the per-burg `DevelopmentEffects` registry is kept in sync by the shell from active, parked, saved and unopened systems; `SystemEconomyLedger` exposes the summary and breakdown fields.

**Phase 5C shipped (2026-12-17):** development effects now drive the non-market system ledger — productivity and flat capacity, corruption/friction components, population/infrastructure/flat upkeep, unrest, access/infrastructure provision and stockpile days. `SystemUpkeep` pays flat development upkeep after goods and infrastructure. Market worlds stay untouched. The System Capacity dialog, Star Systems and Developments Editor show development effect lines and contributor summaries; CSVs include them.

**Phase 5D shipped (2026-12-17):** `Vocabulary.developments` and `developmentName` resolve development display names through pack override → shared core → linked `kingdomStructureId` via `structureName` → catalog fallback. Authored `SystemDevelopment.name` values remain authoritative. The Developments Editor, installation tooltips/summary names, region/belt/structure counts and effect contributor lines use the reskinned names.

---

## 1. Executive Summary

The development layer now has **23 templates** covering **19 unique PF2e settlement
structures**. Sector development adds a few more templates (spaceport seeding, agricomplex,
academy, observatory, archive, detention complex, ruin site). This plan converts the remaining
catalog as far as is useful and connects developments to the **Astral system economy**:
gross production, friction (reach/corruption/administration), local upkeep, shortage, net,
unrest, access and stockpile.

The conversion is **not** a copy of the PF2e Kingdom Sheet rules into the system ledger. The
Kingdom Sheet and the system economy are different ledgers:

- **Kingdom Sheet:** settlement lots, RP, Commodities, kingdom Unrest/Ruin, structure item bonuses.
- **System economy:** people-scaled capacity, local friction/upkeep, net to the polity, local
  unrest/access, and (eventually) local stockpiles.

Developments become the **common location layer** for system-economy effects. A linked PF2e
settlement structure supplies the kingdom-sheet mechanics; the development supplies the
system-economy effects. The two must not both feed the same ledger.

### Target

- Convert **56 of the 57 remaining PF2e structures** into development templates.
- Explicitly exclude `rubble` — it is a lot state, not a building; use development
  `status: "ruin"` / `"derelict"` instead.
- Add a structured `DevelopmentEffects` model and a pure resolver.
- Apply development effects to `SystemEconomy` for **command** and **post-scarcity** polities.
- Keep **market** worlds on the FMG market model untouched in the first pass.
- Add a system-impact preview to the Developments Editor and breakdown lines to the System
  Capacity dialog.

---

## 2. Current State Audit

### 2.1 Catalog coverage

Current templates (`src/data/developments.ts`): **23**. They map to **19 unique PF2e structure
ids**; several templates intentionally share a structure (`spaceport`/`shipyard` → `waterfront`;
`researchOutpost`/`observatory`/`archive` → `library`).

**Left out: 57**

`alchemyLaboratory`, `arcanistsTower`, `arena`, `bank`, `barracks`, `brewery`, `bridge`,
`cathedral`, `cemetery`, `constructionYard`, `dump`, `embassy`, `festivalHall`, `garrison`,
`generalStore`, `guildhall`, `herbalist`, `illicitMarket`, `inn`, `lumberyard`, `luxuryStore`,
`magicShop`, `magicalStreetlamps`, `mansion`, `menagerie`, `militaryAcademy`, `mill`, `mint`,
`museum`, `nobleVilla`, `occultShop`, `operaHouse`, `orphanage`, `palace`, `park`,
`pavedStreets`, `rubble`, `sacredGrove`, `secureWarehouse`, `sewerSystem`, `smithy`,
`specializedArtisan`, `stable`, `stockyard`, `stonemason`, `tannery`, `tavernDive`,
`tavernPopular`, `tavernLuxury`, `tavernWorldClass`, `theater`, `thievesGuild`, `tradeShop`,
`university`, `wallWooden`, `gladiatorialArena`, `printingHouse`.

### 2.2 Current system economy surface

`src/model/economy/system-economy.ts` already computes the non-market ledger:

```text
productivity = BASE_PRODUCTIVITY × developmentFactor × specializationFactor
gross = peopleMillions × CAPACITY_PER_MILLION × productivity
friction = gross × min(MAX_FRICTION, reachRate + corruptionRate + adminRate)
distributable = gross − friction + factionCapacity + userAdjustment + simAdjustment
upkeep = population + infrastructure + garrison + station
net = max(0, distributable − upkeep)
shortage = max(0, upkeep − distributable)
unrest = clamp((shortageUnrest + sizeUnrest) × profile.unrestMultiplier + factionUnrest, 0, 1)
access = clamp(accessFromParts(...) + factionAccess, 0, 1)
```

Relevant existing fields and seams:

- `SystemEconomyLedger`: `productivity`, `gross`, `frictionBreakdown`,
  `adjustments`, `upkeep`, `upkeepPaid`, `shortage`, `net`, `stockpile`, `access`, `unrest`,
  `prosperityBreakdown`.
- `SystemUpkeep`: local goods allocation and kept deals; currently reads the ledger's `upkeep`.
- `FactionEffects`: a per-burg registry (`capacity`, `unrest`, `access`, revision) — a good
  pattern for a development-effects provider.
- `SystemEconomy.refresh()` skips `effectiveEconomyMode(state) === "market"`.
- `SystemStructures`/`SystemModel.developments` are persisted per system; the sector economy
  runs over `pack.burgs` and needs a way to see developments for all systems, not only the active
  one.

### 2.3 The key integration gap

`SystemEconomy` has no development input today. It reads `burg`, `state`, `Corruption`,
`Development.ofCell`, `FactionEffects`, `burg.adjustments` and `burg.simAdjustments`, but not
`SystemModel.developments`.

Effects must therefore arrive through a small **development-effects registry/provider**:

- pure resolver: `SystemDevelopment[]` + `DevelopmentDef.effects` → one effect summary;
- registry: per-burg summary with a revision, like `FactionEffects`;
- shell/controller: keeps the registry in sync for the active system, parked systems, saved
  systems and (for unopened systems) the seeded spaceport defaults;
- `SystemEconomy`: reads the registry during `refresh()` and adds its revision to the cache key.

---

## 3. Locked Decisions

1. **Cover the catalog, exclude rubble.** Every PF2e structure id gets a development template
   except `rubble`; `rubble` becomes a development status (`ruin`/`derelict`) instead.
2. **One template per PF2e concept in this pass.** 1:1 template ids are easier to audit and
   let each template carry its own icon/effect without an upgrade-chain resolver. Shared effect
   profiles avoid duplicated numbers.
3. **Effects are derived, not stored.** `DevelopmentDef.effects` is the only authoring input;
   `SystemDevelopment` does not persist computed deltas. The system ledger stores a breakdown
   for observability only.
4. **Only active developments count.** `planned`, `construction`, `derelict` and `ruin` give
   zero; `damaged` gives 50% (configurable in one helper). `active` gives 100%.
5. **Tier scales the effect.** `outpost = 0.5×`, `station = 1×`, `major = 2×`; absent tier
   defaults to `station`. Tier scaling applies to percent/flat economy values, then the
   per-system caps apply.
6. **Caps and stacking are explicit.** Effects sum across active developments, then clamp at
   the system level. `allowMultiple` templates can stack but never exceed the caps.
7. **One economic owner.** Developments feed `SystemEconomy`; linked PF2e settlement structures
   feed the Kingdom Sheet. `kingdomLink` is informational and never causes the same structure's
   bonus to be applied to both ledgers.
8. **Do not alter FMG `Development.ofCell`.** PF2e buildings do not change the FMG development
   index; that would double-count the existing development factor and alter map generation.
9. **Non-market first.** `SystemEconomy` already skips market states. The first pass applies
   effects only in command and post-scarcity polities; market worlds are unchanged until a
   separate, controlled market bridge is approved.
10. **Physical goods output is deferred.** The first pass changes scalar productivity/capacity,
    not `burg.production` or `Production.regenerate()`. A later phase may add good-tag output
    modifiers without reusing the same development effect in both layers.

---

## 4. Catalog Conversion Plan

### 4.1 Proposed 56 new templates

Existing 23 templates stay. Add one template per remaining PF2e id except `rubble`:

| Group | PF2e structure id(s) → proposed development id(s) |
| :--- | :--- |
| Civic & culture | `palace` → `palace`; `embassy` → `embassy`; `museum` → `museum`; `festivalHall` → `festivalHall`; `theater` → `theater`; `operaHouse` → `operaHouse`; `arena` → `arena`; `gladiatorialArena` → `gladiatorialArena`; `university` → `university`; `menagerie` → `menagerie`; `printingHouse` → `printingHouse`; `orphanage` → `orphanage`; `park` → `park` |
| Faith & memorial | `cathedral` → `cathedral`; `cemetery` → `cemetery`; `sacredGrove` → `sacredGrove` |
| Commerce & finance | `bank` → `bank`; `mint` → `mint`; `generalStore` → `generalStore`; `luxuryStore` → `luxuryStore`; `tradeShop` → `tradeShop`; `guildhall` → `guildhall`; `illicitMarket` → `illicitMarket`; `thievesGuild` → `thievesGuild` |
| Industry & infrastructure | `alchemyLaboratory` → `alchemyLaboratory`; `brewery` → `brewery`; `lumberyard` → `lumberyard`; `secureWarehouse` → `secureWarehouse`; `mill` → `mill`; `stockyard` → `stockyard`; `stonemason` → `stonemason`; `tannery` → `tannery`; `smithy` → `smithy`; `specializedArtisan` → `specializedArtisan`; `stable` → `stable`; `constructionYard` → `constructionYard`; `dump` → `dump`; `bridge` → `bridge`; `pavedStreets` → `pavedStreets`; `sewerSystem` → `sewerSystem`; `magicalStreetlamps` → `magicalStreetlamps` |
| Military & justice | `barracks` → `barracks`; `garrison` → `garrison`; `militaryAcademy` → `militaryAcademy`; `wallWooden` → `woodenShielding` |
| Health & residence | `herbalist` → `herbalist`; `mansion` → `mansion`; `nobleVilla` → `nobleVilla` |
| Arcane | `arcanistsTower` → `arcanistsTower`; `magicShop` → `magicShop`; `occultShop` → `occultShop` |
| Hospitality | `inn` → `inn`; `tavernDive` → `tavernDive`; `tavernPopular` → `tavernPopular`; `tavernLuxury` → `tavernLuxury`; `tavernWorldClass` → `tavernWorldClass` |

Total: **56 new + 23 existing = 79 templates**, covering **75 unique PF2e structures**
(duplicates such as `library`/`waterfront` remain intentional). `rubble` is the sole exclusion.

### 4.2 Catalog metadata additions

Extend `DevelopmentDef` with:

```ts
export interface DevelopmentDef {
  // existing fields…
  effectProfile?: string;        // named profile in development-effect-profiles.ts
  effects?: DevelopmentEffects;  // optional per-template override
  requiresCapital?: boolean;     // e.g. palace / some civic seats
  source?: "core" | "companion" | "astral"; // gladiatorialArena/printingHouse use companion
}
```

- A named **effect profile** keeps 56 templates manageable; every template points at a profile
  and overrides only what makes it distinct.
- `source: "companion"` marks `gladiatorialArena` and `printingHouse` without hiding them.
- `requiresCapital` is a soft validation/tag for creation; it does not block manual placement.
- All templates use existing `icon-*` classes or text glyphs. `hospital` keeps `icon-hospital`
  (`✚`). No `icon-building`, `icon-industry` or `icon-question` references remain.
- New template ids are camelCase; `kingdomStructureId` holds the exact PF2e id (or `undefined`
  for `mine`-style Astral-only templates).

### 4.3 Coverage test

Add `src/data/developments.test.ts`:

```text
for every id in STRUCTURES:
  expect(id === "rubble" || DEVELOPMENTS.some(def => def.kingdomStructureId === id))
```

Also assert:

- unique development ids and unique `(kingdomStructureId, template id)` entries;
- every `effectProfile` exists;
- every `kingdomStructureId` exists in `STRUCTURES_BY_ID`;
- every icon is an existing `icon-*` class or supported glyph.

---

## 5. Development Economy Model

### 5.1 Effect structure

Replace the placeholder `DevelopmentEffects` fields with ledger-aligned fields:

```ts
export interface DevelopmentEffects {
  /** Scalar production: multiplies gross productivity. */
  productivityPct?: number;
  /** Fixed capacity/day, for assets that are not people-scaled. Use sparingly. */
  capacityFlat?: number;

  /** Percentage points added to the 0–100 corruption tendency before the friction rate. */
  corruptionPoints?: number;
  /** Additive adjustment to the polity profile's admin friction rate. */
  adminFrictionDelta?: number;
  /** Multiplier delta on the reach penalty: -0.1 reduces reach friction by 10%. */
  reachPct?: number;
  /** General additive friction rate, capped by MAX_FRICTION. */
  frictionRateDelta?: number;

  /** Multiplier deltas on local upkeep components. */
  populationUpkeepPct?: number;
  infrastructureUpkeepPct?: number;
  /** Flat capacity/day added to local garrison and station upkeep. */
  garrisonUpkeepFlat?: number;
  stationUpkeepFlat?: number;
  /** General additive local upkeep; reserved for unusual effects. */
  upkeepFlat?: number;

  /** Additive local unrest after the profile multiplier, in 0..1 units. */
  unrestFlat?: number;
  /** Multiplier delta on shortage/size unrest before adding faction unrest. */
  unrestPct?: number;

  /** Additive access after accessFromParts, in 0..1 units. */
  accessFlat?: number;
  /** Additive infrastructure provision fed into accessFromParts. */
  infrastructureProvision?: number;

  /** Added to the local stockpile cap in days (feeds the stockpile phase). */
  stockpileDays?: number;
}
```

Sign convention: negative `productivityPct`/`capacityFlat` are allowed; negative
`populationUpkeepPct`/`infrastructureUpkeepPct` reduce upkeep; negative `unrestFlat` reduces
unrest; negative `corruptionPoints` reduces corruption. All values are base values for
`tier = station`; scale by `outpost 0.5 / station 1 / major 2`.

### 5.2 Effect profiles (starting points)

Profiles live in `src/data/development-effect-profiles.ts`. These are calibration anchors, not
final balance:

| Profile | Used for | Main effect keys |
| :--- | :--- | :--- |
| `civic` | palace, town hall, administrative center, embassy, orphanage | `adminFrictionDelta -0.015`, `unrestFlat -0.015`, `accessFlat +0.01` |
| `culture` | museum, theater, opera house, festival hall, arena, printing house | `unrestFlat -0.015`, `accessFlat +0.02` |
| `faith` | shrine, temple, cathedral, cemetery, sacred grove | `unrestFlat -0.02`, `accessFlat +0.01` |
| `health` | hospital, herbalist | `unrestFlat -0.01`, `accessFlat +0.015`, `populationUpkeepPct -0.01` |
| `trade` | marketplace, general store, luxury store, trade shop, guildhall | `productivityPct +0.02`, `accessFlat +0.02` |
| `finance` | bank, mint | `productivityPct +0.01`, `corruptionPoints -2`, `accessFlat +0.01` |
| `industry` | foundry, refinery, smithy, alchemy lab, tannery, artisan | `productivityPct +0.03`, `infrastructureUpkeepPct +0.01` |
| `extraction` | mine, lumberyard, stonemason, stockyard | `productivityPct +0.04`, `populationUpkeepPct -0.01`, `infrastructureUpkeepPct +0.01` |
| `agriculture` | agricomplex, granary, brewery | `productivityPct +0.03`, `populationUpkeepPct -0.02`, `stockpileDays +7` |
| `logistics` | spaceport, landing pier, shipyard, stable, bridge, paved streets | `reachPct -0.05`, `infrastructureUpkeepPct +0.005` |
| `storage` | secure warehouse, granary, stockyard | `stockpileDays +14`, `infrastructureUpkeepPct +0.005` |
| `reduction` | mill, stockyard, sewer system | `populationUpkeepPct -0.03`, `infrastructureUpkeepPct -0.005` |
| `defense` | bastion, citadel, shielding, barracks, garrison, military academy, defense platform | `garrisonUpkeepFlat +0.15`, `unrestFlat -0.01` |
| `station` | spaceport, shipyard, defense platform | `stationUpkeepFlat +0.20`, `productivityPct +0.02` |
| `vice` | tavern dive, illicit market, thieves' guild | `corruptionPoints +6`, `unrestFlat +0.01`, `productivityPct +0.01` |
| `hospitality` | inn, tavern popular/luxury/world-class | `unrestFlat -0.02`, `accessFlat +0.01` |
| `infrastructure` | sewer system, streetlamps, construction yard, dump, bridge | `reachPct -0.08`, `infrastructureUpkeepPct +0.01` |
| `arcane` | arcanist's tower, magic shop, occult shop | `productivityPct +0.02`, `accessFlat +0.005` |
| `militaryEducation` | academy, university, military academy | `productivityPct +0.02`, `adminFrictionDelta -0.01` |
| `residence` | houses, mansion, noble villa, habitat cluster | `unrestFlat -0.005`, `accessFlat +0.005` |
| `ruin` | ruin site | `unrestFlat +0.01`, `accessFlat -0.01` (optional) |

`rubble` has no profile. A template may override fields; for example `cathedral` can use
`faith` with `unrestFlat -0.03`.

### 5.3 Resolver and caps

New pure module: `src/model/system/development-effects.ts`.

```ts
export interface SystemDevelopmentEffects {
  productivityPct: number;
  capacityFlat: number;
  corruptionPoints: number;
  adminFrictionDelta: number;
  reachPct: number;
  frictionRateDelta: number;
  populationUpkeepPct: number;
  infrastructureUpkeepPct: number;
  garrisonUpkeepFlat: number;
  stationUpkeepFlat: number;
  upkeepFlat: number;
  unrestFlat: number;
  unrestPct: number;
  accessFlat: number;
  infrastructureProvision: number;
  stockpileDays: number;
  lines: DevelopmentEffectLine[]; // per-development contributor for the UI/CSV
}
```

Resolution rules:

- Only developments on the system, `status === "active"` (or `damaged` at 0.5 in a later
  calibration), contribute.
- `tier` scale: `outpost 0.5`, `station 1`, `major 2`; absent tier = `station`.
- Sum each field across active developments.
- Clamp system totals:
  - `productivityPct` ∈ [-0.50, +0.50]
  - `capacityFlat` ∈ [-20, +20] (reserved; mostly 0)
  - `corruptionPoints` ∈ [-25, +30]
  - `adminFrictionDelta` ∈ [-0.10, +0.10]
  - `reachPct` ∈ [-0.50, +0.25]
  - `frictionRateDelta` ∈ [-0.10, +0.10]
  - upkeep percent fields ∈ [-0.50, +0.50]
  - `unrestFlat` ∈ [-0.25, +0.25], `unrestPct` ∈ [-0.50, +0.50]
  - `accessFlat` ∈ [-0.25, +0.25]
  - `infrastructureProvision` ∈ [-0.25, +0.25]
  - `stockpileDays` ∈ [0, +90]
  - `capacityFlat` and flat upkeep fields are additive with sane hard floors.
- `lines` records each development's contribution for the System Capacity breakdown and CSV.

### 5.4 Provider registry

Mirror `FactionEffects` with a per-burg registry:

```ts
// src/model/economy/development-effects.ts
DevelopmentEffects.revision;
DevelopmentEffects.set(burgId, summary);
DevelopmentEffects.forBurg(burgId);
DevelopmentEffects.clear();
```

- `AstralShellController` registers the provider like `setSystemStatResolver`.
- Populate it from:
  1. the active system model;
  2. parked system models;
  3. saved sector systems' `options.developments`;
  4. unopened generated systems: a lightweight default for the seeded spaceport
     (`seedSystemDevelopments`/`spaceportTierFor` logic) so every system pays the basic
     station upkeep even before it is opened.
- Recompute when a development changes, when a system is adopted/saved, and when a sector
  loads. `SystemEconomy.refresh()` includes `DevelopmentEffects.revision` in its cache key.
- If provider coverage proves fragile, the fallback is a derived `developmentEffects` summary
  persisted on the sector system or burg; that would be a derived cache, never authored data.

### 5.5 `SystemEconomy` formulas

Apply the summary in this order; keep the ledger readable and the breakdown explicit:

```text
development = DevelopmentEffects.forBurg(burg.i)

productivity = BASE_PRODUCTIVITY × developmentFactor × specializationFactor × (1 + development.productivityPct)
gross = peopleMillions × CAPACITY_PER_MILLION × productivity + development.capacityFlat

corruption = clamp(safeCorruption + development.corruptionPoints, 0, 100) / 100
reachRateRaw = REACH_RATE × remoteness × (1 − INFRA_REACH_REDUCTION × infraFactor) × (1 + development.reachPct)
corruptionRateRaw = CORRUPTION_RATE × corruption × (1 − ADMIN_CORRUPTION_REDUCTION × adminFactor)
adminRateRaw = profile.adminFriction + development.adminFrictionDelta
frictionRate = clamp((reachRateRaw + corruptionRateRaw + adminRateRaw + development.frictionRateDelta), 0, MAX_FRICTION)
friction = gross × frictionRate
distributable = max(0, gross − friction + factionCapacity + userAdjustment + simAdjustment)

populationUpkeep = peopleMillions × needsCost × sizeFactor × (1 + development.populationUpkeepPct)
infrastructureUpkeep = peopleMillions × INFRASTRUCTURE_UPKEEP × developmentFactor × (1 + development.infrastructureUpkeepPct)
garrisonUpkeep = existingGarrison + development.garrisonUpkeepFlat
stationUpkeep = existingStation + development.stationUpkeepFlat
totalUpkeep = populationUpkeep + infrastructureUpkeep + garrisonUpkeep + stationUpkeep + development.upkeepFlat

upkeepPaid = min(totalUpkeep, distributable)
shortage = max(0, totalUpkeep − distributable)
net = max(0, distributable − totalUpkeep)
needsMet = totalUpkeep > 0 ? min(1, upkeepPaid / totalUpkeep) : 1
shortageUnrest = (1 − needsMet) × UNREST_SCALE
unrest = clamp(
  (shortageUnrest + sizeUnrest) × profile.unrestMultiplier × (1 + development.unrestPct)
  + factionUnrest + development.unrestFlat,
  0, 1
)
served = clamp(existingServed + development.infrastructureProvision, 0, 1)
access = clamp(
  max(profile.accessFloor, accessFromParts(needsMet, comfort, variety, served, profile.needsFloor))
  + factionAccess + development.accessFlat,
  0, 1
)
stockpileDays = baseStockpileDays + development.stockpileDays
```

`SystemEconomyLedger` gains:

- `development?: SystemDevelopmentEffects` (aggregate + `lines`);
- `prosperityBreakdown.developmentAccess` and `developmentUnrest` (for the existing
  breakdown UI);
- optional friction lines for development reach/corruption/admin contributions so the System
  Capacity waterfall can show them.

`SystemUpkeep.allocateLocal` needs no new goods algorithm: it spends the updated
`upkeepPaid` and records kept deals as it does now.

---

## 6. Impact Matrix — What Each Building Does

Use the effect profiles as the baseline; specific overrides will be calibrated and tested.

| System-economy channel | How developments affect it | Example PF2e conversions |
| :--- | :--- | :--- |
| **Production** | `productivityPct` multiplies people-scaled gross; `capacityFlat` adds non-scaled capacity | Foundry/refinery/smithy/alchemy +%; academy/university +%; bank/mint +%; spaceport/shipyard small +%; mine/agriculture +% |
| **Corruption** | `corruptionPoints` shifts the 0–100 tendency before the corruption friction rate | Thieves' guild, illicit market, tavern dive `+`; bank/mint, admin center, jail `−` |
| **Friction** | `reachPct`, `adminFrictionDelta`, `frictionRateDelta` modify friction components/cap | Bridge, paved streets, spaceport, admin center, embassy, guildhall reduce friction; corruption buildings raise it |
| **Upkeep** | percent modifiers on population/infrastructure; flat garrison/station upkeep | Agricomplex/mill/stockyard/sewer reduce population upkeep; barracks/garrison/bastion add garrison upkeep; spaceport/shipyard/defense platform add station upkeep; streets/sewer/streetlamps add infrastructure upkeep |
| **Unrest** | `unrestFlat` (post-profile additive) and `unrestPct` (pre-profile multiplier) | Shrine/temple/cathedral, hospital, park, culture, civic buildings, popular taverns reduce; drift/vice buildings raise |
| **Access / Prosperity** | `accessFlat` after `accessFromParts`; `infrastructureProvision` adds served infrastructure | Market/store/guildhall/trade, hospital, academy, culture, parks, popular taverns |
| **Stockpile** | `stockpileDays` raises the local stockpile cap once the stockpile phase is implemented | Granary/agricomplex, secure warehouse, stockyard |
| **Market mode** | No change in the first pass; effects are shown but `SystemEconomy` skips market states | All market worlds remain on FMG market |

### 6.1 Corruption and global stats

`corruptionPoints` is applied in the system economy's corruption/friction calculation. It does
not mutate `Corruption.getTendency` globally in the first pass. If the development's corruption
should also affect province Stability/Corruption displays, expose the resolver through a shared
`DevelopmentEffects` input in a later phase; do not patch `Corruption` from the editor.

### 6.2 Kingdom links

A development with `kingdomLink` still contributes its development effects to `SystemEconomy`.
The linked PF2e structure continues to contribute only to the Kingdom Sheet. This is a
different ledger, not a double count. If a later bridge makes settlement structures feed
`SystemEconomy`, linked developments must not also apply their effects; resolve the owner by
`kingdomLink` before that bridge is enabled.

### 6.3 Physical goods production

The first pass changes the scalar system ledger. `Production.regenerate()` and
`burg.production` stay untouched. Optional later phase:

- add `goodsOutputPct` keyed by good tag or good id;
- apply in `Production.regenerate` or a post-run multiplier, capped;
- never use the same `productivityPct` in both the physical goods run and the system ledger.

This avoids double-counting while still giving industry developments a meaningful production
impact in the first pass.

---

## 7. Conversion Phases

### Phase 5A — Catalog coverage (no economy behavior change) — ✅ shipped

- Extend `DevelopmentEffects` type and add `effectProfile`, `requiresCapital`, `source` fields.
- Add `src/data/development-effect-profiles.ts`.
- Add the 56 new development templates and their icons/effects profiles.
- Add `developments.test.ts` coverage: 75 PF2e ids mapped, `rubble` explicitly excluded.
- Update wiki/plan tables for the new template list.
- Gate: `tsc`, full unit suite, no ledger numbers changed.

### Phase 5B — Effect resolver and provider — ✅ shipped

- Add pure `resolveDevelopmentEffects` with tier scaling, status filtering, caps and `lines`.
- Add the `DevelopmentEffects` registry (revision, per-burg, clear).
- Register the shell provider from active, parked, saved and default-seeded systems.
- Add `SystemEconomyLedger.development` and breakdown fields without changing formulas yet
  (or behind a feature flag if calibration needs staging).
- Gate: resolver/provider tests; market state still untouched.

### Phase 5C — System economy integration — ✅ shipped

- Apply the formulas in §5.5 to `SystemEconomy` and `SystemUpkeep`.
- Add development lines to the System Capacity dialog / Economy overview / CSV.
- Add the Developments Editor effects summary and tooltip.
- Add `SystemEconomy` tests with fixture developments:
  - production, corruption/friction, upkeep components, shortage/net, unrest/access,
  - tier scaling, status, multiple copies, caps,
  - market skip, post-scarcity floors,
  - linked settlement structure does not double count.
- Gate: full suite, calibrated values, docs updated.

### Phase 5D — Development setting-pack reskin — ✅ shipped

- Add a `developments` group to `Vocabulary`, `CORE_VOCABULARY` and `terms.ts` (`developmentName`).
- Resolve names in this order: pack `vocabulary.developments[id]` → shared core
  `developments[id]` → linked `kingdomStructureId` via `structureName(...)` → catalog `def.name`.
- Add explicit core development names only where the linked structure's word is wrong
  (`spaceport`, `researchOutpost`, `refinery`, `habitatCluster`, etc.).
- Keep authored `SystemDevelopment.name` overrides authoritative; reskinning never overwrites a
  custom name.
- Wire `developmentName()` through the Developments Editor, installation tooltips/summary names,
  and details/effect previews.
- Tests: `astralTrek` `smithy` → Machine Shop, `tannery` → Synthetics Plant; `grimdark` →
  Manufactorum / Corp-Rendering Vat; fantasy falls back to Smithy / Tannery; pack overrides
  resolve.

### Phase 5E — Optional later bridge

- Physical goods output modifiers per good/tag.
- Local stockpile cap application once stockpile persistence lands.
- Market-mode bridge (only if explicitly chosen).
- Stability/Corruption display integration for development corruption.

---

## 8. File Impact

| Area | File |
| :--- | :--- |
| Effect type / catalog metadata | `src/types/development.ts` |
| Effect profiles | `src/data/development-effect-profiles.ts` (new) |
| Catalog conversion | `src/data/developments.ts` |
| Development setting vocabulary | `src/data/settings/types.ts`, `core-sci-fi.ts`, `terms.ts`, pack files |
| Development vocabulary tests | `src/data/settings/vocabulary.test.ts` |
| Pure resolver | `src/model/system/development-effects.ts` (new) |
| Per-burg provider | `src/model/economy/development-effects.ts` (new) |
| System ledger | `src/model/economy/system-economy.ts` |
| Local upkeep | `src/model/economy/system-upkeep.ts` |
| Shell provider sync | `src/shell/shell-state.ts` |
| Development editor impact preview | `src/shell/tabs/system-developments-editor.ts` |
| System Capacity / economy breakdown | `src/controllers/economy/entities/economy-overview.ts` |
| Star Systems overview / CSV | `src/controllers/astral-systems.ts` |
| Tests | `src/data/developments.test.ts` (new), `src/model/system/development-effects.test.ts` (new), `src/model/economy/system-economy.test.ts`, `src/controllers/economy/entities/economy-overview.test.ts` |

---

## 9. Risks and Open Questions

### Risks

- **Provider coverage:** the sector economy runs over all burgs, while system models live in
  the active/parked/saved system layer. Missing unopened systems would undercount station
  upkeep and port effects. The provider must cover saved and default-seeded systems.
- **Existing spaceport seeding:** every inhabited system already has a generated spaceport;
  giving spaceport an `effects` profile changes every non-market ledger. Calibrate against
  existing `system-economy.test.ts` fixtures and update expectations deliberately.
- **Double counting:** do not combine development effects with FMG `Development.ofCell`, PF2e
  Kingdom item bonuses, or physical goods output.
- **Runaway stacking:** `allowMultiple` templates (mine, habitat, academy, etc.) can stack;
  per-system caps are mandatory.
- **Corruption source of truth:** system ledger corruption vs global `Corruption`/Stability
  displays; start with the ledger and share later.
- **Market mode:** any attempt to apply effects to FMG market worlds needs a separate design;
  the simple approach risks double-counting market income and kingdom structures.
- **UI noise:** 79 templates in the picker require search/filter and concise effect summaries.

### Open questions

1. Should `rubble` be a status on another development, or a `ruinSite`/`ruined` variant with no
   template? Current recommendation: no template; use `status: "ruin"` and `ruinSite`.
2. Should `palace` require the `capital` flag at placement? Soft validation yes; free GM
   placement no.
3. Should `wallWooden` be a separate `woodenShielding` template or a lower tier of `shielding`?
   Recommendation: separate template for 1:1 auditability; both can use the `shielding` tag.
4. Should factories/mills use `productivityPct` only, or also add physical good output later?
   First pass: scalar only.
5. Should the seeded spaceport have a nonzero `stationUpkeepFlat` immediately, or a smaller
   starter effect while tests/calibration settle? **Decided in Phase 5C:** the seeded spaceport
   uses the normal `station` profile by tier (outpost 0.1 / station 0.2 / major 0.4 station
   upkeep plus 1% / 2% / 4% productivity).
6. Should corruption from developments appear on the province Corruption display immediately,
   or only in the system ledger? Recommendation: system ledger first.
7. Do we want a market-mode bridge at all, or keep market worlds governed by FMG market and
   the Kingdom Sheet only?

---

## 10. Recommended MVP

Ship **Phase 5A + 5B + 5C + 5D**:

- all 75 non-rubble PF2e structures represented by development templates;
- a structured effect catalog and pure resolver;
- a per-burg provider with spaceport defaults;
- full non-market `SystemEconomy` integration;
- setting-pack vocabulary for development names (falling back through `kingdomStructureId`);
- System Capacity and Developments Editor effect breakdown;
- no physical-goods mutation and no market bridge yet (Phase 5E optional).

That gives the broadest conversion with the least risk and leaves physical production, local
stockpiles, market worlds and global Corruption/Stability integration as clean follow-ups.

---

## 11. Phase 5A completion record (2026-12-17)

**Shipped files**

- `src/types/development.ts` — ledger-aligned `DevelopmentEffects`; `DevelopmentDef`
  `effectProfile`, `effects`, `requiresCapital`, `source`; added the `infrastructure` category.
- `src/data/development-effect-profiles.ts` — 24 starting profiles.
- `src/data/developments.ts` — 56 new templates, **79 total**, covering **75 unique PF2e
  structures**; `DEVELOPMENT_EXCLUDED_STRUCTURES = ["rubble"]`; companion flags on
  `gladiatorialArena` and `printingHouse`; `requiresCapital` on `palace`.
- `src/data/developments.test.ts` — unique ids, full PF2e coverage, valid structure links,
  valid effect profiles, valid icon classes, companion/capital metadata.

**Behaviour**

- No economy formula reads `DevelopmentEffects` yet; `SystemEconomy` is unchanged.
- Existing 23 templates gained effect profiles; no runtime behavior changed.
- Icons use existing font classes; `hospital` retains `icon-hospital` (`✚`).

**Verification**

- `npx tsc --noEmit` clean; Biome clean on touched files.
- Targeted catalog/model tests **22 passed**; full suite **489 files / 5,766 tests passed**.

---

## 12. Phase 5B completion record (2026-12-17)

**Shipped files**

- `src/model/system/development-effects.ts` — pure `resolveDevelopmentEffects` with
  `DEVELOPMENT_STATUS_SCALE` (active 1, damaged 0.5, inactive 0), `DEVELOPMENT_TIER_SCALE`
  (outpost 0.5, station 1, major 2), `DEVELOPMENT_EFFECT_CAPS`, `DevelopmentEffectLine` and
  `SystemDevelopmentEffects`.
- `src/model/economy/development-effects.ts` — `DevelopmentEffects` registry (`revision`,
  `set`, `forBurg`, `entries`, `clear`).
- `src/model/system/system-developments.ts` — `defaultSeededDevelopments` for unopened systems
  (seeded spaceport by tier plus legacy FMG flags).
- `src/shell/shell-state.ts` — provider sync from active, parked, saved `options.developments`
  and default-seeded unopened systems; cache key avoids redundant registry writes.
- `src/model/economy/system-economy.ts` — `revision` in the cache key; ledger gains
  `development` and `prosperityBreakdown.developmentAccess/developmentUnrest` without changing
  any formula.

**Behaviour**

- Economy formulas and market skips are unchanged; Phase 5C will consume the summary.
- Every non-removed sector burg gets a registry entry when a sector pack exists.

**Verification**

- `npx tsc --noEmit` clean; Biome clean on touched files.
- Resolver/registry/economy/shell provider tests **37 passed**; full suite **492 files / 5,777 tests passed**.

---

## 13. Phase 5C completion record (2026-12-17)

**Shipped files**

- `src/model/economy/system-economy.ts` — applies §5.5 development effects to productivity,
  gross, corruption/reach/admin/general friction, population/infrastructure/garrison/station/
  general upkeep, unrest, access/infrastructure provision and `stockpileDays`. Friction
  breakdown gains an optional `development`/`developmentRate` component; upkeep gains optional
  `general`. Market states remain skipped.
- `src/model/economy/system-upkeep.ts` — local allocation still buys goods first and pays
  infrastructure, then pays remaining flat development upkeep from the local budget.
- `src/ui/development-effects-view.ts` — shared effect labels, sign/unit formatting, tone and
  aggregate/contributor tooltip text.
- `src/controllers/economy/entities/economy-overview.ts` — System Capacity dialog shows
  development friction, general upkeep, development prosperity/unrest lines and a
  per-development contribution block; System Capacity CSV adds development and upkeep rows.
- `src/controllers/astral-systems.ts` — Star Systems CSV adds a **Development Effects** column
  and non-market gross tooltips include the effect summary.
- `src/shell/tabs/system-developments-editor.ts` — per-row **Effects** column/tooltip, footer
  system-effects summary/tooltip, live status/tier effect refresh and an Effects CSV column.

**Verification**

- `npx tsc --noEmit` clean; Biome clean on touched files.
- Targeted economy/editor/overview tests **61 passed**; full suite **492 files / 5,789 tests passed**.

---

## 14. Phase 5D completion record (2026-12-17)

**Shipped files**

- `src/data/settings/types.ts` — `Vocabulary.developments`.
- `src/data/settings/core-sci-fi.ts` — explicit core development names where the linked
  structure word is semantically wrong (`spaceport`, `shielding`, `civicCore`, `drift`,
  `habitatCluster`, `refinery`, `researchOutpost`, `shipyard`, `defensePlatform`,
  `agricomplex`, `observatory`, `archive`, `detentionComplex`, `ruinSite`,
  `woodenShielding`).
- `src/data/settings/grimdark.ts` — development overrides `smithy: Manufactorum`,
  `tannery: Corp-Rendering Vat`.
- `src/data/settings/terms.ts` — `developmentName(id, fallback?, settingId?)` with documented
  precedence.
- `src/model/system/development-effects.ts`, `src/model/system/system-developments.ts` —
  effect contributor lines and `resolveInstallationSummary` names use `developmentName`.
- `src/shell/tabs/system-developments-editor.ts`, `src/shell/tabs/system-editors.ts` —
  template picker, rows, effect previews and region/belt/structure development names reskinned;
  authored names untouched.
- `src/shell/shell-state.ts` — registry sync also reacts to setting changes so effect line
  names refresh.

**Verification**

- `npx tsc --noEmit` clean; Biome clean on touched files.
- Targeted vocabulary/model/editor/economy tests **66 passed**; full suite **492 files / 5,792 tests passed**.