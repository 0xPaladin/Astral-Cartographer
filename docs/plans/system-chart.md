# Plan — System Chart: a 2D political map of a star system

Updated: 2026-12-05. **Status: Phases 1–6 shipped (engine, several core worlds, the chart stage, ties
and lanes, asteroid belts, hand-placed portals); Phase 7 polish pending.**
Inputs: [solar-system-zoom-out.md](solar-system-zoom-out.md) (the orrery),
[sector-focus-redesign.md](sector-focus-redesign.md) (the scale bar and the Display tab),
[solar-system-colonization.md](solar-system-colonization.md) §7.3 (interplanetary routes, never
built), `src/model/system/system-society.ts`, `src/bridge/system/system-layer.ts`,
`src/bridge/viewport-mode-bridge.ts`, `src/shell/`.

## 1. Goal

A flat, layered, readable map of one star system that shows what the 3D orrery cannot: who holds
which world, who seeded whom, and how the worlds connect. It is the system-scale counterpart of the
2D sector chart and a second way to look at the same `SystemModel`. The orrery is not touched; its
job is the worlds' graphics.

Two shapes of society are supported, and the chart reads both the same way:

1. **One core world**, whose powers contest the rest of the system — today's cradle-and-colonies
   model.
2. **Several core worlds**, whose powers contest the system against each other: a polity seated on
   world 2 may hold world 1 and a moon of world 4, while a polity seated on world 3 holds another
   moon of world 4 and three moons of world 5 — and a second polity on world 2 holds its moon and
   the asteroid belt.

## 2. Current state

| Piece | Status | Where |
| --- | --- | --- |
| `SystemSociety`: per-world roles, cultures with shares, polities with patrons | ✅ pure, deterministic | `src/model/system/system-society.ts` |
| Polity size | ❌ a polity has no size, so its arcs would be equal | same |
| Colony sponsorship | ❌ the first two or three root cultures charter every colony | same |
| A culture's second parent | ❌ prose only (`dialectNote`) | same |
| Multiple core worlds | ❌ one cradle; every root culture sits on it | same |
| Asteroid belts | ❌ the astro port generates no belts | `src/model/physical/astral-system/` |
| Routes between worlds | ❌ none | — |
| Orrery | ✅ astronomy only; reads nothing from `society` | `src/bridge/system/system-layer.ts` |
| Society in the UI | the inspector card (3 cultures, 3 polities, "+N") and one Create summary line | `src/shell/shell-mount.ts`, `src/shell/tabs/create-tab.ts` |
| Viewport toggle (`3D Globe` / `2D Map`) | ✅ planet scale only; entering a system forces `globe3d` | `src/bridge/viewport-mode-bridge.ts`, `src/shell/shell-mount.ts` |
| Real maps of opened worlds | ✅ parked per body | `AstralShellController.parked`, `parkedForBody` |
| Cell areas, to measure real claims | ✅ `pack.cells.area` | `src/types/packed-graph.ts` |

## 3. Decisions

| # | Decision | Why |
| --- | --- | --- |
| D1 | **A separate 2D chart. The orrery is not touched.** | The orrery's value is the worlds' graphics; society overlays there would compete with them. |
| D2 | **A polity owns only the world where it holds land.** No orbit tinting, no claimed wedges. A moon is its own world and may go unclaimed. | Territory in space is the ground you stand on. |
| D3 | **Claims are a ring around each world, split into arcs, one per polity.** Cultures are a second ring, split by share. | A divided world reads at a glance, and moons keep their own rings. |
| D4 | **Patronage and lineage are their own layers,** drawn as ties, never as routes. | They are relationships, not travel. |
| D5 | **Lanes are delta-V. Portals are hand-placed direct links.** | Two kinds of connection, two styles. |
| D6 | **Plan, then real map.** Every world shows its planned society; a world whose real map is loaded shows its real states instead. | The plan is instant for every world; the real map is the truth once it exists. |
| D7 | **Fixed spread positions,** whatever the clock says. | Readability over simulation: the chart is a map, not an orrery. |
| D8 | **Polity size is the share of the world's land it claims.** Supplied shares win; otherwise the generator splits the core world by percent and leaves the rest unclaimed. | Arc lengths need weights. |
| D9 | **A polity's home-world percent weights what it claims elsewhere.** | A bloc holding 40% of its own world should hold more abroad than one holding 8%. |
| D10 | **Its own SVG in `#astral-viewport`,** behind the existing viewport toggle. | FMG's `#map` layers read the ambient `pack`; the chart must not. One toggle, its meaning set by scale. |
| D11 | **Both ownership models share one data shape.** `coreWorlds: "one" \| "several" \| "auto"` picks how many worlds host major polities. A polity always carries its origin world and its share, so the chart, the ties and the legend read either model unchanged. | A cradle contesting its system and competing homeworlds are both settings worth generating. |
| D12 | **Asteroid belts are claimable features.** The astro port rolls belts as annuli, never as bodies; claims are arcs along the belt. | The example claims one, so it has to exist. |
| D13 | *Proposed:* **a world can be ruled outright by a foreign polity** (`kind: "possession"`), beside charters and freeholds. | Holding world 1 from world 2 is rule from abroad, not a charter. |

## 4. Non-goals

- Society overlays in the 3D orrery.
- A synthetic FMG `pack` for the system (cells, burgs, provinces). The chart draws from
  `SystemSociety` and from real maps directly.
- Settlements as map objects. `targetBurgs` stays a count until there is a settlement generator.
- Generated portals.
- War and conquest. "Contesting" is read as competing claims; battles and shifting fronts are a
  different system.
- Export, animated traffic and mini-globes: backlog (§6, Phase 7).

## 5. Design

```mermaid
flowchart LR
    SOC["SystemSociety<br/>cores, cultures, polities and their shares"] --> MODEL["SystemModel<br/>society, routes, portals"]
    ROUTES["system-routes<br/>delta-V lanes"] --> MODEL
    SOC --> ROUTES
    MODEL --> RESOLVE["Chart model<br/>one record per world and belt"]
    PACKS["Loaded real maps<br/>pack.states, pack.cultures"] --> RESOLVE
    RESOLVE --> LAYOUT["system-chart-layout<br/>fixed spread"] --> STAGE["SystemChartStage<br/>SVG"]
```

### 5.1 Engine: ownership (D8, D9, D11)

```ts
export interface SystemPolityRecord {
  id: string;
  name: string;
  kind: "nation" | "house" | "charter" | "freehold" | "syndicate" | "possession";
  cultureId: string;
  /** the world whose nation owns this holding; the polity's own world when native */
  originBodyId: string;
  /** the share of the world's land this polity claims, 0..1; the rest is unclaimed */
  share: number;
  color: string;
}

export interface SystemSociety {
  // …
  /** the worlds that host major polities, in orbit order; the first is the cradle */
  cores: string[];
}

export interface SystemSocietyInput {
  // …
  /** how many worlds host major polities */
  coreWorlds?: "one" | "several" | "auto";
  /** claimed-land shares by body id and polity culture id; anything missing is generated */
  polityShares?: Record<string, Record<string, number>>;
}
```

`patronBodyId` became `originBodyId` in Phase 1. It was always the cradle; generalized, it is the
world whose nation owns the holding, and the patron polity is that culture's native polity on that
world. One shape serves both models, so nothing downstream needs to know which one generated the
society.

The rule shipped across Phases 1–2 with these ranges as starting points.

- **Cores.** Shipped. `auto` resolves to several when the system has two or more landable worlds at
  HI ≤ 2 and no sector origin context; `swordAndPlanet` is several whenever two or more lifted
  worlds exist; `sectorColony` and the Sol preset are always one, because the sector binds the
  cradle. An explicit `one` / `several` wins over all of that. Several cores means two or three,
  in orbit order with the cradle first, and it keeps its `SystemOriginContext` binding. A
  sector-bound or remnant system with several cores seeds each further core with an offshoot
  native power descended from the cradle's people.
- **Natives.** Shipped. Each core hosts one to three native polities; the root budget spreads
  across the cores. On each core the dominant native takes 30–50% of the land and the other natives
  split the rest of a 60–90% claimed total by decreasing random weights. The remainder is
  unclaimed. A lone core keeps the whole native budget.
- **Weight.** A polity's weight is its final share of the world it sits on, supplied shares
  included. Shipped.
- **Holdings.** Shipped. Every non-core world draws its owners from the core polities by weight.
  A lone owner makes the world a `possession` and usually rules its culture too (75%); several
  owners share it as charters with a local freehold (35–60% of the claimed total) whose culture
  descends from its parent. Charter frontiers (HI 3) keep one to two charters and no freehold.
- **Contested cores.** Shipped. One core in four holds a foreign charter, carved out of the
  natives' land, drawn by the foreigners' own weights.
- **Moons.** Each moon is its own world and draws like any other, so two moons of one giant can
  answer to different capitals. Shipped.
- **Claimed total by world.** Welcoming worlds are mostly claimed, hostile ones mostly not: major
  colony 50–80%, charter frontier 20–45%, outpost 5–20%, ruins and HI 5 none.
- **Culture shares** stay a full partition of the land: a culture's share is its polity's share
  over the claimed total.
- **Supplied shares win.** A body listed in `polityShares` uses those numbers, and its unclaimed
  remainder is whatever is left.
- **One-core systems** are exactly today's cradle model with the shares added.

Nothing downstream changes shape: `targetStates` is still the number of polities on a world, and
`buildSeededCulture` already turns a culture's share into `expansionism`, so the percents lean the
generated map the same way. FMG also reserves land for neutral free burgs by a percent
(`states.freeBurgs`); a later slice can hand it a core world's remainder.

### 5.2 Engine: a culture's second parent

`SystemCultureRecord.coParentCultureId?: string`, set when a culture is synthesized from two roots.
It used to live only in `dialectNote`, with the co-parent always the first other root. Shipped in
Phase 1: the field is set and the co-parent is drawn by weight, like the sponsors.

### 5.3 Engine: delta-V lanes (D5)

A new pure module, `src/model/system/system-routes.ts`, run after the society in
`rebuildModelSociety`. Its result is kept on `SystemModel.routes`: derived, never saved.

```ts
export interface SystemRoute {
  id: string;
  fromBodyId: string;
  toBodyId: string;
  kind: "trunk" | "feeder";
  /** the Hohmann cost between the two orbits, m/s */
  deltaVMs: number;
  /** half the transfer orbit's period, days */
  transferDays: number;
  /** how often the launch window recurs, days */
  synodicDays: number;
}
```

- **Nodes** are the planets with at least one polity. A moon shares its planet's orbit and inherits
  its lanes.
- **Edges** are a minimum spanning tree by Δv (feeders) plus one trunk from each core world to its
  major holdings, the topology §7.3 of the colonization plan described.
- **Δv** is the Hohmann transfer between circular orbits of radii $r_1 < r_2$ around a star of mass
  $M$, with $\mu = G M_\odot M$:
  $\Delta v_1 = \sqrt{\mu/r_1}\,(\sqrt{2r_2/(r_1+r_2)} - 1)$ and
  $\Delta v_2 = \sqrt{\mu/r_2}\,(1 - \sqrt{2r_1/(r_1+r_2)})$.
  Eccentricity and the moons' gravity are ignored. The transit is half the transfer period and the
  window is the synodic period of the two orbits. For Sol this gives Earth→Mars 5.6 km/s and
  Earth→Jupiter 14.4 km/s.

### 5.4 Engine: asteroid belts (D12) — **shipped**

- **Astro.** `generateSystem` rolls zero to two belts: annuli `[innerAU, outerAU]` placed in orbit
  gaps of 1.45× or wider, or just outside the snow line, deterministic from the system seed and
  named from the system designation (or the star's name). A belt's band never covers a planet's
  orbit. The Sol preset carries the Main Belt split around Ceres: an `Inner Main Belt` (2.06–2.5 AU)
  and an `Outer Main Belt` (2.98–4.7 AU). A belt is not a body: no surface, never landable, absent
  from `SolarSystem.bodies`.
- **Society.** `SystemSociety.belts: Record<string, BeltSociety>` carries at most a syndicate or two
  per belt, drawn by the major powers' weights (their core-world shares): `kind: "syndicate"`,
  `originBodyId` at the backing power's seat, named after the belt ("Main Belt Guild"), claiming
  5–35% of the belt. Many belts roll wild.
- **Chart.** A dotted annulus between the two radii with claim arcs along it (under the claims
  toggle); the legend lists belt syndicates as holdings of the powers that back them.

### 5.5 Engine: portals (D5) — **shipped**

Hand-placed, so they are user data and are saved. `portals?: Array<{ id, fromBodyId, toBodyId, name? }>`
joins `AstralSystemRecordSchema` and the sector file's `SystemOptionsSchema`, like `orbitOverrides`.
Body ids are stable across rerolls (`planet-2`); a portal whose body no longer exists is dropped when
the system is adopted. The chart draws each portal as a straight amber chord with a gate diamond at
each end, above the lanes; **Add portal** starts a two-click placement (origin world, then
destination), a click on a chord opens an inspector row with rename and remove, and a click on empty
chart space clears the selection. Duplicate pairs and self-links are refused.

### 5.6 The chart model (D6)

A pure resolver builds what the stage draws, one record per world and per belt:

```ts
interface ChartWorld {
  body: CelestialBody;
  /** drawn from a loaded real map */
  mapped: boolean;
  claims: Array<{
    name: string;
    color: string;
    share: number;
    kind: SystemPolityRecord["kind"];
    originBodyId?: string;
    cultureId: string;
  }>;
  cultures: Array<{
    name: string;
    color: string;
    share: number;
    parentCultureId?: string;
    coParentCultureId?: string;
  }>;
}

interface ChartBelt {
  id: string;
  name: string;
  innerAU: number;
  outerAU: number;
  claims: Array<{ name: string; color: string; share: number }>;
}
```

A world is *mapped* when its real map is loaded: the active world or one parked in this session. A
pinned world becomes mapped once it is opened. For a mapped world the claims are that world's land
area per state over all land area (`cells.state`, `cells.h >= 20`, `cells.area`), and the cultures
likewise from `cells.culture`. Every other world reads `society.bodies[id]`, and belts read
`society.belts`. The controller makes the choice because it knows the parked worlds; the bridge only
draws.

### 5.7 Layout (D7) — **shipped; final form is a voronoi treemap** (radial fan → log axis → flex strip → voronoi)

The chart is a **voronoi treemap that fills the viewport**:

- **One roughly-equal cell per world or belt**, scattered across the page. Deterministic seed
  scatter from the system seed (`.../chart-layout/WxH`), clipped to the viewport, then four Lloyd
  relaxations so each seed sits at its cell centroid. Built on `d3.Delaunay` from the existing d3
  bundle — no new dependency.
- **Rank, not scale.** The cells nearest the sun's edge take the innermost orbits: items are
  ordered by their `anchorAU` (planet orbit / belt inner edge) and assigned to cells ordered by
  centroid distance from the sun's anchor. The sun sits half off the left edge (horizontal) or
  bottom edge (vertical); a resize that changes the aspect re-lays the treemap.
- **Choropleth.** Each cell is tinted with its dominant claimant's colour — the FMG political-map
  feel — with the exact claim shares still shown in the ring around the world disc, and neutral
  dark fill for unclaimed space (toggle under Claims).
- **Moon subdivision.** A planet's claimed moons subdivide its cell into smaller sub-cells (sub-
  voronoi intersected with the parent polygon via convex clipping), each with the moon's disc at
  its centroid; unclaimed moons collapse into a count badge.
- **Belts** get their own grey cells with claims tooltip-listed and legend-listed like worlds.
  **Habitable worlds** carry a green outline on their cell (Zones toggle) — no empty cell is
  reserved for the habitable zone.
- **Ties, lanes, portals** bow between cell centroids; labels sit under each disc.

### 5.8 The other layers

| Layer | Drawn as | Ships in |
| --- | --- | --- |
| Patronage | Dashed tie from the patron's arc on its origin world to the holding's arc, an arrow at the holding end, in the patron's colour | **Phase 4 shipped** |
| Lineage | Dotted tie from each parent culture's arc to its child's, in the parent's colour | **Phase 4 shipped** |
| Lanes | Curved arc between the two worlds, thicker where cheaper, in a neutral colour; Δv, transit and window on hover. Lanes touching the selected world are highlighted and the rest faint | **Phase 4 shipped** |
| Portals | Straight chord with a gate glyph at each end, above the lanes | Phase 6 |
| Legend | The major polities: swatch, name, seat world, share there, holdings elsewhere | **Phase 4 shipped** |

Shipped: ties run arc to arc — the patron's arc on its own world to the holding's arc — and fall back
to the nearest ring point on a mapped world. A blended culture draws two lineage ties, one per parent.
The lanes follow `SystemModel.routes` one to one and bow away from the star; the legend lists every
major power seated on a core with its share there and its holdings, and shows while the claims ring
is on. Phase 4 |

Ties run arc to arc because there are at most a handful of major polities, and the arc says which
one. On a mapped world, whose arcs are real states, a tie ends at the nearest point of the ring. A
tie may end on a belt's annulus.

### 5.9 Interaction and chrome (D10)

- **Mode.** `WorldViewportMode` gains `"chart2d"`. The existing segmented control reads
  `3D Orrery | 2D Chart` at system scale and `3D Globe | 2D Map` at planet scale. The chart mode
  exists only at system scale; leaving the system returns to `globe3d`.
- **Saving the mode.** The envelope keeps writing `globe3d` while the chart shows, so an older build
  still reads the file.
- **Create tab.** A `Core Worlds` segmented control (`One / Several / Auto`) beside System Culture
  & Society, persisted with the society like `cultureRegime`, with a summary line of its own
  (`Two cores: <world> · <world>`).
- **Display tab.** In chart mode the Solar System fold swaps the orrery chips and the time scrub
  for the chart's chips: Claims, Cultures, Patronage, Lineage, Lanes, Portals, Moons, Orbits, Zones,
  Labels. Claims is on by default.
- **Picking.** Hover shows a tooltip. A click opens the node's editor: a settled world's regions, a
  gas giant's body sheet (map and stats, no regions), or a belt's asteroid-sector sheet (map, stats
  and sector table). The chart has no bottom-right inspector card; portals still open their inline
  rename/remove row. Body-list rows select instead of focusing in chart mode.
- **Pan and zoom** on the chart's own SVG, with a `Fit` control for the whole system.
- **Portals.** An `Add portal` button starts a two-click placement, origin world then destination.
  A click on a portal opens an inspector row with rename and remove. The legacy `toggleMapPlacement`
  is bound to `#viewbox`, so the stage keeps its own placement state.
- **Styles.** One new component stylesheet, `src/shell/styles/system-chart.css` (`.astral-chart`), on
  tokens, per `src/shell/AGENTS.md`.
- **Disc art.** Worlds draw as lit spheres: a radial gradient lit toward the star over procedural
  archetype art (gas-giant bands and a storm spot, terran continents and polar caps, craters on
  rocky worlds, fracture veins on ice and lava on volcanic), seeded per body. Ringed bodies wear a
  two-half ellipse ring. A mapped world wears its real map instead: `paintWorldCanvas` snapshots are
  passed per bodyId and clipped into the disc under the same light overlay.
- **Chrome placement.** The legend sits top-right (the menu drawer owns the top-left corner). FMG's
  bottom `#tooltip` banner is cleared on entering the system tier; the sector + polity line
  (province/state full names) moves into the breadcrumb footer as a top line above the
  `System <name>` row, and is cleared again on returning to the sector.

### 5.10 What the orrery sees of it

`SystemLayer` is not edited. The selection (`selectedBodyId`) is the only state the two views share.

## 6. Phases

Each phase ships alone. Engine changes stay in `src/model/` and `src/bridge/system/`; the viewport
bridge and the shell carry presentation only, per `src/shell/AGENTS.md`. A phase that adds an option
necessarily touches both sides of that seam.

### Phase 1 — Engine foundations: shares, origins, lineage, lanes (no UI) — **shipped**

**Files:** `src/model/system/system-society.ts`, `src/model/system/system-routes.ts` and
`src/model/system/__tests__/`, `src/bridge/system/system-model.ts` (+ tests).

- `SystemPolityRecord.share` and `originBodyId` (replacing `patronBodyId`), `SystemSociety.cores`
  (length one for now), the `polityShares` input, the core split with an unclaimed remainder,
  weighted sponsors and charter sizes, claimed totals by role, culture shares following.
- `coParentCultureId`.
- `generateSystemRoutes` and `SystemModel.routes`.

The schema is multi-core-ready here, so Phase 2 is a generator change, not a schema change.

**Acceptance:** on every body the shares lie in (0, 1] and sum to at most 1; a generated core world
leaves land unclaimed; supplied shares are used as given; across many seeds a large core percent
sponsors more often than a small one; the Sol Δv table holds; the routes are a tree plus trunks and
the same seed gives the same routes.

### Phase 2 — Engine: several core worlds (D11) — **shipped**

**Files:** `src/model/system/system-society.ts` and tests, `src/bridge/system/system-model.ts`,
`src/bridge/world-persistence.ts`, `src/bridge/system/sector-file.ts`,
`src/shell/shell-state.ts`, `src/shell/tabs/create-tab.ts`.

- The `coreWorlds` option and its resolution; natives spread across the cores; possessions and
  contested cores; per-moon ownership; the Create control and its summary line; persistence beside
  `cultureRegime`.

**Acceptance:** a several-core system seats natives on distinct worlds and holds foreign worlds from
them; weights decide who wins a contested world over many seeds; `one` reproduces Phase 1; the
option round-trips through envelope and sector file.

### Phase 3 — The chart stage: worlds, rings, moons, mode — **shipped** (layout reworked twice on visual review; final form is the voronoi treemap of §5.7)

**Files:** new `src/bridge/system/system-chart-stage.ts` and
`src/bridge/system/system-chart-layout.ts`, `src/bridge/viewport-mode-bridge.ts`,
`src/shell/shell-state.ts`, `src/shell/shell-mount.ts`, `src/shell/tabs/layers-tab.ts`,
`src/shell/styles/system-chart.css` (+ tests).

- The mode and the relabelled toggle; the chart model resolver (§5.6); the layout (§5.7); claims
  and cultures rings; moons; orbits, zones and labels; the mapped mark; hover, select and fit.

**Acceptance:** the toggle switches at system scale and the orrery is untouched; ring arcs match
the resolver's shares; a mapped world shows its real states; a several-core system reads the same
as a one-core one; positions do not depend on `orbit.angleRad`.

### Phase 4 — Ties, lanes, legend — **shipped**

**Files:** the chart stage and layout, `src/shell/tabs/layers-tab.ts`.

- Patronage and lineage ties; lanes from `model.routes` with the hover readout and the selection
  highlight; the legend with seat worlds and holdings.

**Acceptance:** every holding has a patron tie back to its origin world; a two-parent culture has
two lineage ties; the lanes match the engine's list; the legend's holdings match the rings.

### Phase 5 — Asteroid belts (D12) — **shipped**

**Files:** `src/model/physical/astral-system/` (belts in the roll and the Sol preset),
`src/model/system/system-society.ts`, `src/bridge/system/system-model.ts`, the chart stage and
layout (+ tests).

- Belt annuli in the astro roll; belt claims and syndicates; the chart annulus and its arcs.

**Acceptance:** belts are deterministic per seed and never landable; belt claims sum to at most 1;
the Sol preset shows its Main Belt with claims.

### Phase 6 — Hand-placed portals (D5) — **shipped**

**Files:** `src/bridge/world-persistence.ts`, `src/bridge/system/sector-file.ts`,
`src/bridge/system/system-model.ts`, `src/shell/shell-state.ts`, `src/shell/shell-mount.ts`,
`src/shell/tabs/layers-tab.ts`, the chart stage (+ tests).

- `portals` on the system record and in the sector file; `updateModelPortals`; the two-click
  placement; rename and remove; orphan portals dropped.

**Acceptance:** a portal survives an envelope round trip and a sector export and import; a reroll
that removes a world drops its portals.

### Phase 7 — Polish (backlog)

Mini-globes from the orrery's preview textures; ships along the lanes, as `draw-trade-animation.ts`
does; export to PNG and SVG; a core world's remainder handed to FMG as `states.freeBurgs`; a real
map's measured shares fed back into colony ownership.

## 7. Tests

- **Vitest.** `system-society.test.ts`: shares, weights, supplied input, the lineage link, several
  cores seating natives on distinct worlds, possessions and contested cores. `system-routes.test.ts`:
  the Sol Δv table, tree plus trunks, settled planets only, determinism. `system-chart-layout.test.ts`:
  the even spread, moons on the ray, radii monotone in AU, belt annuli between their radii.
  `system-model.test.ts`: routes rebuilt with the society; portals kept. `world-persistence.test.ts`
  and `sector-file.test.ts`: `coreWorlds` and portals round-trip, and the mode saved as `globe3d`.
  `shell-mount.test.ts`: the relabelled toggle, the chart chips, selecting without a flight, portal
  placement, the Core Worlds control.
- **E2E** (never run automatically): boot, enter a system, switch to `2D Chart`, see the rings of a
  claimed world, toggle Cultures, read a lane tooltip.

## 8. Docs

- This plan.
- `docs/wiki/Astral-Cartographer.md`: the chart under *Moving between views*, and the two orrery
  statements that describe the legacy renderer (controlling-state colours, moons out of the scene).
- `docs/wiki/Orogen-Globe.md` §5; `Setting-Packs.md` (core worlds and the regime map);
  `Save-Format.md` (`coreWorlds`, `portals`); `astral-system-details.md` (belts).

## 9. Risks and open points

- **Phases 1–2 change what existing seeds generate.** Sponsors, charter names and shares on every
  world change under the same `societySeed`, and tests that pin them need updating.
- **The §5.1 rule is a reading of D8, D9 and D11.** The ranges, the dominant native, the local
  share, the per-role claimed totals and the regime map for `auto` all need a yes.
- **"Driven from above" is an input hook only in Phase 1.** Measuring a loaded map and feeding it
  back is Phase 7. Open: D9 implies that editing a core world's map reshuffles its holdings, which
  is a large side effect for a border edit.
- **Plan and real states are bound by index** (`applySystemPolityContext`), which breaks once states
  are added or removed. Measured shares need a stable match: name first, index as the fallback.
- **A possession's culture usually descends from its ruler.** The chance, and conquered natives with
  no lineage at all, are open.
- **Belt placement interacts with the Titius–Bode ladder.** The first cut puts belts in the widest
  orbit gaps; whether a belt should ever displace a planet slot is open.
- **Readability at fit zoom.** The inner orbits crowd on the log curve. The even spread and the
  non-scaling strokes are the first answer; chart-specific glyph sizes the second.
- **No export** until Phase 7.
