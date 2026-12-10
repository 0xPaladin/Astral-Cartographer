# Regional Map

The **Regional Map** is a world's lightweight, region-level geography. It is the canonical picture of a
world at system scale: a handful of regions with terrain, suitability, burgs, cultures, states, routes
and population, generated in milliseconds without building a full Fantasy Map Generator surface.

It is not the existing [Pointmaps](Pointmaps.md) marker/dungeon graph. A Regional Map describes a planet
or moon; a pointmap describes nodes inside a marker.

## Where to find it

1. Enter a star system from the sector chart.
2. Select a landable body.
3. In the body inspector, choose **Regions**.

The World Regions dialog opens beside a flat Voronoi disk. The right-hand card follows the selection:

- click a **region** for terrain, suitability, area, people, culture, state and burg;
- click a **burg** for its kind, site, people and owners.

The tint buttons switch the map between **Terrain**, **Culture** and **State**. Unclaimed regions are
grey; the selected region or burg gets a bright outline.

Sector worlds stay read-only until you promote them. Use **Promote to authored** to make the current
map editable and persistent, or **Apply** to regenerate it at the chosen detail and burg count. In an
authored map you can change a region's culture and state and rename its burg directly.

## What it contains

| Layer | Fields |
| :--- | :--- |
| Region | id, position, area, suitability, terrain, resource, neighbours, culture, state, burg, population |
| Burg | id, region, name, population, kind (`capital`, `city`, `town`, `port`, `station`, `outpost`), site (`harbor`, `river`, `mine`, `farmland`, `crossroads`, `sealed-habitat`), culture, state |
| Route | two burg ids and a kind (`road`, `sea`, `orbital`) |
| Ownership | culture ids and state ids that resolve against the parent system's records |

Regions and burgs share stable ids (`region-0`, `burg-0`). The map never creates a second culture or
state list: it references the system's existing `SystemCultureRecord` and `SystemPolityRecord`
entries.

## Economy

### Auto systems: a snapshot from the sector

An Auto system does not run a local economy. When the system is adopted, the sector burg's economy
is copied down as a snapshot:

- one row per good, classified `LOCAL`, `BUY`, `MFG` or `SELL`;
- the market's stock and price;
- the sector deposit count for each good, with the biome mix of those deposits.

`LOCAL` and `MFG` goods are split over the best one or two regions on one or two worlds by terrain,
burg site, population and suitability. The sector deposits are mapped onto the same regions.
`BUY` and `SELL` flows land at one or two **port** regions, usually cradle-world harbors.

Region prosperity starts from the sector snapshot and moves by role: ports higher, manufacturing
average, local slightly lower, everywhere else lower. Polity and world prosperity are the
people-weighted average of their regions; the system profile stays the sector snapshot. Nothing
flows back up to the sector.

Open **System Goods** and **System Regions** from the Editors tab's system panel or the System
Editor. Goods opens each good's region/produced/deposits split; Regions lists every region with its
world, terrain, owners, burg, people and area. The old World Regions Goods/Markets/Economy sheets
are hidden for Auto.

### Wildlands: gated offworld & qualitative local economy

Near Future, Sword and Planet and Remnant worlds run a qualitative regional economy paired with
gated system-wide offworld trade:

- **Big-ticket offworld routes** — bulk staples stay local; only compact, rare, cutting-edge or
  high-value goods travel between bodies, belts and active stations, gated by regime, active ports
  or orbital hubs, and gravity-well transfer cost.
- **Region Goods** — regime catalog with `Local` vs `Offworld` scope, producing/needing region
  counts, `Cleared` / `Blocked` / `Unmet` status and tags.
- **Region Markets** — every burg-bearing region as a market (`Port` gateway vs `Market`), qualitative
  produces/needs, unmet count, prosperity, corruption and offworld partner links.
- **Region Economy** — regional produces/exports, needs/imports, offworld gate status, prosperity,
  corruption and product estimate, plus the selected polity's summary totals.

Open them from the **Goods / Markets / Economy** buttons in the World Regions dialog, or from the
world info card, and open **System Goods** / **System Regions** for the system-wide offworld hub
view and regional corruption/offworld columns.

Authored region maps save their economy (and system offworld state) with the map. When a wildland
world promotes to a full surface, its deposits and spaceport gateway quotes are seeded from the
region map and offworld routes, and measured exports, deficits, prosperity and corruption roll back
into the system dynamically.

## How it is generated

### 1. Region count

Counts start from habitability and archetype, then scale by land area and detail:

```
landFactor = clamp(landAreaKm2 / EarthLand, 0.25, 3)
base       = HI_BASE[HI] × archetypeFactor × landFactor
regions    = clamp(round(base × DETAIL_FACTOR), detail floor, detail max)
burgs      = clamp(round(regions × burgRatio × roleFactor), role floor, min(regions, burg max))
```

| Detail | Regions | Burgs | Default regimes |
| :--- | :--- | :--- | :--- |
| `sector` | 4–16 | 4–12 | `sectorColony`, `shattered` |
| `standard` | 12–48 | 12–32 | `nearFuture`, `swordAndPlanet` |
| `authored` | 32–120 | 30–80 | explicit authored worlds |

Airless rocks bypass the detail floors: an HI 5 world gets one or two sealed hubs, never a dozen
regions. Gas giants have no Regional Map.

### 2. Regions

Seeded golden-angle points place compact region centres on a unit disk. A Delaunay triangulation
gives each region its neighbours. Each region rolls:

- **suitability** from HI, archetype, water, latitude and seeded noise;
- **terrain** from the archetype and latitude: coast, plain, forest, highland, desert, ice, sea or
  sealed.

Hostile worlds treat suitability as how viable a sealed site is, not as farmland.

### 3. Burgs

The capital is placed first at the best site. Every later burg is chosen by:

```
suitability + terrain bonus − congestion from nearby burgs
```

That pushes later settlements outward from the best land. One burg per region, never more than the
requested count. Sites decide a burg's character: harbor, mine, farmland, crossroads or sealed
habitat.

### 4. Cultures and states

Each culture seeds one region, then grows across the Delaunay graph by suitability and expansionism.
Every region gets a culture, so Culture tint is always complete.

States seed at burgs and grow by suitability, culture match and their requested share. Regions outside
a state's share stay **frontier** and show grey in State tint.

### 5. Population and routes

The body's population is split by region suitability and burg presence. An integer largest-remainder
allocation makes the region totals add up exactly to the body's people. A burg's people stay inside
its region's total.

Burgs are connected by a minimum spanning tree plus a few short cycles. Routes are roads, sea lanes
or orbital links depending on the sites.

## What the values mean

The Regional Map is a **preview and ownership map**, not a daily economy run.

- Region population and suitability are estimates.
- **Auto** goods and prosperity are top-down. The sector burg economy is the source, the region
  split is deterministic, and no surface run writes back into the regions.
- **Wildlands** track qualitative regional niches, prosperity, corruption and gated big-ticket
  offworld routes. Promoting or editing a world seeds deposits and spaceport gateway quotes, then
  writes measured exports, deficits, prosperity and corruption back to dynamically update partners.
- A full surface remains an optional higher-detail realization of the same world. The bridge seeds its
  culture centres and state capitals from the regions.
- Generated maps are deterministic and are not saved into `.map` files. Detail level and requested
  counts are saved; generated maps rebuild. A promoted **authored** map is saved and loaded instead of
  rebuilding.

## Status

| Phase | Status |
| :--- | :--- |
| Region graph foundation | shipped |
| Burg placement, cultures, states, routes, population | shipped |
| `BodySociety` integration and detail levels | shipped |
| Flat Voronoi renderer and read-only inspector | shipped |
| Region → surface seeding and surface → region summary | shipped (wildlands) |
| Promote and author regions, burgs and ownership | shipped |
| Auto snapshot, region split, ports and prosperity | shipped |
| System Goods and System Regions editors | shipped |
| Wildland region goods, markets and economy sheets | shipped |
| Wildland gated offworld trade, corruption and dynamic bridge | shipped |

## See also

- [Astral Cartographer](Astral-Cartographer.md)
- [system-region-generation.md](../plans/system-region-generation.md) — design and phases
- [region-economy.md](../plans/region-economy.md) — the Auto snapshot and region split
- [wildland-system-economy.md](../plans/wildland-system-economy.md) — wildland offworld gating, corruption and dynamic bridge
- [system-society-stats.md](../plans/system-society-stats.md) — world/polity stat contract
- [system-society-population.md](../plans/system-society-population.md) — population and claims
- [Pointmaps](Pointmaps.md) — the unrelated marker/dungeon node maps