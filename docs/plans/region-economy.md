# Plan — Region economy: goods, markets and economy sheets

Updated: 2026-12-09. **Status: Phases 1–6 shipped.** Option C: a lightweight regional economy that reuses
the **algorithms and vocabulary** of the surface economy, but runs on the RegionMap graph and only
becomes a full daily simulation when a world is promoted to a surface.
Inputs: [system-region-generation.md](system-region-generation.md),
[system-society-stats.md](system-society-stats.md),
`src/model/system/world-regions.ts`, `src/model/system/region-generator.ts`,
`src/model/system/system-society.ts`, `src/model/system/system-stats.ts`,
`src/types/economy.ts`, `src/controllers/economy/goods/*`,
`src/controllers/economy/markets/*`, `src/controllers/economy/entities/*`,
`docs/domain/economy.md`.
User-facing guide: [Regional Map](../wiki/Regional-Map.md).

## 0. Decisions taken

1. **Option C — hybrid.** The RegionMap gets a lightweight, one-shot regional economy. A full
   surface run remains optional and is seeded from the region economy; its measured values flow
   back through the existing region bridge.
2. **Goods catalog varies by regime.** The same `Good` contract is reused, but each regime picks
   from a regime-appropriate subset/tags. A sword-and-planet world does not export electronics.
3. **Markets are regions.** A market is the region, centered on its burg when it has one. There is
   no second market entity parallel to the surface `Market`; the region is the market.
4. **Production and prosperity, not a price ledger.** Region sheets show units produced, demand
   coverage, surplus/deficit, stock, prosperity and development. Abstract value is allowed for
   sorting, but no daily price simulation and no currency editor.
5. **Wildlands own their economy; Auto systems are taxed.** Near Future, Sword and Planet and
   Remnant use their own baseline rates. Auto (imperial) worlds inherit the sector's taxes,
   tariffs and corruption through `PolityPolicy`.
6. **Separate sheets.** Goods, Markets and Economy are separate dialogs, not tabs inside the World
   Regions dialog.
7. **No `PackedGraph`.** The region economy is a typed graph over regions, burgs and routes; it
   never reads cells.
8. **Totals must add up.** Region products sum to the polity product, polity products sum to the
   body, and the body product is the system's product budget for Auto systems.

## 1. Why a separate region economy

The surface economy is a daily, cell-first simulation. It is the right model for an opened world,
but too expensive and too detailed for 4–120 regions. The RegionMap needs the same *questions*
answered cheaply:

- what does this region make?
- what does it need?
- is it a surplus or a deficit market?
- how prosperous is it?
- what do its polity and world earn, and who taxes it?

The answer is a one-shot flow over the region graph, not a second economy engine.

## 2. Data model

### 2.1 Region goods catalog

`src/model/system/region-goods.ts` defines the small catalog and the regime filters.

```ts
export type RegionGoodId = string;

export interface RegionGood {
  id: RegionGoodId;
  name: string;
  unit: string;
  tags: string[];
  /** 0–1 relative value per unit, used only for sorting and product aggregation */
  value: number;
  /** which demand categories one unit covers */
  demand: Partial<Record<DemandCategory, number>>;
  /** regimes that may produce or trade this good */
  regimes: SystemCultureRegime[];
}
```

The catalog is a regime-aware view over the existing `Good` vocabulary. It does not duplicate the
goods editor; it selects names, units and tags the surface catalog already uses. A mapping table
carries region good ids to surface `Good.i` values when a world is promoted.

Recommended regime subsets:

| Regime | Goods |
| :--- | :--- |
| `sectorColony` / Auto | food, water, ore, fuel, alloys, machinery, consumer goods, electronics, medicine |
| `nearFuture` | food, water, fuel, alloys, electronics, medicine, volatiles |
| `swordAndPlanet` | grain, timber, ore, wool, wine, salt, iron, cloth, livestock |
| `shattered` / Remnant | scrap, salvage, fuel, food, medicine, munitions |

### 2.2 Region and burg fields

Extend the existing records; do not create parallel ones.

```ts
interface WorldRegion {
  // existing
  resource?: RegionGoodId;         // now populated
  exportGoods?: RegionGoodId[];
  importGoods?: RegionGoodId[];
  marketId?: string;               // the region's own market id
  production?: Record<RegionGoodId, number>;
  demand?: Record<RegionGoodId, number>;
  stock?: Record<RegionGoodId, number>;
  prosperity?: number;             // 0–1
  product?: number;                // abstract region credits
}

interface WorldBurg {
  production?: Record<RegionGoodId, number>;
  demand?: Record<RegionGoodId, number>;
  marketId?: string;
}

interface WorldRegionMap {
  // existing
  economy?: {
    regime: SystemCultureRegime;
    goods: RegionGoodId[];
    markets: string[];             // region ids acting as markets
    trade: WorldTradeFlow[];
    measured: boolean;
  };
}

interface WorldTradeFlow {
  fromRegionId: string;
  toRegionId: string;
  goodId: RegionGoodId;
  units: number;
  /** route cost: road / sea / orbital × region-graph distance */
  cost: number;
}
```

`world-regions.ts` keeps the types; `region-generator.ts` fills them after cultures, states and
routes exist.

## 3. Regional economy algorithm

One deterministic pass, `O(regions + routes + goods)`.

### 3.1 Production

1. Pick each region's `resource` from terrain, site and archetype:
   - coast → fish/salt/port trade goods;
   - plain/forest → grain/timber/livestock;
   - highland → ore/stone;
   - desert → salt/volatiles;
   - ice → water/volatiles;
   - sealed → life support/manufactured goods.
2. A region exports its resource plus one secondary good if its development and suitability allow.
3. Units = `population × suitability × developmentFactor × regimeMultiplier`.
4. Burgs add site production: harbor → trade/fish, mine → ore, farmland → grain, crossroads →
   manufactured goods, station → life support.
5. `shattered`/Remnant substitutes scrap/salvage for manufactured exports.

### 3.2 Demand

1. Burg people create demand in the five `DemandCategory` buckets.
2. Each region also demands food and utilities for its rural population.
3. A good's `demand` map converts units into coverage; missing coverage becomes a deficit.
4. `importGoods` is the deficit list.

### 3.3 Markets

1. Every region with a burg is a market. A region without a burg attaches to the nearest market
   region along the route graph (or the nearest region by distance when no route exists).
2. A market aggregates its own and attached regions' production and demand.
3. Price is not simulated daily. A single `relativePrice = demand / max(production, 1)` is kept
   only for sorting; it never becomes a ledger.
4. Stock = production − local consumption + incoming trade − outgoing trade.

### 3.4 Trade

1. Convert the burg route graph to a region graph: each route connects the regions of its two
   burgs; the cost is route kind × distance.
2. For each good with a surplus, move units along the cheapest path to the nearest deficit market.
3. Stop when the surplus is exhausted or the route cost exceeds the good's abstract value.
4. Record `WorldTradeFlow` rows for the Markets and Economy sheets.
5. Orbital routes move goods between moons/belts without sea/road penalties.

### 3.5 Prosperity

```
coverage     = weighted demand coverage, 0–1
access       = route-connected market coverage, 0–1
prosperity   = clamp(0.55 * coverage + 0.25 * access + 0.2 * development / 100, 0, 1)
```

Auto worlds then apply the sector's tax/tariff/corruption policy as a prosperity and treasury
modifier. Wildlands use their own baseline and never read the sector policy.

### 3.6 Profile integration

- Region product = units × good value, summed.
- Polity product = sum of its regions' product.
- Body product = sum of its polities' product (falling back to region totals).
- Body/polity people and development keep their existing rules.
- Prosperity is people-weighted across regions.
- Tax, tariff, corruption and treasury come from `PolityPolicy` for Auto; wildlands keep local
  values.
- The existing `StatProfile` remains the only contract the rest of the system reads.

## 4. Sheets

All three are separate resizable dialogs, built with `EditorColumn`, `initEditorTable` and
`renderEditorHeader`, like the existing economy editors. They open from the World Regions dialog and
the world info card.

### 4.1 Region Goods

| Column | Meaning |
| :--- | :--- |
| Color / icon | the good's icon and color |
| Good | name |
| Type | raw / manufactured |
| Unit | unit of production |
| Produced | units/day across regions and burgs |
| Stock | units left in markets |
| Price | relative price (sorting only) |
| Demand coverage | food/utilities/construction/military/luxury |
| Regions producing | count |
| Regions importing | count |
| Tags | catalog tags |

Filters: regime, region, polity, market, good type, search.

### 4.2 Region Markets

| Column | Meaning |
| :--- | :--- |
| Region | the market region |
| Burg | its center burg, if any |
| Owner | polity/state |
| Terrain | market terrain |
| Regions served | attached regions |
| Burgs served | attached burgs |
| Production | units produced in the market area |
| Demand | units demanded |
| Stock | units left |
| Surplus / deficit | net units |
| Prosperity | 0–1 |
| Trade links | number of outgoing flows |

Filters: regime, polity, terrain, surplus/deficit, search.

### 4.3 Region Economy

A region-first equivalent of the Burg Economy sheet.

- **Summary**: region, terrain, suitability, resource, population, development, prosperity,
  stability, polity.
- **Production**: goods, units, value, surplus.
- **Demand**: category coverage, deficits, imports.
- **Trade**: exports, imports, route cost, partners.
- **Polity budget**: taxes, tariffs, market fees, corruption, treasury, product.
- **Burg drill-down**: capital/port/mine/farmland/station rows.

A polity selector filters the same sheet to one polity's regions and totals.

## 5. Auto vs wildlands

| | Auto / imperial | Wildlands |
| :--- | :--- | :--- |
| Economy seed | sector policy + system product budget | own regime baseline |
| Taxes/tariffs | inherited from `PolityPolicy` | local/zero |
| Corruption | inherited | local |
| Product budget | system burg product split across bodies | own production |
| Sector aggregates | included | excluded (`forState` skips wildlands) |
| Promotion to surface | seeds from region economy | seeds from region economy |

Wildlands still get a full region economy; they just never feed the empire's totals.

## 6. Persistence and the surface bridge

- Generated region economies are deterministic and unsaved, like generated region maps.
- An authored/promoted region map stores its `economy` block with the authored map.
- Promoting to a surface seeds the surface with:
  - region resources and export goods;
  - market centers at region burgs;
  - initial stock and demand;
  - the polity tax/tariff policy.
- The surface economy run then writes measured product/prosperity back through
  `summarizeSurfaceIntoRegions`, replacing the region estimate.

This is the same “estimate → measure” rule as the stat layer.

## 7. Phases

1. **Contract and catalog — shipped.** `region-goods.ts` defines `RegionGood`, the regime-filtered
   catalog, `REGION_GOODS_BY_REGIME`, `regionGoodsForRegime`, `regionGood` and
   `surfaceGoodNameFor`. `world-regions.ts` carries the optional economy fields and validates
   market/trade references. Tests cover unique ids, per-regime coverage, regime differences,
   surface-name mapping and determinism.
2. **Production and markets — shipped.** `region-generator.ts` picks terrain/site resources, writes
   region and burg production and demand, makes every burg-bearing region a market, attaches rural
   regions to the nearest market, moves surplus between markets over the route graph, and writes
   stock, imports, product and prosperity. Tests cover surplus/deficit, market assignment, trade
   cost/references, regime catalogs and determinism.
3. **Profile integration — shipped.** Region products feed their polities; the body profile is the
   sum of its polities (frontier output goes to the system capital), prosperity is people-weighted,
   and Auto worlds scale region product to the sector burg budget. Auto applies the sector
   tax/tariff/corruption policy and distributes treasury; wildlands keep local zero-policy rates
   and derive stability from prosperity. `StatProfile` now carries an optional treasury.
4. **Sheets — shipped.** `region-economy.ts` adds separate resizable Region Goods, Region Markets and
   Region Economy dialogs with search/polity/type filters, sorting, pagination, footer totals and CSV
   export. They open from the World Regions dialog and the world info card. Shell tests mount each
   sheet and open each dialog.
5. **Persistence and bridge — shipped.** The authored region map schema now round-trips resources,
   production/demand/stock, prosperity, product and the full economy block. After the surface markets
   generate, `seedSurfaceEconomy` seeds opening stock for region exports; after the run,
   `summarizeSurfaceIntoRegions` writes measured production, stock, product and cell prosperity back
   into the regions and marks the economy measured. Tests cover the schema round-trip, seeding and
   measured write-back.
6. **Polish — shipped.** Economy sheets hide secondary columns by default, hide long columns on
   mobile, keep search/type/owner/polity filters, show empty states and export CSV. The Regional Map
   guide and changelog cover the economy and its surface bridge.

Each phase runs `tsc`, its tests, the full unit suite for model phases and lint before commit.

## 8. Acceptance criteria

- Region economy is deterministic for the same seed, regime and region map.
- No cell or `PackedGraph` dependency; work scales with regions, routes and goods.
- Goods offered differ by regime; Sword and Planet never shows electronics.
- Every burg-bearing region is a market; regions without burgs attach to one.
- Production, stock, surplus/deficit and prosperity are visible per region.
- Region products sum to polity products and body product.
- Auto systems inherit sector tax/tariff/corruption; wildlands do not.
- Goods, Markets and Economy open as separate resizable dialogs.
- Promoting a region map seeds a surface economy and the surface run writes measured values back.

## 9. Open questions

- **Good-id mapping.** Region goods use string ids and carry a `surfaceName`; Phase 1 ships the
  name map and a custom-good fallback. Phase 5 resolves names to the surface `Good.i` at promotion.
- **Route distance.** Use straight-line region distance or route-path distance? Recommendation:
  route-path when connected, straight-line × 1.5 otherwise.
- **Product scale.** Auto worlds scale their region product to the sector burg's product budget and
  concentrate it on the capital plus one secondary region; wildlands keep their own abstract credits.
  One region credit is one abstract unit of value.
- **Stock lifetime.** Region stock is a per-generation snapshot; it is not carried between
  regenerations unless the map is authored.