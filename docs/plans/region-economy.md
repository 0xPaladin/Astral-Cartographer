# Plan — Region economy: system snapshots and wildland markets

Updated: 2026-12-10. **Status: Phases 1–6 shipped.**

The region economy has two modes:

- **Auto systems are top-down.** The sector burg's economy is copied down as a snapshot and split
  over the worlds' regions. Nothing rolls back up to the sector.
- **Wildlands keep a local economy.** Near Future, Sword and Planet and Remnant run the lightweight
  region simulation: terrain resources, demand, markets, trade and prosperity.

Inputs: [system-region-generation.md](system-region-generation.md),
[system-society-stats.md](system-society-stats.md),
`src/model/system/world-regions.ts`, `src/model/system/system-economy.ts`,
`src/model/system/system-society.ts`, `src/bridge/system/system-model.ts`,
`src/shell/tabs/system-editors.ts`.
User-facing guide: [Regional Map](../wiki/Regional-Map.md).

## 0. Decisions

1. **Auto is a snapshot, not a simulation.** The star system's Burg Economy (`LOCAL`, `BUY`, `MFG`,
   `SELL`) is copied down when the system is adopted.
2. **One row per good.** The system Goods table lists each good once; the dominant action sets its
   type, and bought/sold columns keep the other flows visible.
3. **Regions make `LOCAL` and `MFG` goods.** Each good is produced in one or two regions on one or
   two worlds, chosen by terrain, site, population and suitability.
4. **Sector deposits follow the good.** The deposit count and the biome mix of the sector deposits
   bias which regions receive the split.
5. **Ports carry trade.** One or two port regions handle the snapshot's `BUY` and `SELL` flows.
6. **Roles drive prosperity.** Ports are higher than the sector baseline, manufacturing average,
   local slightly lower, and everything else lower.
7. **Prosperity flows up locally, not to the sector.** Region prosperity feeds the polity and the
   world. The system profile stays the sector snapshot.
8. **Product flows down.** The body product budget is split over regions by production value.
9. **Wildlands own their economy.** They keep the local goods, markets, trade, sheets and surface
   bridge.
10. **No `PackedGraph`.** The region layer is a typed graph over regions, burgs and routes.

## 1. Data model

### 1.1 Snapshot

`src/types/planetary.ts` carries the snapshot on `SystemOriginContext.economy` and on
`SystemModel.originEconomy`:

```ts
type OriginGoodFlow = "LOCAL" | "BUY" | "MFG" | "SELL";

interface OriginGoodRecord {
  key: string;                 // stable slug of the surface good name
  name: string;
  unit: string;
  kind: "raw" | "manufactured";
  tags: string[];
  value: number;
  icon: string;
  color: string;
  flow: OriginGoodFlow;        // the dominant action
  produced: number;
  bought: number;
  sold: number;
  price?: number;
  stock?: number;
  demand?: Partial<Record<DemandCategory, number>>;
  deposits?: number;           // sector deposit cells
  depositBiomes?: Record<number, number>;
}

interface OriginBurgEconomy {
  burgId: number;
  burgName: string;
  goods: OriginGoodRecord[];
}
```

### 1.2 Regions

`src/model/system/world-regions.ts` adds:

```ts
type RegionEconomyRole = "port" | "mfg" | "local" | "rural";

interface WorldRegion {
  economyRole?: RegionEconomyRole;
  deposits?: Record<string, number>;   // mapped sector deposit counts
  imports?: Record<string, number>;    // units landed through a port
  exports?: Record<string, number>;    // units shipped through a port
  prosperity?: number;                 // 0–1
  // existing: production, resource, exportGoods, population, terrain, ...
}

interface RegionEconomy {
  source?: "generated" | "system";
  // existing: regime, goods, markets, trade, measured
}
```

For a system snapshot, `economy.markets` holds the port region ids and `trade` is empty.

## 2. Snapshot

`extractSystemOriginContext()` in `src/model/system/planetary-polity.ts` reads the active sector
burg once:

- `burg.production` → `LOCAL` when the good is the burg's own deposit, otherwise `MFG`;
- `pack.deals` for the burg → `BUY` (`input`) and `SELL` (`sale`, `demand`, `kept`);
- `pack.cells.good` → the deposit count per good and the biome mix of those cells;
- the burg market's stock and price;
- the surface good's name, unit, kind, tags, value, icon, color and demand coverage.

The snapshot is saved with the system record (`originEconomy`) and restored on entry, so the tables
never read the sector economy again.

## 3. Auto distribution

`distributeSystemEconomy()` in `src/model/system/system-economy.ts` runs after every body's
RegionMap exists.

### 3.1 Production

For each `LOCAL` or `MFG` good:

1. Score every settled region by tag/terrain affinity, burg site, suitability and population.
2. Prefer one region per world and at most two worlds; fall back to a couple of regions on one
   world.
3. Split the snapshot's units by score with largest-remainder rounding.
4. Split the sector deposit count the same way, biased by the biome mix.
5. Assign the region role `local` or `mfg`, unless it is already a port.

Sea regions never produce.

### 3.2 Ports and trade

- Pick one or two ports: harbor or coast first, then suitability, population and a cradle-world
  bonus. Prefer a second port on another world.
- `BUY` units go to `region.imports`, `SELL` units to `region.exports`, split by port weight.
- Ports keep the `port` role even when they also produce.

### 3.3 Product

`applyRegionProducts()` divides the body's product budget by each region's production value
(units × good value), falling back to population where a region makes nothing. Polity and body
product are the same budget regrouped, not a measurement of the regions.

## 4. Prosperity

The baseline is the sector snapshot's prosperity (or `0.5` when absent). Each region gets:

```
port   = clamp(base + 0.10)
mfg    = clamp(base)
local  = clamp(base - 0.04)
rural  = clamp(base - 0.10)
```

Then, with people as weights:

```
polity.prosperity = weighted average of its regions
body.prosperity   = weighted average of its polities
system.profile    = the sector snapshot, unchanged
```

Nothing is written back to the sector.

## 5. Surface isolation

For Auto systems the surface economy is independent:

- the region economy does not seed surface markets;
- the surface does not measure the body profile back into the system;
- the surface summary does not write production, stock, product or prosperity back into regions.

`seedSurfaceEconomy()` and `summarizeSurfaceIntoRegions()` also guard against `source: "system"`.

Wildlands keep the bridge: region exports seed opening stock, and the surface run writes measured
values back into their regions.

## 6. Editors

### 6.1 System Goods

One row per snapshot good, opened from the Editors tab's system panel or the System Editor:

| Column | Meaning |
| :--- | :--- |
| Good | snapshot name and icon |
| Type | `LOCAL` / `MFG` / `BUY` / `SELL` |
| Unit | production unit |
| Produced | units made |
| Bought / Sold | units traded with the sector |
| Stock / Price | the burg market's snapshot |
| Deposits | sector deposit cells |
| Demand Coverage | one unit's coverage by category |
| Tags / Regions | catalog tags, producing or trading region count |

### 6.2 One good's editor

Clicking a good opens `{good.name} Editor`:

- `LOCAL` / `MFG`: region, location, produced, deposits;
- `BUY` / `SELL`: the port regions and the units moving through them, marked Import or Export.

### 6.3 System Regions

Region, location (planet or moon), terrain, culture, state, burg, population and area. Role and
prosperity are hidden-by-default columns. Search, world filter, sorting and footer totals; the globe
action opens that world's RegionMap.

### 6.4 Wildland sheets

Region Goods, Region Markets and Region Economy stay available from the World Regions dialog and
the world info card. They are hidden for Auto.

## 7. Phases

1. **Snapshot — shipped.** `OriginBurgEconomy`, extraction from production/deals/deposits/market,
   model and persistence.
2. **Distribution — shipped.** Affinity split, deposit mapping, roles, ports and BUY/SELL routing.
   Auto skips local generation.
3. **Prosperity and flow rules — shipped.** Role prosperity, polity/world roll-up, production
   budget down, surface isolation for Auto.
4. **System Goods editor — shipped.** One row per good and the per-good region split dialog.
5. **System Regions editor — shipped.** Flat region table with world filter and map action.
6. **Cleanup and docs — shipped.** Auto hides the old economy sheets; plan, wiki and changelog
   updated.

Each phase runs `tsc`, its tests, the full unit suite for model phases and lint before commit.

## 8. Acceptance criteria

- An Auto system's goods come from the snapshot; no local production, demand, markets or trade run.
- One row per good, with `LOCAL`, `BUY`, `MFG` or `SELL` as its type.
- Each produced good lands in one or two regions on one or two worlds.
- Region deposit counts sum to the sector counts for that good.
- One or two ports carry every `BUY` and `SELL` flow.
- Region roles are `port`, `mfg`, `local` or `rural`; prosperity follows the role offsets.
- Polity and world prosperity are people-weighted region prosperity; the system keeps the sector
  snapshot.
- The surface neither seeds nor writes back an Auto region economy.
- Wildlands keep the local economy, the three sheets and the surface bridge.
- Generated maps are deterministic; authored maps persist their economy.

## 9. Follow-ups

- Refresh polity/world prosperity immediately after editing a region map outside a full society
  rebuild.
- Optional inline editing in the System Regions table (culture, state, burg).
- Variation in port choice by setting or regime.