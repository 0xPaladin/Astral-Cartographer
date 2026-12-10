# Plan — System world regions: a lightweight world generator

Updated: 2026-12-09. **Status: Phases 1–6 shipped.**
Inputs: [system-society-population.md](system-society-population.md),
[system-society-stats.md](system-society-stats.md),
`src/model/system/system-society.ts`, `src/model/system/system-society-readout.ts`,
`src/bridge/system/system-chart-layout.ts`, `src/model/society/cultures-generator.ts`,
`src/model/political/burgs-generator.ts`, `src/model/political/states-generator.ts`,
`src/types/pointmap.ts`, `src/model/story/pointmap.ts`.
User-facing guide: [Regional Map](../wiki/Regional-Map.md).

## 0. Decisions taken

1. **The RegionMap is canonical.** Every world has a region graph. A full surface is an optional,
   higher-detail realization generated from it; a surface run writes measured values back.
2. **Call it a RegionMap, never a Pointmap.** `Pointmap` stays the marker/dungeon node graph.
3. **No fake `PackedGraph`.** The region graph is its own small typed model; generators are shared
   as algorithms, not as `pack.cells` consumers.
4. **Detail is explicit.** `sector` / `standard` / `authored`; defaults by regime, user-overridable
   on authored worlds.
5. **Sector worlds are read-only at region scale** until the user explicitly promotes them to an
   authored world. Authored worlds are editable.
6. **Counts remain requested, not silently derived.** `bodySociety.targetStates`,
   `bodySociety.targetBurgs` and the culture list stay the request; the RegionMap clamps them for a
   low-detail world and reports what it produced.
7. **The preview is a flat projected disk.** The full surface stays a globe; the two are not
   promised to match polygon-for-polygon.
8. **Reuse the existing records.** Cultures and polities are not duplicated; regions and burgs
   reference `SystemCultureRecord` and `SystemPolityRecord` ids.

## 1. Verdict

The idea is strong and fits the architecture. The two main corrections are:

- **Naming:** do not call this a `Pointmap`. That name already belongs to marker/dungeon node graphs
  (`src/types/pointmap.ts`). Call the new thing a **RegionMap** (`WorldRegions`, `RegionGraph`,
  `RegionMap`) so the two never get confused.
- **Structure:** do not fake a `PackedGraph`. A world with 8–120 regions is not an FMG map with
  fewer cells; make a small, typed region graph and reuse the *algorithms* (suitability, ranking,
  expansion, placement), not the generators' assumptions about `pack.cells`.

Done that way, "generate a system like any other FMG map" becomes a real, cheap second world
representation: regions with variation, burgs placed by habitability, then cultures and states,
with full surface generation as an optional detail. The design is accepted with the decisions in
§0; the rest of this document is the implementation plan.

## 2. The two world representations

| | RegionMap | Surface map |
| :--- | :--- | :--- |
| Unit | region node | Voronoi cell |
| Count | 4–120 | 5k–20k |
| Generation | milliseconds | seconds |
| Owns | system-level names, cultures, states, burgs, routes, population | terrain, rivers, biomes, exact economy |
| Used for | every world by default; sector systems; previews; low-detail worlds | worlds opened at surface detail |
| Persistence | region graph on the body | existing `grid`/`pack` snapshot |

The RegionMap is the **canonical world**. A full surface is a detail that can be generated from it
and summarized back into it. This matches the population/stat layers already shipped: the body owns
population, claims and profiles; the surface realizes them.

## 3. The region graph

```ts
export interface WorldRegion {
  id: string; // "region-0"
  x: number;
  y: number;
  areaKm2: number;
  /** 0–100: how well people can live here */
  suitability: number;
  /** terrain flavour for names, paths and modifiers */
  terrain: "coast" | "plain" | "forest" | "highland" | "desert" | "ice" | "sea" | "sealed";
  /** the good or raw resource the region is known for */
  resource?: string;
  /** neighbours by Delaunay adjacency */
  neighbours: string[];
  cultureId?: string;
  stateId?: string;
  burgId?: string;
  population: number;
}

export interface WorldBurg {
  id: string; // "burg-0"
  regionId: string;
  name: string;
  population: number;
  kind: "capital" | "city" | "town" | "port" | "station" | "outpost";
  cultureId?: string;
  stateId?: string;
  /** why it was founded here */
  site: "harbor" | "river" | "mine" | "farmland" | "crossroads" | "sealed-habitat";
}

export interface WorldRegionMap {
  bodyId: string;
  seed: string;
  detail: "sector" | "standard" | "authored";
  regions: WorldRegion[];
  burgs: WorldBurg[];
  cultures: string[]; // SystemCultureRecord ids
  states: string[]; // SystemPolityRecord ids
  routes: { from: string; to: string; kind: "road" | "sea" | "orbital" }[];
  /** which body stats were estimated, and which were measured from a surface */
  measured: boolean;
}
```

Regions get coordinates from seeded blue-noise points (Delaunay/Voronoi for display and
adjacency). The graph is planar, small and serializable. No grid, no cells, no ambient `pack`.

## 4. Counts: regions, burgs, cultures, states

Counts are driven by three things, in this order:

1. **World size and habitability** — land area, HI, archetype.
2. **Detail level** — sector, standard, authored.
3. **User overrides** — the Create tab fields for a user-defined system.

A first pass:

| HI | Region character | Base regions |
| :--- | :--- | ---: |
| 1 | open, rich | 24 |
| 2 | open, marginal | 16 |
| 3 | sealed hubs / hostile | 8 |
| 4 | outposts | 4 |
| 5–6 | almost nothing | 0–2 |

The final count is:

```
landFactor = clamp(landAreaKm2 / EarthLand, 0.25, 3)
base       = HI_BASE[HI] × archetypeFactor × landFactor
regions    = clamp(round(base × DETAIL_FACTOR[detail]), DETAIL_MIN[detail], DETAIL_MAX[detail])
burgs      = clamp(round(regions × BURG_RATIO[detail] × roleFactor), BURG_MIN[detail], BURG_MAX[detail])
```

| Detail | Region factor | Regions | Burg ratio | Burgs |
| :--- | ---: | :--- | ---: | :--- |
| `sector` | 0.5 | 4–16 | 0.6 | 4–12 |
| `standard` | 1.0 | 12–48 | 0.8 | 12–32 |
| `authored` | 1.8 | 32–120 | 1.0 | 30–80 |

Defaults by regime:

| Regime | Default detail |
| :--- | :--- |
| `sectorColony` | `sector` |
| `shattered` | `sector` |
| `nearFuture` | `standard` |
| `swordAndPlanet` | `standard` |
| user-defined / promoted | `authored` available, `standard` default |

- Archetype modifiers: ocean worlds fewer but coastal; lunar/martian fewer, clustered around sealed
  sites; volcanic fewer; titan very few.
- Cultures and states come from the existing `BodySociety` (`cultures`, `targetStates`) or the
  user's selected counts. A high-detail world gets the same controls as the Create tab: number of
  cultures, states and burgs.
- Sector counts stay low on purpose: a few named regions, a capital and a few outposts tell the
  story without generating a world nobody will open.
- Authored worlds may set counts above the defaults; the RegionMap reports the produced counts
  separately from the requested ones, so a clamp never looks like a bug.

## 5. Generation pipeline

The important difference from the full map is that every stage works on the region graph:

1. **Seeded points.** Blue-noise/Delaunay points on a disk or sphere projection. Relax two or
   three times so regions are compact and roughly equal.
2. **Region variation.** Score each region from seeded noise plus:
   - a latitude/temperature proxy and water access;
   - the archetype (terran, martian, lunar, icy, titan, volcanic);
   - HI and sealed-habitat rules;
   - a resource roll.
   Hostile worlds treat `suitability` as "how viable a sealed site is", not farmland.
3. **Burg placement.** Compute an effective score:
   `suitability + resource + water + crossroads − congestion − distance penalty`.
   Place capitals and core seats first. Then repeatedly place the best remaining site for the
   target burg count, reducing the score of nearby regions so later burgs are pushed outward.
   That is the requested "fill the best locations, then get pushed out".
4. **Culture seeds and growth.** Seed cultures at the best regions, weighted by region character,
   then grow across adjacency by suitability and expansionism. Reuse the existing culture records,
   names and colors; do not create a second culture list.
5. **State seeds and growth.** Seed states at burgs that are not already state seats, grow them
   across adjacent regions and burgs, weight by development and population, and leave contested
   border regions. Reuse the existing `SystemPolityRecord` ids and shares.
6. **Routes.** Connect burgs with a minimum spanning tree plus a few shortest-path cycles; sea
   routes for ports; orbital links for stations. Keep the route graph simple and explicit.
7. **Population and stats.** Distribute the body's population by region suitability and burg
   weight. Fill the `StatProfile` with estimates; a later surface run replaces them with measured
   values.

The whole pass should be deterministic from `systemSeed + bodyId + detail + requestedCounts +
culture/state ids` and stay under a few milliseconds for a sector world.

## 6. Integration with the existing system society

The RegionMap must not become a parallel universe beside `SystemSociety`:

- `bodySociety.cultures` are the cultures; the map only assigns regions to those ids.
- `bodySociety.polities` are the states; the map assigns regions/burgs to polity ids.
- `bodySociety.targetStates` and `targetBurgs` are the *requested* counts; the map can lower
  them for low detail but cannot invent a fifth culture.
- `bodySociety.population` remains the budget; the map distributes it.
- `bodySociety.profile` and `system-stats.ts` remain the stat contract.
- A region's `cultureId`/`stateId` must always resolve; deleting a culture/state removes or
  reassigns its regions the same way `updateModelSystemCultures` already filters claims.

Additional `BodySociety` fields:

```ts
detail: "sector" | "standard" | "authored";
requestedBurgs: number;
producedBurgs: number;
requestedStates: number;
producedStates: number;
regionMap?: WorldRegionMap; // present when authored, promoted or edited
```

`SystemModel.regionMaps?: Record<string, WorldRegionMap>` holds authored/edited maps; generated
sector/standard maps are deterministic and rebuilt rather than saved. A promoted world writes its
map. The detail and requested counts round-trip even when the map is derived.

## 7. From RegionMap to a surface map

When the user asks for the full world:

- **Region → surface:** map each region centre to the nearest land cell, then seed cultures,
  state capitals and burg positions from the RegionMap. `seedPlanetaryCultures` already handles the
  culture records; extend it with a region seeding pass for state/burg placement.
- **Surface → region:** on leaving, summarize state/culture area, burg populations, development,
  prosperity and stability by nearest region, and mark the RegionMap `measured`. Do not try to
  recover exact region polygons from cells.
- **Stability:** the surface may deviate from the estimate. Keep the measured values on
  `BodySociety.profile`; keep the RegionMap's region populations as a summary.

This is the same upgrade/downgrade contract already used for parked worlds, just at a coarser
resolution.

## 8. UI

- **Detail level** is a per-world control: `Sector` (low), `Standard`, `Authored` (high). Default by
  regime: `sectorColony`/`shattered` → sector; `nearFuture`/`swordAndPlanet` → standard, with
  authored available. A user-defined system can always choose authored.
- **Sector worlds are read-only.** Their region map is generated and browsable, but counts and
  regions cannot be edited until the user promotes the world to authored. Promotion is explicit and
  persists the current map.
- **Counts** mirror the Create tab: cultures, states, burgs. For sector worlds they are read-only or
  clamped; for standard/authored worlds they are editable. The panel shows **requested vs produced**
  counts, so a low-detail clamp is visible rather than surprising.
- **Region map preview** in the system inspector and an "Open World Regions" dialog: Voronoi region
  polygons on a flat projected disk, terrain tint, culture/state borders, burg nodes and routes.
  Clicking a region/burg opens its read-only card, or its editor on an authored world.
- **Regenerate** with the existing society reroll controls; a full surface asks before it replaces
  the RegionMap summary. Regeneration is deterministic from the system seed, body id, detail and
  requested counts.

## 9. Implementation modules

| Module | Responsibility |
| :--- | :--- |
| `src/model/system/world-regions.ts` | Types and pure helpers: region/burg records, counts, adjacency validation, population split |
| `src/model/system/region-generator.ts` | Seeded points, suitability, burg placement, culture/state growth, routes |
| `src/model/system/region-bridge.ts` | Region → surface seeding and surface → region summaries |
| `src/model/system/system-society.ts` | `BodySociety` detail, produced counts and region-map reference |
| `src/bridge/system/region-map-layout.ts` | Voronoi polygons, projected coordinates, hit testing |
| `src/renderers/astral/region-map.ts` | Region/burg/route drawing |
| `src/controllers/world-regions-editor.ts` | Preview, detail/count controls, authored editing |
| `src/bridge/world-persistence.ts` / `sector-file.ts` | Optional persisted maps and detail |

Generated maps are deterministic and need not be saved. Only authored/edited maps, or a promoted
world's map, persist.

## 10. Risks

- **Two generators will drift.** The RegionMap and the surface generator need shared helpers for
  suitability, placement and expansion, or the same world will tell two different stories.
- **Pointmap name collision.** Use RegionMap/WorldRegions; leave `Pointmap` to marker node graphs.
- **Fake economy at region scale.** Auto worlds take goods and prosperity from the sector snapshot;
  wildland regions are estimates, not an economy run. Mark them `measured: false`; a surface run
  supersedes wildland estimates only.
- **Too many knobs.** Exposing cultures/states/burgs on every sector world would overwhelm the
  chart. Keep sector counts low and put the full controls behind authored promotion.
- **Spherical vs flat.** The region points live on a projected disk for readability; the full
  surface remains a globe. Do not promise a 1:1 geographic match.
- **IDs across representations.** Region and burg ids must be stable and the surface bridge must
  map by nearest centre plus name, not by polygon identity.
- **Requested vs produced counts.** Never silently rewrite the user's counts; report the clamp and
  let authored worlds raise it.

## 11. Phases

The combined order with the stat plan is in
[system-society-roadmap.md](system-society-roadmap.md): Stats Phase 2 first, then Region Phases 1–4,
then Stats Phases 3–5, then the surface bridge and authoring.

Each phase passes `tsc`, the unit suite and lint; Phase 4 adds a renderer, Phase 5 a surface
scenario.

1. **Region graph foundation — shipped.**
   - `world-regions.ts`: `RegionDetail`, `WorldRegion`, `WorldBurg`, `WorldRoute`, `WorldRegionMap`,
     counts and validation.
   - Seeded golden-angle points, Delaunay adjacency, region suitability, terrain and detail bounds.
   - `regionCount`/`burgCount` from HI, archetype, land area, detail and role; low-HI worlds bypass
     the detail floors so an airless rock gets a hub, not a dozen regions.
   - Tests: 100-seed determinism, symmetric adjacency, count bounds, suitability range, terrain
     variety, empty gas/airless maps and validation failures.
   - No `pack`, `cells`, renderer or `BodySociety` dependency.
2. **Placement and ownership — shipped.**
   - Capital/core seat first, then priority placement with a congestion penalty that pushes later
     burgs outward. One burg per region, capped by the region count.
   - Sites: harbor, mine, farmland, crossroads, sealed habitat; kinds: capital, port, station,
     outpost, town, city.
   - Culture seeds then growth across the Delaunay graph by suitability and expansionism; every
     region gets a known culture.
   - State seeds at burgs then growth by suitability, culture match and requested share; the rest
     stays frontier.
   - Population distributed by suitability and burg presence with an exact integer sum; burg
     populations stay inside their region's people.
   - Minimum spanning tree plus short cycles; road/sea/orbital routes between burgs.
   - Tests: requested burgs and capital placement, share-limited states, exact population, route
     connectivity, determinism, no-burg worlds and one-region low-HI worlds.
   - Acceptance: requested burgs placed; capitals at the best sites; culture/state ids resolve;
     every populated region has an owner or explicit frontier; populations sum to the body budget.
3. **System integration — shipped.**
   - `BodySociety` carries `detail`, requested/produced burg and state counts, and its generated
     `regionMap`.
   - Detail defaults by regime: `sectorColony`/`shattered` → `sector`; `nearFuture`/`swordAndPlanet`
     → `standard`; `regionDetail` overrides it.
   - `requestedBurgs`/`requestedStates` remain the generation request (`targetBurgs`/`targetStates`);
     `produced*` report what the RegionMap actually placed after clamping.
   - Region maps are generated from the existing culture and polity records, so there is no second
     culture/state list.
   - Generated maps are deterministic and stripped from society overrides; detail/counts persist and
     an override falls back to the regenerated map.
   - Tests: detail defaults and overrides, produced counts, map population equality, culture/state
     id resolution, deterministic override behavior.
   - Acceptance: existing systems regenerate identically; no duplicate culture/state records; a
     regime change re-derives detail but does not silently overwrite a future authored map.
4. **Region map renderer and inspector — shipped.**
   - `region-map-layout.ts` projects the RegionMap onto a flat disk with Delaunay/Voronoi cells,
     region centers and burg positions; hit-testing is pure geometry.
   - `renderers/astral/region-map.ts` draws terrain/culture/state tints, routes, burgs and selection
     states as SVG.
   - The body inspector shows region/burg/state counts and a **Regions** button.
   - The World Regions dialog shows the map beside a read-only region/burg card, with
     Terrain/Culture/State tint modes.
   - Tests: deterministic layout, region-center and burg hit-testing, outside-disk misses,
     one-region worlds, SVG cells/routes/burgs, tint modes, selection and the dialog panel.
   - No `pack`/cell dependency; the system chart is unchanged.
5. **Surface bridge — shipped.**
   - `region-bridge.ts` seeds each culture's centre from its region before `Cultures.generate`.
   - After `States.generate`, each polity's capital is moved to a free land cell of its own state
     nearest its region burg, before routes and development.
   - For wildlands, after the economy run, `summarizeSurfaceIntoRegions` maps cells and burgs to
     nearest regions, writes measured area and people, dominant culture/state and marks the map
     `measured`. Auto systems skip the write-back.
   - `measureBodyProfile` already writes the body/polity profiles; the region summary no longer
     assumes polygon identity, only nearest-centre geography.
   - Tests: culture-centre land placement, capital movement within its state, area/population/
     ownership summarization and a generated surface with the Sword & Planet BodySociety.
6. **Authoring — shipped.**
   - The World Regions dialog exposes detail, requested burg count, Apply/Regenerate and Promote.
   - Authored regions can change culture/state ownership and burg names directly.
   - `updateModelBodyRegion` rebuilds or replaces one body's map, marks it authored and writes a
     `societyOverride`; authored maps round-trip through the save schema.
   - Generated maps stay deterministic and unsaved; authored maps persist.
   - Tests: promote, regenerate with a new detail/count, ownership edit, override persistence and
     authored RegionMap schema round-trip.
   - Stat-policy editing remains optional/deferred; promoted region maps are the shipped authoring
     surface.

## 12. Resolved questions

1. **Canonical or preview?** Canonical. Every world owns a RegionMap; the surface is optional detail.
2. **Do Near Future / Sword & Planet always get a surface?** No. They default to `standard`; a
   surface is requested, and authored worlds may use a larger RegionMap instead.
3. **Are sector worlds editable?** Read-only at region scale until explicitly promoted to authored.
4. **Do region cultures/states reuse the requested counts?** Yes. `targetStates`, `targetBurgs` and
   the culture list stay the request; produced counts are reported separately.
5. **Flat or globe?** Flat projected disk for the RegionMap; the surface remains a globe.

Residual implementation choices, not blockers:

- How the region map is reached from the system inspector: a dedicated dialog, an inspector tab, or
  a mode of the existing 2D system chart.
- Whether rural population is a separate region number or only a sum of region/burg people.
- Whether an authored RegionMap renders on the sector chart itself, or only inside the system.