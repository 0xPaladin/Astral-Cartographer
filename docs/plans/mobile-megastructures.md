# Plan — Mobile Megastructures (Worldships & Capital Vessels)

Updated: 2026-12-11. **Status: Phases 1–5 shipped.**
Inputs: [system-non-planetoids.md](system-non-planetoids.md), `src/model/system/system-structures.ts`, `src/bridge/system/sector-file.ts`, `src/shell/shell-state.ts`, `src/shell/shell-mount.ts`, `src/controllers/astral-megastructures.ts`, `src/bridge/system/system-model.ts`, `src/bridge/system/system-nodes.ts`, `src/bridge/system/system-chart-layout.ts`, `src/bridge/system/system-chart-stage.ts`, `src/bridge/system/system-layer.ts`, `src/model/system/wildland-economy.ts`.

## 1. Goal

Support **mobile, self-contained mega-capital vessels** ("Megaships": worldships, arks, mobile foundries, fleet carriers, strategic dreadnoughts, and deep-space survey cruisers) that operate at **sector scale**—cruising through interstellar space, transiting between star systems, or docking inside a star system—while remaining trackable, editable, and filterable inside the **Sector Megastructures Editor** (`Menu > Sector > Editors > Megastructures`) alongside stationary structures (`station`, `orbital`, `ringworld`, `dyson`).

## 2. Design Principles

| # | Decision | Why |
| --- | --- | --- |
| D1 | **Generic sci-fi taxonomy.** | Use setting-neutral terms (`worldship`, `ark`, `foundry`, `fleet_carrier`, `dreadnought`, `survey_cruiser`; governance like `autonomous_ai`, `council`, `command_crew`, `collective`) with no franchise-specific IP. |
| D2 | **Single source of truth at sector level.** | A vessel cruising between stars has no single host `burgId`. Store vessels once in `SectorFile.vessels` (and `AstralShellController`), rather than moving copies between `SystemModel.structures`. |
| D3 | **Runtime projection into docked systems.** | When a vessel's location is `{ kind: "system", burgId, anchor }`, project it into that system's live view (2D System Chart, 3D Orrery, Inspector, routes, offworld trade) without persisting a duplicate inside `SectorSystem.options.structures`. |
| D4 | **Unified Sector Megastructures Editor.** | Extend `AstralMegastructures` (`src/controllers/astral-megastructures.ts`) so stationary megastructures and mobile megaships share one table, search, CSV export, and column-visibility UI, with location/course controls for mobile vessels. |
| D5 | **Status orthogonal to location.** | Keep operational `status` (`active`, `construction`, `derelict`, `ruin`) separate from `location` (`system`, `sector`, `transit`) so a vessel can be derelict in deep space or active while docked. |

## 3. Data Model & Persistence

### 3.1 `SectorVessel` (`src/model/astral/sector-vessels.ts`)

```ts
export const VESSEL_CLASSES = [
  "worldship",
  "ark",
  "foundry",
  "fleet_carrier",
  "dreadnought",
  "survey_cruiser"
] as const;
export type VesselClass = (typeof VESSEL_CLASSES)[number];

export const VESSEL_GOVERNANCES = [
  "autonomous_ai",
  "council",
  "command_crew",
  "collective",
  "automated"
] as const;
export type VesselGovernance = (typeof VESSEL_GOVERNANCES)[number];

export const VESSEL_CAPABILITIES = [
  "habitat",
  "shipyard",
  "foundry",
  "trade_hub",
  "diplomatic",
  "military",
  "research"
] as const;
export type VesselCapability = (typeof VESSEL_CAPABILITIES)[number];

export type VesselLocation =
  | { kind: "system"; burgId: number; anchor: StructureAnchor }
  | { kind: "sector"; x: number; y: number }
  | { kind: "transit"; fromBurgId: number; toBurgId: number; progress: number };

export interface SectorVessel {
  id: string;
  name: string;
  vesselClass: VesselClass;
  subClass?: string; // free-text hull series or designation
  status: StructureStatus; // "active" | "construction" | "derelict" | "ruin"
  location: VesselLocation;
  governance: VesselGovernance;
  commandName?: string; // shipboard AI, flagship captain, or council title
  lengthKm: number;
  widthKm: number;
  bays: number; // tender / docking bays
  speedLyPerDay: number;
  population: number; // self-contained resident & crew population
  capabilities: VesselCapability[];
  stateId?: number; // owning Empire in pack.states (0 = independent)
  cultureId?: number; // primary Species/Culture in pack.cultures
  notes?: string;
  lock?: boolean;
}
```

Defaults helper `createDefaultVessel(vesselClass, options)` + `normalizeVessel(vessel)`:
- `worldship`: `lengthKm: 60`, `widthKm: 20`, `bays: 24`, `speedLyPerDay: 8`, `population: 500_000_000`, `capabilities: ["habitat", "shipyard", "foundry", "trade_hub"]`.
- `ark`: `lengthKm: 35`, `widthKm: 12`, `bays: 8`, `speedLyPerDay: 4`, `population: 50_000_000`, `capabilities: ["habitat", "research"]`.
- `foundry`: `lengthKm: 25`, `widthKm: 10`, `bays: 16`, `speedLyPerDay: 6`, `population: 2_000_000`, `capabilities: ["shipyard", "foundry"]`.
- `fleet_carrier`: `lengthKm: 18`, `widthKm: 6`, `bays: 32`, `speedLyPerDay: 10`, `population: 500_000`, `capabilities: ["shipyard", "military", "diplomatic"]`.
- `dreadnought`: `lengthKm: 12`, `widthKm: 4`, `bays: 6`, `speedLyPerDay: 12`, `population: 120_000`, `capabilities: ["military"]`.
- `survey_cruiser`: `lengthKm: 4`, `widthKm: 1.5`, `bays: 4`, `speedLyPerDay: 14`, `population: 15_000`, `capabilities: ["research", "diplomatic"]`.

### 3.2 Persistence (`src/bridge/system/sector-file.ts`)

- Add `SectorVesselSchema` (validating `id`, `name`, `vesselClass`, `status`, discriminated `location`, numeric bounds) and optional `vessels: z.array(SectorVesselSchema).optional()` on `SectorFileSchema`.
- Existing `.sector.gz` files parse unchanged when `vessels` is omitted.
- In `AstralShellController.buildSectorFile()` / `importSector()`, round-trip `this.sectorVessels` cleanly (clearing on `generateSector()` / `resetSystemState()`).

## 4. Shell State & System Projection (`src/shell/shell-state.ts`)

### 4.1 Sector Vessel CRUD & Navigation
- Store `private sectorVessels: SectorVessel[] = []`.
- Expose on `AstralShellController`:
  - `listSectorVessels(): SectorVessel[]`
  - `addSectorVessel(input: Partial<SectorVessel> & { vesselClass: VesselClass }): SectorVessel`
  - `updateSectorVessel(vesselId: string, patch: Partial<SectorVessel> | ((cur: SectorVessel) => SectorVessel)): void`
  - `removeSectorVessel(vesselId: string): void`
  - `relocateVesselToSystem(vesselId: string, burgId: number, anchor?: StructureAnchor): void`
  - `plotVesselTransit(vesselId: string, fromBurgId: number, toBurgId: number, progress?: number): void`
  - `placeVesselInDeepSpace(vesselId: string, x: number, y: number): void`
  - `resolveVesselSectorPosition(vessel: SectorVessel): { x: number; y: number } | null` (uses `pack.burgs[burgId]` when docked, linear interpolation between `fromBurgId` and `toBurgId` when in transit, or `(x, y)` in deep space).

### 4.2 Unified Sector Megastructures Query
- Generalize `SectorStructureEntry` in `shell-state.ts` (or expose a discriminated union `SectorMegastructureRow`):
  - `{ entryKind: "structure"; burgId; systemName; starClass; stateId; stateName; provinceName; model; structure; society }`
  - `{ entryKind: "vessel"; vessel; systemName; starClass; stateName; provinceName; coords }`
- Update `listSectorStructures()` (or add `listSectorMegastructures()`) so `AstralMegastructures` reads both fixed structures and mobile vessels in one pass.

### 4.3 Live System Projection (Docked Vessels)
- Add a projection helper on `SystemModel` (`dockedVessels?: SectorVessel[]` or projected `VesselNode` entries alongside `structures`):
  - Whenever `enterSystemFromSector(burgId)` or `ensureSystemModel(burgId)` builds/restores a system—or when a vessel docks/undocks—sync docked vessels for `burgId`.
  - Keep `persistedSystemOverrides(model)` strictly ignoring projected vessels so they stay owned by `SectorFile.vessels`.

## 5. Sector Megastructures Editor Updates (`src/controllers/astral-megastructures.ts`)

### 5.1 Table Columns & Controls
- **Kind column & filter**: Add `Megaship` (`"vessel"`) or per-class option to `#sectorMegastructKind` (`All | Station | Orbital | Ringworld | Dyson | Megaship`), with distinct swatch color (e.g. `#a855f7`).
- **System / Location cell**:
  - Fixed structures: display host `systemName (starClass)` and editable `Anchor / Orbit` cell.
  - Megaships: editable **Location mode** selector (`Docked`, `Deep Space`, `Transit`):
    - `Docked`: `<select>` of non-removed star systems + anchor target/orbit control (changing system immediately moves the vessel).
    - `Deep Space`: editable `(x, y)` coordinates + map-pick button (`Set position on map`).
    - `Transit`: `From` system + `To` system + `%` progress slider/input.
- **Specs cell** (for megaships):
  - `vesselClass` `<select>`, `lengthKm` & `widthKm` inputs, `bays` input, `speedLyPerDay` input.
- **Environment / Command cell**:
  - `governance` `<select>` + `commandName` input (`Command AI / Helm`).
- **Demographics & Ownership**:
  - `Population`: editable `<input type="number">` for vessels (since their population travels with them rather than splitting a host star system's budget).
  - `Empire` / `Claims`: editable `stateId` `<select>` (and `cultureId` `<select>` in `Cultures`).
- **Row Actions**:
  - `Locate`: zooms sector map to `resolveVesselSectorPosition(vessel)`.
  - `Plot / Relocate`: activates one-click map target placement on the 2D sector map to move `(x, y)` or pick destination system.
  - `Open System` (`icon-pencil`): opens `AstralSystemEditor.open(burgId)` when docked (disabled in deep space).
  - `Fabricate Station` (optional quick action for `shipyard`/`foundry` vessels): spawns a `station` at the vessel's current system.
  - `Lock` & `Remove`.
- **Bottom Toolbar Add Controls**:
  - Extend `#sectorMegastructAddKind` to include `Megaship` classes (or `Megaship (Worldship)`, `Megaship (Ark)`, etc., plus a `Deep Space` option in `#sectorMegastructAddSystem` so users can spawn a vessel directly in deep space!).

## 6. Rendering & Simulation Integration

### 6.1 2D Sector Map Layer (`src/renderers/astral/`)
- Add a lightweight `vessels` / `megastructures` overlay (or render inside an existing astral layer) showing:
  - Distinct directional chevron/diamond marker at `resolveVesselSectorPosition(vessel)` colored by owning empire (`pack.states[stateId].color`).
  - Vessel name + class badge (`[WS]`, `[ARK]`, `[FDY]`, etc.) at close/medium zoom.
  - Dashed trajectory line from `fromBurgId` to `toBurgId` when `location.kind === "transit"`.
- Support click-to-select / hover tooltip and map-click placement when `Plot / Relocate` mode is active.

### 6.2 2D System Chart & 3D Orrery (`system-chart-stage.ts`, `system-layer.ts`)
- When a vessel is docked in the active system (`location.kind === "system"`):
  - **2D System Chart**: Render a sleek hull/chevron glyph in its anchored orbit cell or planet sub-cell, selectable in `#astral-inspector` with vessel specs and a button to open the Sector Megastructures Editor.
  - **3D Orrery**: Render a distinct elongated hull + ring/nacelle mesh at its anchored orbit radius.

### 6.3 Economy & Living World Hooks
- **Offworld Economy (`src/model/system/wildland-economy.ts`)**: Active docked vessels with `"shipyard"` or `"trade_hub"` capability act like an orbital port/foundry for their host system—halving local gravity-well transfer penalties or unlocking offworld trade while present.
- **Living World (optional phase)**: On sector simulation ticks, vessels with `location.kind === "transit"` advance `progress` according to `speedLyPerDay` and sector scale, automatically switching to `location.kind === "system"` on arrival.

## 7. Implementation Phases

1. **Phase 1 — Vessel Model & Sector Persistence (`no UI`) — shipped**
   - Added `src/model/astral/sector-vessels.ts` (`SectorVessel`, defaults, normalization).
   - Exported `StructureAnchorSchema` from `src/bridge/world-persistence.ts` and added `SectorVesselSchema` + optional `vessels` field to `SectorFileSchema` in `src/bridge/system/sector-file.ts`.
   - Unit tests in `src/model/astral/sector-vessels.test.ts` and `src/bridge/system/sector-file.test.ts`.
2. **Phase 2 — `AstralShellController` Vessel State & Unified Query — shipped**
   - Added `sectorVessels` state, CRUD (`listSectorVessels`, `addSectorVessel`, `updateSectorVessel`, `removeSectorVessel`), relocation/transit helpers (`relocateVesselToSystem`, `plotVesselTransit`, `placeVesselInDeepSpace`, `resolveVesselSectorPosition`), and unified `listSectorMegastructures()` in `src/shell/shell-state.ts`.
   - Wired `generateSector()`, `importSector()`, and `buildSectorFile()` persistence for locked vessels (`lock !== false`).
   - Unit tests in `src/shell/shell-vessels.test.ts`.
3. **Phase 3 — Sector Megastructures Editor Integration — shipped**
   - Extended `src/controllers/astral-megastructures.ts` to aggregate, filter, sort, create, edit, relocate, export to CSV, and remove both stationary system structures and mobile megaships in one table (`Location` mode `Docked` / `Deep Space` / `Transit`, vessel class/specs, governance/command, population, empire/culture ownership, capabilities toggle, and toolbar creation targeting either a star system or Deep Space).
   - Unit tests in `src/controllers/astral-megastructures.test.ts` covering mixed tables, filtering, creation, inline editing, relocation, and deletion.
4. **Phase 4 — 2D Sector Map Rendering & Interactive Course Plotting — shipped**
   - Added `src/renderers/astral/draw-vessels.ts` (`vessels` viewport layer registered in `src/renderers/layers.ts`, `src/renderers/viewport/viewport.ts`, and `src/data/astral-layer-labels.ts`) rendering directional megaship markers, docked tethers, dashed transit vectors, destination rings, and zoom-scaled labels.
   - Wired vessel hover tooltips (`src/ui/map/map-tooltip.ts`), click-to-open (`src/ui/map/viewbox-events.ts`), layer auto-sync (`src/shell/shell-state.ts`), and interactive map-click relocation / `Shift+click` transit plotting (`plot` action in `src/controllers/astral-megastructures.ts`).
   - Unit tests in `src/renderers/astral/draw-vessels.test.ts` and `src/controllers/astral-megastructures.test.ts`.
5. **Phase 5 — Docked System Projection, 2D Chart / 3D Orrery & Economy — shipped**
   - Projected docked vessels (`location.kind === "system"`) into `SystemModel.dockedVessels` and `system-nodes.ts` (`"megaship"` node kind) via `syncModelDockedVessels` / `AstralShellController` without persisting duplicates into `SectorSystem.options.structures`.
   - Integrated docked vessels into `wildland-economy.ts` (active `shipyard` / `trade_hub` / `foundry` vessels halve host gravity cost, unlock anchored belts, and emit `"vessel"` `OffworldGateway` entries supported by `OffworldGatewaySchema`).
   - Added 2D System Chart megaship glyphs (`system-chart-layout.ts`, `system-chart-stage.ts`), 3D Orrery hull meshes & picking (`system-layer.ts`, `globe-stage.ts`), vessel Inspector cards (`shell-mount.ts`), and `advanceVesselTransit` / `advanceVesselTransits` transit progression helpers (`sector-vessels.ts`, `shell-state.ts`).
   - Unit tests in `sector-vessels.test.ts`, `wildland-economy.test.ts`, `system-nodes.test.ts`, `system-model.test.ts`, `system-chart-stage.test.ts`, and `shell-vessels.test.ts`.
