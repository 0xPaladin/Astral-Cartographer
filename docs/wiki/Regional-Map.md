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

## Economy sheets

The region map has its own lightweight economy, separate from the full surface run:

- **Region Goods** — what each regime can produce, units produced, stock, price, demand coverage,
  producing/importing regions and tags.
- **Region Markets** — every burg-bearing region as a market, the regions and burgs it serves,
  production, demand, stock, surplus, prosperity and trade links.
- **Region Economy** — a region-by-region ledger with population, production, demand, surplus,
  stock, prosperity and product, plus the selected polity's tax, corruption and treasury totals.

Open them from the **Goods / Markets / Economy** buttons in the World Regions dialog, or from the
world info card. They are separate resizable dialogs with sorting, filters and CSV export.

Authored region maps save their economy with the map. When a full surface is generated, the region
exports seed opening market stock; after the surface economy run, measured production, stock,
product and cell prosperity are written back into the regions.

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

The Regional Map is a **preview and ownership map**, not an economy run.

- Region population and suitability are estimates.
- Prosperity, stability and the economy still come from the full surface map's run.
- After a surface run, its measured profile replaces the body's regional estimate. Bottom-up systems
  aggregate those measured worlds; top-down systems keep the sector target and the local measured
  value as a deviation.
- A full surface remains an optional higher-detail realization of the same world. The bridge seeds its
  culture centres and state capitals from the regions, then summarizes the measured surface back
  into the regions after its economy run.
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
| Region → surface seeding and surface → region summary | shipped |
| Promote and author regions, burgs and ownership | shipped |
| Region goods, markets and economy sheets | shipped |

## See also

- [Astral Cartographer](Astral-Cartographer.md)
- [system-region-generation.md](../plans/system-region-generation.md) — design and phases
- [region-economy.md](../plans/region-economy.md) — planned region goods, markets and economy sheets
- [system-society-stats.md](../plans/system-society-stats.md) — world/polity stat contract
- [system-society-population.md](../plans/system-society-population.md) — population and claims
- [Pointmaps](Pointmaps.md) — the unrelated marker/dungeon node maps