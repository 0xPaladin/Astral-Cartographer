# Orogen V2 Planet Engine & 3D Globe

**Astral Cartographer** boots onto a **2D Star Sector Chart** (`Sector ▸ System ▸ World`), and launches its persistent Three.js **3D Globe** powered by **Orogen V2** (`vendor/orogen/v2/js/`) whenever you enter an Earth-like (`terran`) or terraformed world in a star system, or click **Focus on 1 World** in the `Create` tab — layered underneath Fantasy Map Generator's political, economic, and RPG simulation.

> **Note:** Looking for FMG's original 2D `Globe World` heightmap template workflow (available under `?legacy=1`)? See [Globe Generation and Use](Globe-generation-and-use.md).

---

## 1. How the Orogen + FMG Pipeline Works

Instead of running a multi-million-year evolution loop, Astral Cartographer runs Orogen V2's single-shot **`present/` → `finish/`** pipeline inside a Web Worker (`src/bridge/orogen-worker.ts`):

1. **Antimeridian Seam Detection:** Scans the finished ocean mask to center FMG's east/west `360°` equirectangular seam (`lonT = 360`) on the widest open-ocean corridor so continents stay unsplit.
2. **Physical Hydration (`src/bridge/world-hydrator.ts`):** Maps Orogen elevation onto FMG's `0–100` height scale (`h < 20` ocean, `h >= 20` land), alongside Orogen V2 temperature and precipitation grids. A shared `OrogenSampler` precomputes each grid cell's geographic sample; packed cells reuse their parent grid sample (`cells.g`) so height, climate, biomes, farming, and deposits agree.
3. **Carved River Snapping (`src/bridge/river-bridge.ts`):** Traces Orogen's major river polylines headwater-to-mouth across FMG's Voronoi cells so 2D rivers match the valleys carved on the 3D globe.
4. **Biomes & Ice (`src/bridge/biome-bridge.ts`):** Maps Orogen Köppen climate classes and land cover to FMG's 13 canonical biomes and populates glacial/sea ice.
5. **Farming & Mineral Deposits (`src/bridge/resource-bridge.ts`):** Blends Orogen farmland/soil suitability into cell habitability (`pack.cells.s`) and boosts FMG goods and production weights from Orogen mineral deposit districts. Population weights use the cell's real surface area (`cos(lat)`), so high-latitude cells do not overcount people.
6. **Civilization & RPG (`src/bridge/orogen-pipeline.ts`):** Runs FMG's downstream generators (cultures, burgs, states, seam-wrapping routes, religions, markets, military, markers, factions, zones, journeys, chronicle, and schemes).

---

## 2. The 3-Tab Studio Shell (`Sector ▸ System ▸ World`)

The studio opens with a collapsible left drawer (`▲` to collapse, `▸` to reopen, or press `Tab` / `Escape`) anchored by a **`Sector ▸ System ▸ World`** scale bar whose `Create`, `Display`, and `Editors` tabs adapt dynamically to the active scale:

### Tab 1: Create
* **Sector Scale (Default):**
  * **Sector Seed** + **🎲**, **Sector Shape** (`Core Cluster`, `Supercluster Sheet`, `Stellar Filament`, `Twin Arms`, `Shattered Drift`, `Its Full of Stars`, `Galaxy Silhouette`), canvas **Size (px)** (Galaxy Silhouette defaults to `1200 × 1200`; other shapes fit the screen, at `83` vs `2` **Scale (ly / px)**), Sector Civilizations (`AstralTrek` default), **Generate Sector**, and **Focus on 1 World** (jumps straight to a standalone Earth-like Orogen V2 planet). `Its Full of Stars` and `Galaxy Silhouette` paint every land cell **Temperate deciduous forest** before cultures, population and states.
* **System Scale:**
  * **System Name**, **System Seed** + **🎲**, **Star Class** (`Auto`, `M`, `K`, `G`, `F`, `A`, `B`), **Force Habitable (HI 1)**, **Auto Planets** / **Planet Count (`0–12`)**, **Orbit Spacing**, live per-planet **Orbit (AU)**, **Reroll System**, and **Open World**.
* **World Scale:**
  * **Planet Type:** `Earth-like (Orogen V2)` (`terran`) or procedural skins (`Martian`, `Lunar`, `Icy Moon`, `Titan / Hydrocarbon`, `Volcanic`) with Cratering Density & Surface Liquids sliders.
  * **Planet Generation (Orogen V2):** **Seed** + **🎲**, **World Preset** (`Earth-like`, `Continents`, `Pangaea`, `Archipelago`, `Ocean World`), **World Detail**, **Terrain Detail**, **Tectonic Plates**, **Continents**, **Continent Size Variety**, **Irregularity**, **Roughness**, **Land Coverage**, **Global Temp Forcing (W/m²)**, and **Precipitation Scale**.
  * **Civilization & RPG (FMG):** Sector-opened worlds inherit `SystemOriginContext` (Empire, Culture, Creed) with manual overrides and **Regenerate Civilization Only**.

### Tab 2: Display
* **Sector Scale:** Chart presets (`Astral chart`, `States`, `Gravity Shoals`, `Survey scan`, `Systems and lanes`), Base Style (`Astral`, `Schematic`), `ASTRAL_LAYER_TOGGLES` (`Population`, `Gravity Shoals`, `Nebulae`, `Currents`, `Systems`, `Megaships`, `States`, `Sectors`, `Borders`, `Zones`, `Hyperlanes`, `Networks`, `Military`, `Factions`, `Characters`, `Anomalies`, `Labels`, `Sensor Grid`, `Scale Bar`), and **Save Sector / Load Sector**.

### Tab 3: Editors
* Switches dynamically between Sector tools grouped into **States** (`Star Systems`, `States`, `State Size Profiles`, `Galactic Sectors`, `Diplomacy`, `Fleets & Armies`), **Infrastructure & Anomalies** (`Hyperlanes`, `FTL Networks`, `Megastructures`, `Production Chains`, `Anomalies`, `Zones`), **Peoples** (`Species & Cultures`, `Namebase Editor`, `Creeds`, `Organizations`, `Characters`, `Emblems`), and **Presentation** (`Units & Scale`, `Labels`, `Rulers`, `Data Charts`); System tools (**Open System Editor**, return to planet/sector); and World tools (**Political & World**, **Society & Economy**, **RPG & Story**, **Style & Annotations**, plus **Edit in 2D Map** and **Sync 2D → 3D**).

---

## 3. 3D Globe ↔ 2D Map & Cell Inspector

* **Live Overlay Sphere:** In **3D Globe** mode, FMG surface layers are composited onto a synchronized transparent sphere (`radius = 1.001`), enabling fast layer toggles without repainting Orogen's physical raster.
* **Unified Inspector:** Hovering over the 3D globe raycasts `(lat, lon)` to the matching FMG cell and displays elevation, Köppen climate, geology, soil, mineral deposits, realm, culture, and settlement.
* **Seamless Mode Switching:** Toggling `3D Globe | 2D Map` in the top bar centers the destination view on the current camera target and renders the active Orogen physical layer as an aligned backdrop (`#orogenBackdrop`) beneath FMG's editable SVG layers.

---

## 4. Compact Persistence & Caching

* **`.map` Save Format (`src/bridge/world-persistence.ts`, `src/services/io/record-encoding.ts`):** Saving appends a compact `__ASTRAL_OROGEN_V1__:` JSON record (< 2 KB) holding `OrogenSpec`, the resolved `antimeridianLon`, painter/layer choices, and viewport mode. Per-cell arrays are written as self-describing base64 typed arrays (`b64:u16:…`), old comma-separated maps still load, and the deprecated SVG snapshot slot is now empty — legacy maps keep their SVG for auto-update, new ones never pay for it. The full record-by-record layout and the sector container are in [Save-Format.md](Save-Format.md).
* **Instant Reload via IndexedDB (`src/bridge/orogen-cache.ts`):** Loading a saved `.map` restores all FMG states, burgs, borders, and RPG data first, then looks up the hashed `OrogenSpec` in `OrogenCache` (LRU up to 5 planets). Cache hits restore the 3D globe immediately; cache misses (such as opening a `.map` on a new machine) deterministically re-bake the exact Orogen planet without overwriting your saved FMG civilizations.
* **Vanilla `.map` Compatibility:** Loading a flat legacy `.map` without Orogen metadata clears the 3D globe and switches cleanly to `2D Map` mode.

---

## 5. The Solar System — zoom out from the planet

**Display → Solar System → Zoom out to system** flies the camera out of the planet tier into the system, in the same persistent scene:

* **The star** in its spectral colour, the **habitable zone** as a faint ring, and every planet's orbit on a compressed log scale (1 AU ≈ 20 scene units; the outer system is compressed harder).
* **Sibling planets:** a terran world is baked as a real Orogen planet in the background and gains its surface as it arrives (the *Surveying… n/n* line); an airless, icy, titanic or volcanic body is a procedural **skin** — craters, maria, rifts, lineae, dunes or calderas, no plate tectonics — painted through the same Orogen painter; a gas or ice giant is a **shader** and can never be landed on. A hostile skin *opens* as an **outpost** — one culture, at most one state and a dozen burgs, no religions — rather than a full civilization.
* The planet's sunlight swings round to come from the star as you leave, and the political overlay and settlement pins fade out; the system's labels (name, class, `HI`) fade in.
* Beyond the planet tier the wheel steps faster, so a few notches cross the whole system; the **breadcrumb** at the bottom (`Solar System ▸ homeworld` · **◀ Return to planet**) and the Display-tab button fly back to exactly where you left the globe.
* **Time and motion:** **Time (years)** scrubs the system and **Orbital Motion** plays it — every planet on its own Kepler period, with the star's light and the giant shading following it. The moons of the active world appear in their own tier between planet and system (toggle **Moons**); click one to open it.
* **Zone annotations:** the **habitable zone** (0.95–1.37 √L AU) and the **snow line** (2.7 √L AU) as rings, with their distances in AU for the current star (toggles).
* **Travel:** a body **opens** when you click it in the scene or its row in the Display-tab list. A rocky world is generated on its own spec (Orogen or skin) behind the progress modal, the system re-anchors around it and the camera flies back in to the planet tier; the world you left is parked, so **◀ Homeworld** (or **◀ Return to planet** in the system) comes back to it exactly. Gas and ice giants wear a **No surface** badge and are refused with a tip.
* **Body card actions:** `Open world`, plus `Terraform` on any non-terran rocky body (an Orogen world from that body's own sun, with seeded Earth-like air and water).
* **Create-tab system controls:** system seed, star class (`Auto` keeps a habitable star), system name, **Force Habitable (HI 1)** toggle, **Planet Count (`Auto` or `0–12`)**, **Orbit Spacing**, per-planet **Orbit (AU)** adjustment, and **Reroll system** — the star and siblings update; the planet you are on stays parked. Optional system-level overrides (`forceHabitable`, `planetCount`, `orbitScale`, `orbitOverrides`, `bodyArchetypes`) persist in both `.map` and `.sector.gz`.
* **Saving on a sibling** carries the system in the `.map` (`systemSeed`, active body, and the homeworld's surface), so a reload reopens that same world with the way home kept. Only the active body's civilization is saved; other bodies stay parked for the session. **Save Sector** writes one gzipped `.sector.gz` with a recipe per opened world and a full `.map` snapshot only for worlds you **Pin** on their body card (pinning forces the snapshot, so a pinned world is always exact). **Load Sector** brings it back: the active world opens at once, a pinned world unpacks its exact snapshot the first time you open it, and an unpinned world rebuilds from its recipe and seed. A world edited since it was generated is marked **Modified**; renames, colours and ownership edits are journaled and save as a recipe, while terrain or created entities need a snapshot, so leaving such a world unpinned asks **Keep & continue** (pins it for the next save) or **Discard**. Recipes carry the generation and map settings they were built with, and a repeatability audit regenerates a world twice to prove the recipe reproduces it. Saved `.map` chunks use base64 typed arrays for their cell records and leave the deprecated SVG slot empty, so the same world is several times smaller before the sector's gzip. See [`docs/plans/sector-persistence.md`](../plans/sector-persistence.md).
* Toggles: **Orbits**, **Labels**, **Habitable Zone**, **Snow Line**, **Moons**.
