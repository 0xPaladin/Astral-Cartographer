# Plan — Wildland system economy: gated offworld big-ticket trade and dynamic world bridge

Updated: 2026-12-10. **Status: Phases 1–5 shipped; Phase 6 next.**

Complements [region-economy.md](region-economy.md), which handles top-down Auto (`auto` / `sectorColony`)
snapshots. This plan covers **non-auto (wildland) systems** (`nearFuture`, `swordAndPlanet`,
`shattered`), where the system is the primary canvas while any individual world can be promoted and
developed in full FMG without causing system ↔ world disagreement.

Inputs: [region-economy.md](region-economy.md), [system-region-generation.md](system-region-generation.md),
[system-society-stats.md](system-society-stats.md), `src/model/system/system-economy.ts`,
`src/model/system/region-goods.ts`, `src/model/system/region-generator.ts`,
`src/model/system/region-bridge.ts`, `src/model/system/system-society.ts`,
`src/model/system/system-structures.ts`, `src/model/economy/corruption.ts`,
`src/shell/tabs/system-editors.ts`, `src/shell/tabs/region-economy.ts`.

## 0. Design principles

1. **Story of qualitative niches, underpinnings of a Spaceport Gateway.** System and region
   layers never invent fake daily unit ledgers (`production`, `demand`, `stock`, `trade.units`) that
   contradict FMG's full recipe/deposit simulation. They track **named goods** (`produces`,
   `needs`, `exportGoods`, `importGoods`) plus **prosperity** and **corruption** scores.
2. **Big-ticket offworld trade only.** Bulk staples (`grain`, `wood`, `stone`, `cattle`, etc.)
   clear locally inside a body's region graph. Only compact, rare, high-value, or cutting-edge
   goods travel offworld between bodies, belts, and stations.
3. **Gated offworld routes.** Interplanetary trade is gated by regime, orbital/spaceport
   capability, gravity-well transfer cost, and good `value / carriage` ratio.
4. **Dynamic world ↔ system sync.** Promoting or editing one world in full FMG writes measured
   qualitative exports/needs, prosperity, and corruption back to its `WorldRegionMap`, then runs
   a fast (`< 1 ms`) system-wide offworld reconciliation across gateways so neighboring worlds, belts,
   and stations react immediately—without running full FMG on every body.
5. **No `PackedGraph` in system/region evaluation.** Unpromoted bodies and system-level
   reconciliation run purely over `WorldRegionMap`, `BeltSociety`, and `SystemStructure` records.

## 1. Review of `09b69e79` and where Auto vs Wildland diverge

Commit `09b69e79` (and `ce2740be`–`b96a0523`) established the Auto split:

- **Auto (`auto` / `sectorColony`)**: Copies `OriginBurgEconomy` from the sector burg, distributes
  unit flows and sector deposits across regions via `distributeSystemEconomy()`, rolls region
  prosperity up to polities/worlds, isolates the surface economy (`source: "system"`), and hides the
  local `Region Goods` / `Region Markets` / `Region Economy` sheets in favor of `System Goods` and
  `System Regions`.
- **Wildlands (`nearFuture` / `swordAndPlanet` / `shattered`)**: Currently still run the older
  per-body numeric ledger (`buildRegionEconomy()` in `src/model/system/region-generator.ts`), have
  no system-wide inter-body/belt/station economy, no offworld gating, no regional corruption score,
  and no dynamic propagation to other bodies when one world is edited in FMG.

This plan replaces the old numeric wildland ledger with a **two-tier qualitative + gateway model**
that aligns with `system-economy.ts` and `system-editors.ts`.

## 2. Data model

### 2.1 Big-ticket good classification (`src/model/system/region-goods.ts`)

Extend `RegionGood` with surface carriage and offworld eligibility derived from `GOODS_DATA` and
`ASTRAL_GOODS_DATA`:

```ts
export interface RegionGood {
  // existing: id, name, unit, kind, tags, value, demand, icon, color, surfaceName, regimes
  carriage: number;       // from surface catalog (default 1)
  offworld: boolean;      // true when compact/high-value and eligible for offworld routes
}
```

Eligibility rule (`isOffworldGood(good)`):

- `false` if `tags` includes `"bulky"`, **except** in `nearFuture` for orbital/zero-g-only hops
  (belt ↔ station) where `"fuel"` / `"mineral"` / `"survival"` bulk may move without a planetary
  gravity well.
- `true` when `tags` includes any of `"compact"`, `"rare"`, `"cutting-edge"`, `"astronautic"`,
  `"maltech"`, or `value / Math.max(carriage, 0.1) >= 8`.
- `swordAndPlanet` offworld-eligible goods focus on high-value compact/luxury/relic items
  (`exoticJewels`, `wine`, `arms`, `cloth`, plus `scrap`/`medicineAdvanced` when an active
  relay/port unlocks them).

### 2.2 Region qualitative fields (`src/model/system/world-regions.ts`)

Extend `WorldRegion` and `RegionEconomy` (reusing `economyRole` added in `ce2740be`):

```ts
export interface WorldRegion {
  // existing: id, name, x, y, lon, lat, areaKm2, suitability, terrain, resource,
  //           exportGoods, importGoods, economyRole, prosperity, product, ...
  produces?: RegionGoodId[];     // named goods generated locally (terrain, site, or measured)
  needs?: RegionGoodId[];        // named goods needed locally (role, HI, dev, or measured)
  corruption?: number;           // 0–1 regional corruption score
  offworldLinks?: string[];      // partner body/belt/structure ids served through this port
}

export interface RegionEconomy {
  regime: SystemCultureRegime;
  source?: "generated" | "system" | "wildland";
  goods: RegionGoodId[];
  markets: string[];             // market region ids (with port regions marked economyRole = "port")
  trade: WorldTradeFlow[];       // intra-world qualitative links (units optional/omitted for wildlands)
  measured: boolean;
}
```

Numeric `production`, `demand`, and `stock` remain optional for Auto snapshots and legacy authored
maps; new wildland generation (`source: "wildland"`) populates qualitative lists + `prosperity` +
`corruption` without fabricating unit amounts.

### 2.3 System offworld gateway contract (`src/model/system/system-society.ts` & `system-economy.ts`)

Add an offworld economy state on `SystemSociety` (derived deterministically and refreshed dynamically
when bodies/belts/structures change or a world surface is measured):

```ts
export interface OffworldGateway {
  nodeId: string;                     // bodyId, beltId, or structureId
  kind: "body" | "belt" | "structure";
  name: string;
  orbitAU: number;
  gravityCost: number;                // 0 for belts/zero-g stations; scaled by body gravity/radius
  offworldCapable: boolean;           // gate result
  gateReason: string;                 // e.g. "active spaceport", "orbital station", "locked (no port)"
  gatewayRegionIds: string[];         // port region ids on bodies
  exports: RegionGoodId[];            // big-ticket surpluses offered offworld
  imports: RegionGoodId[];            // big-ticket needs sought offworld
  measured: boolean;                  // true when backed by a promoted FMG surface
}

export interface OffworldTradeRoute {
  fromId: string;
  toId: string;
  goodId: RegionGoodId;
  cost: number;                       // orbital transfer + gravity wells
}

export interface SystemOffworldEconomy {
  gateways: Record<string, OffworldGateway>;
  routes: OffworldTradeRoute[];
}
```

## 3. Gating rules

Offworld trade between system nodes is gated at three levels:

### 3.1 Node capability gate (`canTradeOffworld`)

| Regime | Bodies | Belts | Structures (`SystemStructure`) |
| :--- | :--- | :--- | :--- |
| `nearFuture` | Open for any settled body (`HI <= 4`, or `role !== "ruins"` with `population > 0`) | Open when claimed by a polity/syndicate | Open when `status === "active"` |
| `swordAndPlanet` | **Closed by default.** Opens only if anchored by an `active` `station` / `orbital` / `ringworld`, OR a body reaches high-tech/ether-ship threshold (`development >= 60` or `regionMap.measured` with astronautic/relic port) | Closed unless an `active` structure anchors the belt or a core world is unlocked | Open when `status === "active"` |
| `shattered` | **Sparse / relic-gated.** Opens if body has `sealed-habitat` site, `cradle` / `colony_multi` with `development >= 45`, or an anchored `active` structure. `ruins` bodies cannot import, but active `station` / `mining` / `trade_hub` nodes can extract `scrap` from them | Open when claimed and `active` `mining` / `waystation` / `trade_hub` exists | Open when `status === "active"` (`trade_hub`, `waystation`, `shipyard`, `citadel`, `mining`) |

Nodes failing the gate remain active **locally** (world-only economy) and display their `gateReason`
in the inspector and System Goods/Regions views.

### 3.2 Good & transfer cost gate

Between two gated gateways $A$ and $B$:

1. **Good eligibility**: `isOffworldGood(good)` must be `true`.
2. **Transfer cost**:
   $$\text{cost}(A, B) = |\text{orbitAU}_A - \text{orbitAU}_B| \cdot k_{\text{orbit}} + \text{gravityCost}(A) + \text{gravityCost}(B)$$
   - Belts and `zero_g` / `spin` stations: `gravityCost = 0`.
   - `lunar` / `icy_moon`: low `gravityCost`; `martian` / `volcanic`: moderate; `terran`: high.
   - An active `orbital` or `body`-anchored `station` (`trade_hub` / `waystation`) halves `gravityCost`
     for its parent body (acting as an orbital elevator/transfer hub).
3. **Value threshold**: `good.value >= cost(A, B) * OFFWORLD_VALUE_THRESHOLD`. High-gravity `terran`
   worlds only clear very high-value compact goods (`electronics`, `medicineAdvanced`, `exoticJewels`,
   `scrap`), while belts/stations/moons can trade mid-value compact goods (`partsBasic`, `toolsBasic`).

## 4. Qualitative regional economy + prosperity & corruption

### 4.1 Per-body qualitative pass (`buildWildlandRegionEconomy`)

Run during `generateRegionMap` for wildlands (`!usesSystemEconomy(regime)`), deterministic per
`${map.seed}/${map.bodyId}/economy`:

1. **Produces (`region.produces`)**: Pick primary terrain good + burg site good (plus optional
   secondary good on high-suitability regions), filtered to `regionGoodsForRegime(regime)`.
2. **Needs (`region.needs`)**: Derive qualitative needs without unit counts:
   - Baseline staples (`food`, `utilities` coverage) from regime catalog.
   - Hostile/low-HI needs: `HI >= 3` or `sealed` terrain adds `fuelCells` / `colonialSupplies` /
     `medicineAdvanced`.
   - Industrial/military needs: `cradle` / `colony_multi` or `development >= 45` adds
     `metalCommon` / `partsBasic` / `electronics` / `arms` / `smallArmsProjectile`.
3. **Ports (`economyRole = "port"`)**: Pick 1 (or 2 on large `cradle`/`colony_multi` worlds)
   gateway region(s), preferring `sealed-habitat`, `harbor`, or the capital.
4. **Intra-world matching**: Market regions (burg-bearing regions) pool `produces` from attached
   rural regions and clear matching `needs` over `map.routes` (by name, no units). Remaining
   unmatched local `produces` (that are offworld-eligible) become gateway `exports`; remaining
   unmatched offworld-eligible `needs` become gateway `imports`.
5. **Non-planetoids (`BeltSociety`, `StructureSociety`)**: Assign qualitative `produces`/`needs`
   directly from belt composition (`metallic` → `metalCommon`/`rare`, `icy` → `fuelCells`,
   `debris` → `scrap`) and station role (`mining`, `shipyard`, `trade_hub`, `habitat`, `research`).

### 4.2 Regional prosperity (0–1)

For unmeasured wildland regions:

```
localCoverage    = fraction of local non-offworld needs met within reachable market cluster (0–1)
offworldCoverage = fraction of offworld needs cleared via gated SystemOffworldEconomy routes (0–1)
access           = 1.0 for port/market regions, 0.85 for route-connected rural, 0.65 isolated
suitabilityNorm  = region.suitability / 100
prosperity       = clamp(0.45 * localCoverage + 0.25 * offworldCoverage + 0.15 * access + 0.15 * suitabilityNorm, 0, 1)
```

- When a body is **gated off** from offworld trade and lacks critical survival/high-tech goods
  locally (`HI >= 3` without local `medicineAdvanced` / `fuelCells`), `offworldCoverage = 0`
  naturally depresses prosperity.
- Polity and body `prosperity` roll up people-weighted from regions (matching `system-society.ts`).

### 4.3 Regional corruption (0–1)

Mirror FMG's province corruption model (`src/model/economy/corruption.ts`: baseline × remoteness ×
diversity, curbed by governance/development) on the `WorldRegionMap`:

1. **Polity baseline (`baseCorruption`)**:
   - By polity `kind`: `syndicate` (`0.45`), `charter` (`0.35`), `possession` (`0.30`), `house`
     (`0.25`), `nation` (`0.18`), `freehold` (`0.15`), frontier/unclaimed (`0.30`).
   - Regime modifier: `shattered` (`+0.15`), `swordAndPlanet` (`+0.05`), `nearFuture` (`+0`).
2. **Remoteness (`remoteness`, 0–1)**:
   - Distance from the region to its polity's capital region on the body; if the polity's
     `originBodyId !== bodyId` (an offworld `charter` or `possession`), add an offworld distance
     component (`+0.25` when gated, `+0.4` when isolated).
3. **Cultural diversity (`diversity`, 0–1)**:
   - `0` when `region.cultureId === polity.cultureId`; `0.5` when different or mixed.
4. **Trade chokepoint & administrative curb**:
   - `"port"` regions with active offworld trade add a small rent-seeking term (`+0.05` to
     `+0.12` for `charter`/`syndicate` monopolies).
   - High `development` and polity `stability` curb effective corruption (up to 40% reduction at
     high development in `nation`/`freehold` polities).
5. Roll up people-weighted `corruption` into each `SystemPolityRecord.profile.corruption` and
   `BodySociety.profile.corruption` (fixing the current `corruption = 0` placeholder for wildlands).

## 5. Dynamic bidirectional surface bridge

### 5.1 System → World on surface generation (`seedSurfaceEconomy`)

When a wildland body is promoted to a full FMG surface in `src/bridge/orogen-pipeline.ts`:

1. **Deposit & production bias (pre-`Goods.generate()` or `Goods.regenerate()`)**:
   - Map each region's qualitative `produces` / `exportGoods` via `surfaceGoodNameFor(id)` to
     surface `Good` records.
   - Bias deposit placement or cell biome multipliers toward the region map's named surpluses so the
     full FMG world naturally produces what the region map promised.
2. **Offworld gateway market orders (`seedSurfaceEconomy` + `Production.produce()`)**:
   - Read the system's `SystemOffworldEconomy` routes targeting this body's `gatewayRegionIds`.
   - Map the body's **spaceport/capital burg** to its FMG `Market`.
   - Inject external offworld quotes/orders on that gateway market (or virtual foreign `deals`
     scoped to big-ticket goods):
     - **Offworld imports** reachable from partner bodies/belts/stations increase supply / lower
       import scarcity at the spaceport market.
     - **Offworld exports** demanded by partner bodies/belts/stations add external buy demand at
       good prices for the spaceport's big-ticket exports.
   - Because Auto's `OriginBurgEconomy` already uses a clean `Good` key/quote contract, reuse the
     same record shape for wildland offworld gateway quotes.

### 5.2 World → System after surface run or edits (`summarizeSurfaceIntoRegions`)

When `Production.produce()`, `Taxes.collect()`, or user edits run on a promoted wildland world:

1. **Qualitative surplus & deficit extraction**:
   - `produces` / `exportGoods`: surface goods with positive net `burg.production` or net `SELL`
     deals on the world, mapped back via `regionGoodIdForSurfaceName()`.
   - `needs` / `importGoods`: surface goods with unmet demand, elevated market price
     (`price > good.value * 1.25`), or net `BUY` deals.
   - Keep `product` from `measureBodyProfile()` for the promoted body's `StatProfile` without
     forcing fake unit counts onto other unpromoted worlds.
2. **Measured scores**:
   - `region.prosperity`: average `pack.cells.prosperity / 100` in the region (existing).
   - `region.corruption`: average `Corruption.ofProvince` / `Corruption.ofCell / 100` in the
     region (new!).
   - Mark `regionMap.economy.measured = true` and `source = "wildland"`.
3. **Dynamic system reconciliation (`reconcileSystemOffworldEconomy`)**:
   - Immediately recompute `SystemOffworldEconomy` across all gateways (this body's newly measured
     gateway + every other body/belt/station's lightweight gateway).
   - Refresh `offworldCoverage`, `prosperity`, `corruption`, and `importGoods`/`exportGoods` on all
     other unpromoted bodies/belts/structures in `SystemSociety`.
   - Result: developing a world in FMG (e.g. building an orbital industry, suffering high
     corruption, or discovering rare alloys) **dynamically updates** offworld trade and prosperity
     across the star system.

## 6. Editors and UI

### 6.1 System Goods (`src/shell/tabs/system-editors.ts`)

Instead of returning empty for wildlands, switch `System Goods` by regime:

- **Auto**: existing snapshot ledger (`LOCAL`, `MFG`, `BUY`, `SELL`, produced/bought/sold units).
- **Wildland**: **System Offworld Goods** table (big-ticket goods only):
  - Columns: Good, Category/Tags (`compact`/`rare`/`cutting-edge`), Value, Producers (bodies/belts/stations
    with `produces`), Importers (bodies/belts/stations with `needs`), Active Routes (count / gated
    status), Source (`Measured` vs `Estimated`).
  - Clicking a good opens its detail dialog showing the gated offworld routes and which hubs are
    blocked by missing ports/tech.

### 6.2 System Regions (`src/shell/tabs/system-editors.ts`)

- Keep the unified `System Regions` table across all worlds in the system.
- Add `Corruption` column (alongside `Prosperity`, hidden-by-default or shown for wildlands) and
  `Offworld` gate/port indicator (`Port` / `Gated` / `Local`).

### 6.3 Wildland region sheets (`src/shell/tabs/region-economy.ts`)

Keep `Region Goods`, `Region Markets`, and `Region Economy` open for wildlands, updated for the
qualitative model:

- **Region Goods**: drop daily unit/stock/price columns for `source: "wildland"`; show **Produced
  By (regions)**, **Needed By (regions)**, **Scope (`Local` vs `Offworld`)**, **Cleared (`Yes` /
  `Blocked`)**, and **Tags**.
- **Region Markets**: show **Market Region**, **Gateway Role (`Port` / `Market`)**, **Produces**,
  **Needs**, **Unmet Needs**, **Prosperity**, **Corruption**, and **Offworld Links**.
- **Region Economy**: show qualitative **Produces / Exports**, **Needs / Imports (Local vs
  Offworld)**, **Offworld Gate Status**, **Prosperity**, and **Corruption breakdown** (baseline,
  remoteness, diversity, chokepoint, curb).

## 7. Phases

1. **Catalog & gating primitives — shipped.** Add `carriage` and `offworld` (`isOffworldGood`) to
   `region-goods.ts`; add `OffworldGateway`, `OffworldTradeRoute`, `SystemOffworldEconomy`, and
   `canTradeOffworld()` / `transferCost()` in a pure `wildland-economy.ts` (or extension of
   `system-economy.ts`). Unit tests for regime good filtering, big-ticket gating, and orbital/gravity
   costs.
2. **Qualitative region economy & corruption — shipped.** Replaced numeric `buildRegionEconomy()` for
   wildlands with qualitative `produces`/`needs`/`exportGoods`/`importGoods`, `"port"` gateway
   selection, regional `prosperity`, and FMG-aligned regional `corruption`. Wired into
   `generateRegionMap()` and `SystemSociety` polity/body profile roll-ups.
3. **System offworld reconciliation — shipped.** Built `reconcileSystemOffworldEconomy(systemSociety)`
   across bodies, belts, and structures; propagated offworld fulfillment and gate status back into
   unpromoted regions' `prosperity`, `importGoods`/`exportGoods`, and `offworldLinks`. Added unit
   tests for `nearFuture`, `swordAndPlanet` (closed until structure/tech unlock), `shattered`
   (`ruins` scrap extraction via active stations), and measured-surface preservation.
4. **Dynamic surface bridge — shipped.** Added `seedWildlandDeposits()` to bias wildland cell
   deposits toward region `produces` and extended `seedSurfaceEconomy()` to inject big-ticket
   offworld supply and export price signals at the spaceport market. Extended
   `summarizeSurfaceIntoRegions()` to write back measured qualitative `produces`/`exportGoods`,
   `needs`/`importGoods`, `prosperity`, and `Corruption` (`0–1`), and wired
   `reconcileSystemOffworldEconomy()` into `shell-state.ts` (`syncWildlandSurface()` on generation,
   regen, and `parkCurrent()`).
5. **Persistence & editors — shipped.** Added `SystemOffworldEconomySchema` and `offworld`
   serialization in `world-persistence.ts` and `system-model.ts` (alongside `produces`, `needs`,
   `corruption`, `offworldLinks`, and `source: "wildland"`). Added Wildland mode to `System Goods`
   (including gateway breakdown dialog) and `Corruption` + `Offworld` columns to `System Regions`
   in `system-editors.ts`. Updated `region-economy.ts` sheets for qualitative wildland rows with
   live refresh subscriptions, plus persistence and shell unit tests.
6. **Docs & polish.** Update [Regional-Map.md](../wiki/Regional-Map.md),
   [system-society-roadmap.md](system-society-roadmap.md), and [Changelog.md](../wiki/Changelog.md).

Each phase runs `tsc`, targeted unit/shell tests, the full unit suite for model phases, and Biome
lint before commit.

## 8. Acceptance criteria

- Wildland regions track named `produces`, `needs`, `exportGoods`, `importGoods`, `prosperity`
  (0–1), and `corruption` (0–1) with no fabricated daily unit counts.
- Only big-ticket goods (`compact`, `rare`, `cutting-edge`, `astronautic`, or high `value/carriage`)
  cross offworld routes; bulk staples remain intra-world.
- Offworld trade is gated by regime, active structures/ports, and orbital + gravity-well transfer
  cost (`swordAndPlanet` stays local until unlocked; `shattered` requires active relays/habitats).
- Promoting or editing a wildland world in FMG measures its actual exports, deficits, prosperity,
  and corruption back to its `WorldRegionMap` and dynamically updates offworld routes and prosperity
  across the rest of the star system in `< 1 ms` without running FMG on other bodies.
- Auto systems (`auto` / `sectorColony`) continue using the sector snapshot model in
  [region-economy.md](region-economy.md) unchanged.
