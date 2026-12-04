# Plan — Sector-First Redesign (`Sector ▸ System ▸ World`)

Updated: 2026-12-04. **Status: Phases 1–5 shipped (Complete — Sector layers/currents, System controls & planet-type overrides, Sector-first boot & 3-tier transitions, Scale Bar / Inspector Card & dynamic menus, Verification & Docs).**

## 1. Goal

Shift **Astral Cartographer** from booting onto a single 3D Orogen planet to booting onto a **2D Star Sector Chart** styled with the `astral` preset, organized around a three-level scale hierarchy:

`Sector` (2D star chart) ▸ `System` (3D Solar System orrery) ▸ `Planet / Moon` (3D Globe ↔ 2D Map)

- **Context-driven menus:** `Create`, `Display`, and `Editors` tabs dynamically adapt to whichever scale (`sector`, `system`, or `planet`) the user is viewing, driven by a persistent `Sector ▸ System ▸ World` scale bar at the top of the drawer.
- **Orogen V2 preserved for Earthlike worlds:** Entering an Earthlike (`terran`) or terraformed world runs Orogen V2's tectonic, climate, geology, and fine-detail LOD pipeline on a 3D Globe.
- **Single-world escape hatch:** Users who want to focus on one standalone Orogen V2 planet can jump directly to `World` from the scale bar or the **Focus on 1 World** button in the Sector `Create` tab.

---

## 2. Sector Lore & Terrain Mapping

Every generated FMG feature on the Sector chart maps to an astrophysical role matching FMG's pathfinding, settlement, and border generation:

| FMG Data | Sector Layer / Concept | Visual & Mechanical Role |
| :--- | :--- | :--- |
| Ocean (`h < 20`) | **Deep Void** | Starfield abyss outside the navigable sector dust sheet |
| Land (`h >= 20`) | **Sector Dust Sheet** | Star-bearing interstellar medium shaped by the 5 Sector Topologies |
| Mountains (`h >= 70`, `dustDensity`) | **Gravity Shoals** | Mass-shadow ridges that force Hyperlanes to detour (`1×–3×` cost), divide Empire borders, and shed Hyperspace Currents |
| Rivers (`rivers`) | **Hyperspace Currents** | Natural FTL slipstream currents flowing from Gravity Shoals into Nebulae and the Void; star systems cluster at confluences |
| Lakes (`lakes`) | **Nebulae** | Ionized gas basins where Hyperspace Currents pool and Shipyard (`port`) systems ring the perimeter |
| Burgs (`systems`) | **Star Systems** | Class-colored stars (`O/B/A/F/G/K/M`) with Shipyards, Bastions, Shielding, Civic Cores, Shrines, and Drifts |
| Routes & Networks | **Hyperlanes & Networks** | Constructed trade lanes, wormhole gates, and relay meshes |
| States & Provinces | **Empires & Sectors** | Interstellar polities (`AstralTrek` default) and administrative subsectors |

---

## 3. Dynamic Menu Design

### A. `Create` Tab (`src/shell/tabs/create-tab.ts`)

1. **`Sector` Scale (Default on Boot):**
   - **Sector Seed** + randomize (`🎲`)
   - **Sector Shape** (curated 5 heightmap templates):
     - `Core Cluster` (`lowIsland`)
     - `Supercluster Sheet` (`pangea`)
     - `Stellar Filament` (`isthmus`)
     - `Twin Arms` (`oldWorld`)
     - `Shattered Drift` (`fractious`)
   - **Sector Size (`W × H`)**: `mapWidth` × `mapHeight` + reset to viewport
   - **Pixel Distance (`ly / px`)**: `0.01 – 20` slider + number input (`options.map.units.distance.scale`)
   - **Sector Civilizations**: `# Cells`, `Culture Set` (default **`AstralTrek`**, with `Grimdark`, `Verse`, `All-world`, etc.), `Species / Cultures`, `Empires` (`states`), `Independent Systems` (`freeBurgs`), `Galactic Sectors %` (`provincesRatio`), `Creeds` (`religions`), `Size Variety`, `Star Systems` (`burgs`), `Living Sector` toggle
   - **Actions:** **`Generate Sector`** (primary) and **`Focus on 1 World`**
2. **`System` Scale:**
   - **System Name**, **System Seed** + `🎲`, **Primary Star Class** (`Auto`, `M`, `K`, `G`, `F`, `A`, `B`)
   - **Force Habitable** toggle (guarantees at least one `HI 1` Earth-like world when enabled)
   - **Planet Count** (`Auto` or `0 – 12`)
   - **Orbit Spacing** (`0.4×` Compact ↔ `1.0×` Standard Titius–Bode ↔ `2.5×` Wide)
   - **Selected Planet Orbit (`AU`)**: per-planet AU control that recalculates Kepler period, insolation, temperature, `HI`, and 3D orbit ring
   - **Actions:** **`Reroll System`** and **`Open Homeworld`**
3. **`World` Scale (`Planet / Moon`):**
   - **Planet Type** switcher: `Earth-like (Orogen V2)` (`terran`), `Martian` (`martian`), `Lunar` (`lunar`), `Icy Moon` (`icy_moon`), `Titan / Hydrocarbon` (`titan`), `Volcanic` (`volcanic`)
   - *When `Earth-like (Orogen V2)`*: Seed, World Preset (`Earth-like`, `Continents`, `Pangaea`, `Archipelago`, `Ocean World`), Detail, Tectonic Plates, Continents, Variety, Irregularity, Roughness, Land Coverage, Global Temp Forcing, Precipitation Scale
   - *When a non-terran Skin*: Seed, Cratering Density (`0–1`), Surface Liquids / Ice (`0–1`)
   - **Civilization (FMG):** Seeded from the sector star system's `SystemOriginContext` on first open from a sector, with full overrides and **`Regenerate Civilization Only`**

### B. `Display` & `Editors` Tabs (`layers-tab.ts`, `editors-tab.ts`)

- **`Sector`:** Chart Presets (`Astral chart`, `Empires`, `Systems and lanes`, `Gravity Shoals`, `Survey scan`), Base Style (`Astral`, `Astral Schematic`), Sector Layer chips (`Systems`, `Empires`, `Sectors`, `Borders`, `Hyperlanes`, `Currents`, `Networks`, `Population`, `Gravity Shoals`, `Nebulae`, `Anomalies`, `Cargo`, `Markets`, `Trade`, `Zones`, `Labels`, `Sensor Grid`, `Scale Bar`), searchable **Star Systems** list, `Save Sector` / `Load Sector`, and sector-aligned editors.
- **`System`:** `◀ Back to Sector`, `Return to Planet`, Orrery toggles (`Orbits`, `Labels`, `Habitable Zone`, `Snow Line`, `Moons`, `Orbital Motion`), `Time (years)`, AU readout, **System Bodies** list, `System Editor`, and `Save Sector` / `Load Sector`.
- **`World`:** `3D Globe | 2D Map`, `Zoom out to System`, `◀ Back to Sector`, Orogen Physical layers & palettes / Skin options, FMG Overlays & Opacity, and planetary editors (`Edit in 2D Map`, `Sync 2D → 3D`).

---

## 4. Phased Implementation

### Phase 1 — Sector Terrain Layers & Hyperspace Currents Styling — **shipped**
- Updated `src/data/astral-layer-labels.ts` & `src/data/astral-layers.ts`:
  - Renamed `dustDensity` button (`G<u>r</u>avity Shoals`, `KeyR`) & preset label to **Gravity Shoals**.
  - Added `rivers` (**Currents**, `KeyC`) to `ASTRAL_LAYER_TOGGLES` and included `rivers` in `Systems and lanes`.
- Styled `rivers` (`regular`, `lava`, `frozen`, `dry`) in `public/styles/astral.json` and `public/styles/astralSchematic.json` as luminous hyperspace slipstream currents.
- Updated `src/data/astral-layers.test.ts` and `docs/wiki/Astral-Cartographer.md`.

### Phase 2 — System Astrophysics Controls (`planetCount`, `orbitScale`, Per-Planet Orbit, `forceHabitable`) & Planet Type Overrides — **shipped**
- Extended `src/model/physical/astral-system/system.ts` with `planetCount` (`0–12`), `orbitScale` (`0.25–4`), and `recomputePlanetOrbit()`.
- Threaded `forceHabitable`, `planetCount`, `orbitScale`, `orbitOverrides`, and `bodyArchetypes` through `src/bridge/system/system-model.ts` (`updateModelOrbit`, `updateModelBodyArchetype`, and archetype-aware `surfaceForBody`), `src/model/system/solar-system.ts`, `src/bridge/system/system-layer.ts` (0-planet star-only support), `src/bridge/world-persistence.ts`, and `src/shell/shell-state.ts`.
- Added unit tests in `system.test.ts`, `system-model.test.ts`, and `world-persistence.test.ts`.

### Phase 3 — Sector-First Boot, 3-Tier Transitions & `SystemOriginContext` Binding — **shipped**
- Extended `OrogenGenerationPipeline` (`src/bridge/orogen-pipeline.ts`) to accept optional `originContext`, `bodyAstro`, and `bodyName`, seeding sector cultures (`seedPlanetaryCultures`) and binding colonial administrations (`applySystemPolityContext`) on sector-opened worlds while keeping manual `CivilizationRegenPipeline` runs free to override.
- Expanded `AstralShellController` (`src/shell/shell-state.ts`) `viewLevel` to `"sector" | "system" | "planet"` (default `"sector"`, `"map2d"`, `civCultureSet: "astralTrek"`, `sectorShape: "oldWorld"`), implementing `generateSector()`, `enterSystemFromSector(burgId)`, `returnToSector()`, `focusOnSingleWorld()`, `setScale()`, `updateSectorOptions()`, `setSectorPreset()`, `setSectorStylePreset()`, `updateSystemGenOptions()`, `setBodyOrbitAU()`, `setPlanetType()`, and `updateSkinOptions()`.
- Updated `src/shell/boot.ts` to boot onto `await astralShell.generateSector()`.
- Added end-to-end shell flow tests in `src/shell/shell-mount.test.ts`.

### Phase 4 — Scale Bar, Star System Inspector Card & Dynamic Menus — **shipped**
- Added [scalebar.css](file:///src/shell/styles/scalebar.css) and extended [inspector.css](file:///src/shell/styles/inspector.css) and [shell.css](file:///src/shell/shell.css).
- Updated [shell-mount.ts](file:///src/shell/shell-mount.ts), [viewbox-events.ts](file:///src/ui/map/viewbox-events.ts), and [astral-system-editor.ts](file:///src/controllers/astral-system-editor.ts) with the `Sector ▸ System ▸ World` scale bar, 3-tier breadcrumb (`Back to Sector` + `Zoom out / Return to planet`), Star System Inspector Card on single-click, double-click to enter 3D System, and System Editor transition hooks (`#systemView3d`, `.systemPlanetView`).
- Refactored [create-tab.ts](file:///src/shell/tabs/create-tab.ts), [layers-tab.ts](file:///src/shell/tabs/layers-tab.ts), and [editors-tab.ts](file:///src/shell/tabs/editors-tab.ts) into context-sensitive panels for `Sector`, `System`, and `World` (including curated Sector Shapes, pixel distance scaling, Star Systems filter list, Force Habitable, Planet Count, Orbit Spacing, per-planet Orbit AU slider, Planet Type switcher, and `Focus on 1 World`).

### Phase 5 — Verification, Tests & Documentation Polish — **shipped**
- Expanded [shell-mount.test.ts](file:///src/shell/shell-mount.test.ts) with Sector shape/scale/pixel-distance UI controls, Star Systems search filtering, `astral:system-enter` double-click entry, `Force Habitable` / `Planet Count` / `Orbit Spacing` / per-planet `Orbit AU` / `Reroll` UI flows, and `Focus on 1 World`.
- Updated [README.md](file:///README.md) (Sector-first studio overview and explicit documentation of `.map` binary/metadata differences and runtime state changes from vanilla FMG), [Astral-Cartographer.md](file:///docs/wiki/Astral-Cartographer.md), [Orogen-Globe.md](file:///docs/wiki/Orogen-Globe.md), and [Save-Format.md](file:///docs/wiki/Save-Format.md).
