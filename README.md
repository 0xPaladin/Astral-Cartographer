# Astral Cartographer

> A **Sector-first (`Sector ▸ System ▸ World`)** interstellar star-sector and planetary worldbuilding studio unifying **[Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator)** (`0xPaladin/Fantasy-Map-Generator` with RPG, Living World, Economy, Factions, and Chronicles) and **[Orogen V2](https://github.com/raguilar011095/planet_heightmap_generation)** (tectonic plates, hydrology, climate, geology/deposits, farming, and a persistent Three.js 3D Globe).

---

## Core Features

1. **[Star Sector Chart](docs/wiki/Astral-Cartographer.md)** *(Default View)*  
   Boots directly onto a **2D Star Sector Chart** styled with the `astral` preset and `AstralTrek` default cultures. Shape interstellar geography across five curated Sector Topologies (`Core Cluster`, `Supercluster Sheet`, `Stellar Filament`, `Twin Arms`, `Shattered Drift`) with configurable canvas dimensions, `ly / px` scale, **Gravity Shoals** (`dustDensity`), **Hyperspace Currents** (`rivers`), **Nebulae** (`lakes`), FTL **Hyperlanes**, and **Networks**. Single-click any star to open the **Star System Inspector Card**, or double-click / choose a system from the searchable list to fly into its **3D Solar System**.

2. **Context-Aware 3-Scale Studio Shell (`Sector ▸ System ▸ World`)**  
   Replaces the legacy multi-dialog startup chrome with a collapsible dark-glass drawer (`Create`, `Display`, `Editors`) governed by a persistent **`Sector ▸ System ▸ World`** scale bar (plus floating breadcrumb navigation and `?legacy=1` fallback). Menus, layer toggles, and editors dynamically adapt to the active scale, while **Focus on 1 World** jumps straight from the Sector chart into a standalone 3D Earth-like planet whenever you want to focus on a single world.

3. **Interactive 3D Solar Systems & Planetary Generation**  
   Inside any star system (`System` tier), tune **Star Class**, **Force Habitable (HI 1)**, **Planet Count (`Auto` or `0–12`)**, **Orbit Spacing**, and live per-planet **Orbit (`AU`)** (recalculating Kepler period, insolation, temperature, and Habitability Index). Entering a planet or moon runs **SystemOriginContext** polity/culture/faith binding and lets you switch **Planet Type** between **[Orogen V2](docs/wiki/Orogen-Globe.md)** (`Earth-like` / terraformed 3D Globe with tectonic plates, carved rivers, climate, geology, deposits, and farming) and five procedural **planetary skins** (`Martian`, `Lunar`, `Icy Moon`, `Titan`, `Volcanic`) alongside `3D Globe ↔ 2D Map` editing.

4. **[Living World](docs/wiki/Living-World.md), [Factions](docs/wiki/Factions.md), & [History](docs/wiki/History.md)** *(Integrated)*  
   Populates sectors and planets with FMG's civilizations, burgs/star systems, states/empires, routes, 7-yield economy, military forces, procedural factions, villain schemes, and chronological epoch history. Deposit districts inform planetary goods and production, while farmland suitability drives habitability and growth.

5. **Watched Tactical Battles & Fast Auto-Resolve**  
   Player battles can be fought on a live tactical field — generals, tactics, formations, orders, morale, terrain, weather, day/night, and step-back — while the existing Lanchester round simulator remains the fast **Auto-resolve** path for player battles and all seasonal AI conflicts. The tactical engine reads the fork's rosters, `MATCHUP`, and magic (`ward`, `hex`, `heal`, `terror`, `arcaneSiege`, `resist`). Sector-scale battles use an abstract orbital field because the star chart is measured in light-years. See [Battle-Engine](docs/wiki/Battle-Engine.md) and [Battle-Simulator](docs/wiki/Battle-Simulator.md).

6. **Semantic Names & JSON Name Bases**  
   Names are generated from a **meaning** that fits the place — `birch + town`, `Eadric's farm`, `mouth of the Exe` — and each culture’s name base renders it in its own language: Birkton, Berezin, Exmouth. The fork ships **125 bases** (80 upstream, 38 Astral, 7 RPG), edits them in the Name Editor and four-tab Namesbase Editor, and downloads/uploads them as `.json`; old `.txt` files still load. Edited and custom bases are saved in map settings, old saves migrate on load, and `Options → Names` can fall back to plain generated or picked names. See [Names](docs/wiki/Names.md).

7. **Extended Save Format & State Differences from Pure FMG**  
   > **Save & State Compatibility Note:** Astral Cartographer modifies both the **`.map` save format** and **runtime FMG state** relative to pure vanilla FMG (`0xPaladin/Fantasy-Map-Generator`):
   > - **Binary `.map` cell records & dropped SVG slot:** Dense cell arrays serialize as compact self-describing base64 typed arrays (`b64:<u8|u16|i8|i16|f32>:…`) instead of comma-separated text, and the deprecated SVG snapshot slot (record 5) is left empty on new saves. Astral Cartographer still loads vanilla legacy `.map` files cleanly, but `.map` files saved here are **not backwards-compatible** with stock/older FMG builds.
   > - **Appended `__ASTRAL_OROGEN_V1__:` envelope & `.sector.gz` archives:** Saved `.map` files append a JSON envelope carrying Orogen/Skin generation specs, resolved antimeridian seam, painter/viewport state, civilization recipes, edit journals, authored RPG sheets and notes, and system astrophysics/type overrides (`forceHabitable`, `planetCount`, `orbitScale`, `orbitOverrides`, `bodyArchetypes`), while **Save Sector** exports `.sector.gz` archives that hold the whole sector: the chart `.map`, every visited system's recipes and pins, and full snapshots only for pinned bodies. Local `OrogenCache` (IndexedDB) speeds up globe reloads and falls back to deterministic worker regeneration on cache miss.
   > - **Runtime Astral state adaptation:** Sector mode maps FMG structures into interstellar roles (`ly` distance scale, `credit`/`exajoule` currency, TL0–TL6 development eras, Astral goods & fleet-centric military), and sector-opened planets inherit their host system's `SystemOriginContext` empire, culture, and creed by default.
   > See [Save-Format.md](docs/wiki/Save-Format.md) and [sector-persistence.md](docs/plans/sector-persistence.md).

---

## Architecture & Upstream Boundaries

Keeping clear boundaries makes it straightforward to pull upstream FMG updates (`fmg`) and Orogen updates (`orogen`):

| Path | Role |
| :--- | :--- |
| `src/bridge/` | Orogen ↔ FMG integration: Web Worker service, IndexedDB cache, `OrogenGenerationPipeline`, river/biome/deposit/farming hydrators, Three.js `GlobeStage`, SVG→Canvas overlay compositor, `2D`/`3D` viewport bridge, compact `.map` persistence, and the solar-system/skin model (`src/bridge/system/`, `src/bridge/skin/`). |
| `src/shell/` | Context-sensitive 3-tab UI shell (`Create`, `Display`, `Editors`), `Sector ▸ System ▸ World` scale bar, inspector card, collapsible drawer, and Sector-first boot (`src/shell/boot.ts`). |
| `vendor/orogen/` | Vendored upstream `raguilar011095/planet_heightmap_generation` (`git subtree`), carrying the tracked per-run solar-constant patch in `patches/orogen/`. |
| `src/model/`, `src/controllers/`, `src/renderers/`, `src/services/`, `src/ui/` | Core FMG engine and editors (`0xPaladin/Fantasy-Map-Generator`), kept clean with persistence hooks in `src/services/io/save.ts` and `src/services/io/load.ts` and shell sector click/dialog events. |

---

## Quickstart

### Prerequisites
- [Node.js](https://nodejs.org) ≥ 24 (matches `package.json` `engines.node`)

### Development & Verification
```sh
# Install dependencies
npm ci

# Start local development server (Vite)
npm run dev

# Typecheck & production build (with PWA precache)
npx tsc --noEmit
npm run build

# Format & lint
npm run lint

# Run unit tests (Vitest)
npx vitest run src/bridge/ src/shell/ src/data/

# Run Playwright E2E test
npx playwright test tests/e2e/astral-orogen-world.spec.ts
```

For architectural documentation, see [`docs/architecture/architecture.md`](docs/architecture/architecture.md), [`docs/architecture/data-model.md`](docs/architecture/data-model.md), [`docs/wiki/Save-Format.md`](docs/wiki/Save-Format.md), and [`docs/wiki/Home.md`](docs/wiki/Home.md).

---

## Credits & Upstream

- Original Fantasy Map Generator by [Azgaar](https://github.com/Azgaar): [Azgaar's Fantasy Map Generator](https://azgaar.github.io/Fantasy-Map-Generator)
- Modern TS/Vite & RPG/Living/Economy fork: [0xPaladin/Fantasy-Map-Generator](https://github.com/0xPaladin/Fantasy-Map-Generator)
- Planetary heightmap, climate, geology & 3D globe engine: [raguilar011095/planet_heightmap_generation](https://github.com/raguilar011095/planet_heightmap_generation)
- License: [MIT](LICENSE)
