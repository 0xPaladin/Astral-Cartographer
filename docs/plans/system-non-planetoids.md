# Plan — Non-Planetoids: Tracking and Editing Belts, Stations, and Megastructures

Updated: 2026-12-07. **Status: planned (Phase 1–5).**
Inputs: [system-chart.md](system-chart.md), `src/model/system/solar-system.ts`,
`src/model/system/system-society.ts`, `src/model/system/system-routes.ts`,
`src/bridge/system/system-model.ts`, `src/bridge/system/system-chart-layout.ts`,
`src/bridge/system/system-layer.ts`, `src/bridge/world-persistence.ts`,
`src/bridge/system/sector-file.ts`, `src/shell/tabs/system-editors.ts`,
`src/shell/tabs/editors-tab.ts`.

## 1. Goal

Support tracking, editing, claiming, routing, and visualizing non-planetoid system entities across
both the **3D Orrery** and the **2D System Chart**:

- **Asteroid belts & debris fields** (`belt`): upgrade existing procedural belts from read-only
  scenery into editable, addable, removable, routable system entities.
- **Discrete artificial structures** (`station`): shipyards, bastions, trade hubs, O'Neill/habitat
  cylinders, research outposts, mining rigs, and Precursor waystations anchored to a star, planet,
  moon, or belt.
- **Mega-habitats** (`orbital`, `ringworld`): Culture-style Orbitals (planet-like star-orbiting
  habitats) and Niven-style Ringworlds (star-encircling bands), tracked at system scale now with a
  schema hook planned for future cylindrical/strip 2D FMG maps.
- **Stellar megastructures** (`dyson`): Dyson swarms, Dyson shells, and Matrioshka brains wrapping
  the primary star.

## 2. Decisions

| # | Decision | Why |
| --- | --- | --- |
| D1 | **Manual first.** | Belts keep their deterministic `rollBelts` baseline and become editable; artificial structures (`station`, `orbital`, `ringworld`, `dyson`) are GM-authored first with no mandatory procedural roll on system adoption. |
| D2 | **Full participation.** | Belts and structures participate in **Polities & Claims**, **Cultures** (origins/holdings), **Delta-V Routes**, **Portals**, **2D Chart**, **3D Orrery**, and the **Inspector**. |
| D3 | **Typed physical collections + unified `SystemNode` addressing.** | Keep `bodies` (`planet \| moon`), `belts`, and `structures` cleanly typed instead of cramming `density`/`hydrographics` onto stations, while exposing a unified node view (`SystemNode`) for society, routes, portals, selection, and chart layout. |
| D4 | **Two new editors: `Belts` and `Structures`.** | Separate table-based FMG dialogs in `system-editors.ts` wired to two chips in `editors-tab.ts` alongside `Planets` and `Moons`. |
| D5 | **Mapability hook planned for later.** | `orbital` and `ringworld` carry physical habitability fields (`atmosphere`, `hydrographics`, `HI`, dimensions) and a `mapTopology: "strip2d"` capability marker, while remaining non-sphere-landable (`isLandable` stays false) until a flat cylindrical FMG surface adapter is built. |
| D6 | **Sparse overrides for procedural belts; explicit locked records for authored entities.** | Follows existing `bodyOverrides` / `portals` / `routesOverride` persistence: untouched procedural systems store zero extra bytes; locked edits, additions, and removals round-trip through `AstralSystemRecordSchema` and `SectorFileSchema`. |

## 3. Data Model & Addressing

### 3.1 Belts (`SystemBelt`)

Extend `Belt` (`src/model/physical/astral-system/system.ts`):

```ts
export type BeltComposition = "silicate" | "metallic" | "icy" | "debris";
export type BeltDensity = "sparse" | "moderate" | "dense";

export interface Belt {
  id: string; // procedural: "belt-0", custom: "belt-custom-..."
  name: string;
  innerAU: number;
  outerAU: number;
  composition?: BeltComposition; // default "silicate"
  density?: BeltDensity; // default "moderate"
}

export interface BeltOverride {
  name?: string;
  innerAU?: number;
  outerAU?: number;
  composition?: BeltComposition;
  density?: BeltDensity;
  removed?: boolean; // tombstone for hiding a procedurally rolled belt
  lock?: boolean;
}
```

### 3.2 Artificial Structures (`SystemStructure`)

New discriminated types in `src/model/system/system-structures.ts`:

```ts
export type StructureKind = "station" | "orbital" | "ringworld" | "dyson";
export type StructureStatus = "active" | "construction" | "derelict" | "ruin";

export type StructureAnchor =
  | { type: "star"; orbitAU: number } // standalone heliocentric, Orbital, Ringworld, Dyson
  | { type: "body"; parentId: string; zone: "low" | "high" | "lagrange" }
  | { type: "belt"; beltId: string };

export interface BaseStructure {
  id: string; // e.g. "struct-1"
  name: string;
  kind: StructureKind;
  anchor: StructureAnchor;
  status: StructureStatus;
  notes?: string;
  lock?: boolean;
}

export interface StationStructure extends BaseStructure {
  kind: "station";
  role: "shipyard" | "citadel" | "trade_hub" | "habitat" | "mining" | "research" | "waystation";
  tier: "outpost" | "station" | "citadel" | "arcology";
  gravity: "zero_g" | "spin" | "artificial";
}

export interface OrbitalStructure extends BaseStructure {
  kind: "orbital"; // Culture-style Orbital (star-orbiting ring habitat)
  diameterKm: number; // default ~3_000_000
  widthKm: number; // default ~2_000
  gravityG: number;
  atmosphere: string;
  hydrographics: number;
  HI: number;
  mapTopology?: "strip2d"; // planned hook for Phase 6+
}

export interface RingworldStructure extends BaseStructure {
  kind: "ringworld"; // Niven-style star-encircling ring (anchor.type === "star")
  widthKm: number; // default ~1_600_000
  rimWallKm: number;
  shadowSquares: boolean;
  atmosphere: string;
  hydrographics: number;
  HI: number;
  mapTopology?: "strip2d"; // planned hook for Phase 6+
}

export interface DysonStructure extends BaseStructure {
  kind: "dyson"; // Star-wrapping swarm / shell / brain (anchor.type === "star")
  variant: "swarm" | "shell" | "matrioshka";
  completionPct: number; // 0..100
}

export type SystemStructure =
  | StationStructure
  | OrbitalStructure
  | RingworldStructure
  | DysonStructure;
```

### 3.3 Unified Node View (`SystemNode`)

Pure helper in `src/bridge/system/system-nodes.ts` (or inside `system-model.ts`) projecting
`bodies`, active `belts`, and `structures` into a common read-only lookup for downstream modules:

- `id`, `name`, `nodeKind: "planet" | "moon" | "belt" | "station" | "orbital" | "ringworld" | "dyson"`
- `parentId: string | null` (planet for moons; body or belt for anchored stations; `null` for heliocentric)
- `orbitAU: number`:
  - `planet`: `body.orbit.semiMajorAxisAU`
  - `moon`: parent planet's `orbitAU`
  - `belt`: `(belt.innerAU + belt.outerAU) / 2`
  - `structure`: `anchor.orbitAU` when `star`, parent body's `orbitAU` when `body`, belt midpoint AU when `belt`
- `routeable: boolean` (true for planets, belts, and structures; planet-anchored stations/moons inherit or bridge cleanly—see §4.2)
- `claimable: boolean` (true for landable bodies, belts, and all structures)

### 3.4 `SystemModel` Additions

On `SystemModel` (`src/bridge/system/system-model.ts`):

- `beltOverrides?: Record<string, BeltOverride>` (plus `customBelts?: Belt[]` or `BeltOverride` entries for `belt-custom-*`)
- `structures: SystemStructure[]`
- `developments: SystemDevelopment[]` — the separate location-anchored development layer for regions, belts, structures and orbits; see [system-developments.md](system-developments.md). It is not a `SystemStructure` subtype.
- `persistedSystemOverrides(model)` exports only `lock: true` belt overrides/custom belts, `lock: true` structures and `lock: true` developments (matching `bodyOverrides` and `portals` behavior).

## 4. Subsystem Integration (Full Participation)

### 4.1 `SystemSociety` (`src/model/system/system-society.ts`)

- Add `structures: Record<string, StructureSociety>` alongside `bodies` and `belts` (or generalize `holdings` while keeping `bodies`/`belts` backward-compatible in saved envelopes):
  ```ts
  export interface StructureSociety {
    structureId: string;
    role: BodySettlementRole;
    polities: SystemPolityRecord[];
    cultures: BodyCultureShare[];
    summary: string;
  }
  ```
- **Polity & Culture origins:** Allow `SystemCultureRecord.homeBodyId` and `SystemPolityRecord.originBodyId` (keeping property names for save compatibility, or accepting any `SystemNode` id) to point to a structure (e.g., an Orbital or Citadel) or belt!
- **Orbitals & Ringworlds as cores:** An `orbital` or `ringworld` with claims can act as a `core` / major seat in `SystemSociety.cores` and appear in the Chart Legend with its holdings elsewhere.
- **Unclaimed defaults:** Newly added belts/structures start unclaimed (`polities: []`) until claims are assigned in `Polities & Claims` (or optionally seeded when added via a quick-claim dropdown).

### 4.2 Delta-V Routes & Portals (`src/model/system/system-routes.ts`, `system-model.ts`)

- **Routes (`generateSystemRoutes`):**
  - Replace `isSettledPlanet` with `isSettledRouteAnchor(node, society)`: any heliocentric node (`planet`, `belt`, or `star`-anchored `structure`) with `polities.length > 0`, **plus** settled `body`/`belt`-anchored stations if we want distinct local/interplanetary nodes (note: Hohmann transfer between two nodes at identical `orbitAU` should return `deltaVMs: 0` or a nominal orbital-rendezvous cost, e.g. `100 m/s` / `1 day`, instead of `NaN` or `0` division).
  - Validate `routesOverride` against `knownNodeIds` (all `bodies`, active `belts`, `structures`) instead of `bodies` only.
- **Portals (`SystemPortal`):**
  - Validate `fromBodyId` / `toBodyId` against `knownNodeIds` so portals can link any world, belt, station, Orbital, Ringworld, or Dyson swarm.
  - Note: keep field names `fromBodyId` / `toBodyId` on `SystemPortal` / `SystemRoute` so existing `.sector.gz` and `.map` envelopes remain 100% backward-compatible.

### 4.3 2D System Chart (`system-chart-layout.ts`, `system-chart-stage.ts`)

- **Voronoi cells:**
  - `star`-anchored `station`, `orbital`, and `dyson` / `ringworld` nodes get cells in the treemap ordered by `orbitAU` (with `dyson` and `ringworld` placed at the innermost rank near the star edge, or drawn as a dedicated star-adjacent ring/arc when `orbitAU` sits inside the inner planets).
  - `body`-anchored `station` nodes subdivide their parent planet's Voronoi cell right alongside `moonCells` (as `subCells` / `stationCells` with a hexagonal/diamond/ring glyph so stations visually differ from spherical moons).
  - `belt`-anchored `station` nodes render inside their parent belt's cell (anchored near a belt region centroid).
- **Glyphs & rings:**
  - `station`: crisp geometric marker (diamond/octagonal hub) + claim/culture arcs.
  - `orbital`: double-ring torus icon + claim/culture arcs + habitable green cell outline when `HI <= 2`.
  - `ringworld`: wide segmented arc/band icon + claim/culture arcs + habitable outline when `HI <= 2`.
  - `dyson`: radial segmented sun-cage / swarm stipple glyph + claim/culture arcs.
- **Toggles & interaction:**
  - Add an optional `structures` chart chip (or group under existing layers with `Claims`, `Labels`, `Lanes`, `Portals`, `Patronage`, `Lineage` all applying automatically).
  - Clicking any belt or structure cell/glyph selects it and opens its card in `#astral-inspector`; two-click portal placement works on belts and structures identically to planets.

### 4.4 3D Orrery (`src/bridge/system/system-layer.ts`)

Add a `structureGroup` and `beltGroup` in `SystemLayer`:

- **Belts:** Instanced/point-cloud particle ring (`THREE.Points` or `InstancedMesh` low-poly rocks) distributed randomly (seeded by `belt.id`) between `orbitSceneRadius(innerAU)` and `orbitSceneRadius(outerAU)`, plus an invisible/subtle clickable torus collider for selection.
- **Stations:** Distinct low-poly emissive/metallic hub geometry (`OctahedronGeometry` / stacked rings) on:
  - `body`-anchored: a `moonTier` orbit ring around the parent planet (after moons, using `moonNeighbourhoodRadius`).
  - `belt`-anchored: orbiting within the belt's scene radius band.
  - `star`-anchored: heliocentric orbit ring at `orbitSceneRadius(orbitAU)`.
- **Culture Orbitals:** Thin tilted `TorusGeometry` / open cylinder band orbiting the star at `orbitSceneRadius(orbitAU)` (scaled to read clearly at system zoom without dwarfing planets).
- **Ringworlds:** Star-centered thin `CylinderGeometry` (openEnded) / band at `orbitSceneRadius(orbitAU)` with subtle day/night inner glow.
- **Dyson Swarms:** Star-centered wireframe geodesic / rotating orbital swarm rings / stipple cloud at `orbitSceneRadius(orbitAU)` whose density and opacity scale with `completionPct`.
- **Picking & Labels:** Raycast includes belt colliders and structure meshes, emitting `SystemPick` variants (`kind: "body" | "belt" | "structure"`) to `GlobeStage` and `shell-mount.ts`.

### 4.5 Inspector, Selection & Persistence

- **`SystemPick` (`src/bridge/globe-stage.ts`) & `shell-state.ts`:**
  - Generalize `SystemPick` to a union: `{ kind: "body"; body } | { kind: "belt"; belt } | { kind: "structure"; structure }`.
  - Track `selectedNodeId` (with `selectedBodyId` kept as an alias or synced getter for body-specific actions) so clicking a belt or structure in 2D Chart, 3D Orrery, or an editor `Locate` button selects it cleanly and updates `#astral-inspector`.
- **Inspector (`src/shell/shell-mount.ts`):**
  - **Belt card:** Name, `innerAU – outerAU`, composition, density, active polities, quick button `Open Belts Editor`.
  - **Structure card:** Name, kind/subtype/status badge, anchor description, key dimensions/completion/HI, active polities, notes preview, quick button `Open Structures Editor` (plus disabled `Map Surface (Planned)` or omitted until strip-map phase).
- **Persistence (`src/bridge/world-persistence.ts`, `src/bridge/system/sector-file.ts`):**
  - Add Zod schemas `BeltOverrideSchema` and `SystemStructureSchema` (discriminated union on `kind`) + `StructureSocietySchema` inside `SystemSocietyOverrideSchema`.
  - Add optional `beltOverrides`, `customBelts`, `structures` to `AstralSystemRecordSchema` and pick them into `SectorSystemSchema`. Existing `.map` and `.sector.gz` files parse unchanged because all new fields are optional.

## 5. Editors UI (`src/shell/tabs/editors-tab.ts`, `src/shell/tabs/system-editors.ts`)

### 5.1 `editors-tab.ts`

In the system-scale panel, add `Belts` and `Structures` chips:

```
[ Planets ] [ Moons ]
[ Belts ]   [ Structures ]
[ Cultures ] [ Polities & Claims ]
[ Routes ]  [ Portals ]
```

### 5.2 `Belts` Editor (`openSystemBeltsEditor`)

FMG table dialog (`initEditorTable`, `EditorColumn`, sorting, column visibility, search, `Locate`, `Lock`):

- **Columns:** Color/Composition swatch, Name (input), Inner AU (number), Outer AU (number), Composition (select: `silicate | metallic | icy | debris`), Density (select: `sparse | moderate | dense`), Locate, Lock, Remove.
- **Toolbar:** `+ Add Belt` (places a new belt in the widest gap or at `2.5–3.0 AU` with `lock: true`), `Restore Procedural Belts` (optional reset of tombstones), `Refresh`.
- **Validation:** Enforce `innerAU < outerAU` and recompute society/routes/chart/orrery live.

### 5.3 `Structures` Editor (`openSystemStructuresEditor`)

FMG table dialog with filter bar (`Search` + `Kind: All | Stations | Orbitals | Ringworlds | Dyson`) and expandable/inline detail controls for kind-specific properties:

- **Columns:** Kind badge, Name (input), Kind (select), Anchor (`Star` / `Planet` / `Moon` / `Belt` target selector + AU or zone), Role / Variant (context-aware select: station role, Dyson variant, etc.), Status (`active | construction | derelict | ruin`), Key Stat (editable: `% complete` for Dyson, `Width km` / `HI` for Orbital/Ringworld, `Tier` for Station), Locate, Lock, Remove.
- **Detail / Edit Modal or Sub-row** (optional click-to-edit button per row for Orbital/Ringworld atmospheric & `HI` fields so the main table stays compact and clean within FMG's table width conventions).
- **Toolbar:** Quick-add buttons or `+ Add Structure` dropdown (`Station`, `Culture Orbital`, `Ringworld`, `Dyson Swarm`), defaulting to `lock: true`.

### 5.4 Updates to Existing System Editors

- **`Polities & Claims` & `Culture Claims`:** Extend `scope` from `"body" | "belt"` to `"body" | "belt" | "structure"`, listing active belts and all structures in target dropdowns and claim rows.
- **`Cultures`:** Allow `homeBodyId` selector to include structures (especially `orbital` and `ringworld`).
- **`Routes` & `Portals`:** Include belts and structures in endpoint dropdowns (`bodyOptionsHtml` → `nodeOptionsHtml` grouped by Planets, Moons, Belts, Structures).

## 6. Phases

Each phase ships independently and passes unit tests (`vitest`) + `npm run lint` + `npm run build`:

1. **Phase 1 — Model, Addressing & Persistence (`no UI`) — shipped**
   - `src/model/system/system-structures.ts` (types & helpers).
   - `Belt` upgrades (`composition`, `density`, `BeltOverride`) in `system.ts` / `system-model.ts`.
   - `SystemNode` resolution + `updateModelBelts` / `updateModelStructures` in `system-model.ts`.
   - Zod schemas in `world-persistence.ts` and `sector-file.ts`.
   - **Tests:** unit tests for belt overrides/tombstones, structure CRUD, `SystemNode` orbit resolution, and envelope + sector-file round-trips.
2. **Phase 2 — Society, Routes & Portals Integration — shipped**
   - `StructureSociety` in `system-society.ts` + `applySocietyOverride` / `updateModelSystemPolities` / `updateModelSystemCultures`.
   - `generateSystemRoutes` and `updateModelRoutes` / `updateModelPortals` updated to accept all `SystemNode` ids (handling same-orbit rendezvous cost).
   - **Tests:** `system-society.test.ts`, `system-routes.test.ts`, `system-model.test.ts`.
3. **Phase 3 — `Belts` & `Structures` Editors + Existing Editor Selectors — shipped**
   - `openSystemBeltsEditor` and `openSystemStructuresEditor` in `system-editors.ts`.
   - Chips in `editors-tab.ts`, controller methods in `shell-state.ts`.
   - Updated target/endpoint lists in `Polities & Claims`, `Culture Claims`, `Cultures`, `Routes`, `Portals`.
   - **Tests:** controller mutation tests in `shell-state` / `system-editors`.
4. **Phase 4 — 2D System Chart & Inspector — shipped**
   - `system-chart-layout.ts` & `system-chart-stage.ts`: heliocentric structure cells, nested planet/belt station sub-cells, distinct SVG glyphs (`station`, `orbital`, `ringworld`, `dyson`), claim/culture rings, ties, lanes, portals, legend entries.
   - `SystemPick` generalization + `#astral-inspector` cards for belts & structures.
   - **Tests:** `system-chart-layout.test.ts`, `system-chart-stage.test.ts`.
5. **Phase 5 — 3D Orrery Visualization & Picking — shipped**
   - `SystemLayer` (`src/bridge/system/system-layer.ts`): instanced belt particles, station meshes, orbital torus, ringworld band, Dyson swarm geometry scaled by `completionPct`, raycast picking & labels.
   - **Tests:** pure geometry/radius helper tests in `system-layer.test.ts` / `system-scale.test.ts`.
6. **Phase 6 (Planned Future Hook) — Strip-World 2D Mapability for Orbitals & Ringworlds**
   - Out of scope for initial ship; enabled cleanly by `OrbitalStructure` / `RingworldStructure` `mapTopology: "strip2d"` + `atmosphere` / `hydrographics` / `HI` fields.
   - When built later: introduce a `StripWorld` surface recipe that generates a cylindrical east-west wrapping FMG `grid`/`pack` (opening directly in `map2d` without spherical Orogen globe).
