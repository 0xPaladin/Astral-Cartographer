# Astral Cartographer

> A 3D-globe-first planetary worldbuilding studio unifying **[Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator)** (`0xPaladin/Fantasy-Map-Generator` with RPG, Living World, Economy, Factions, and Chronicles) and **[Orogen V2](https://github.com/raguilar011095/planet_heightmap_generation)** (tectonic plates, hydrology, climate, geology/deposits, farming, and a persistent Three.js 3D Globe).

---

## Core Features

1. **[Orogen V2 Planetary Engine & 3D Globe](docs/wiki/Orogen-Globe.md)** *(Default View)*  
   Runs Orogen V2's fast single-shot `present/` + `finish/` pipeline inside a Web Worker to generate realistic planets with tectonic plate layouts, carved rivers and lakes, Köppen climate zones, seasonal winds/currents/precipitation, surface geology, mineral deposit districts, and farmland/soil fertility. Renders onto a persistent Three.js 3D Globe with live FMG political/RPG layer compositing, raycast cell inspection, and instant `3D Globe` ↔ `2D Map` mode switching.

2. **Streamlined 3-Tab Studio Shell**  
   Replaces the multi-dialog startup chrome with a collapsible dark-glass drawer (`Create`, `Layers`, `Editors`) that expands (`▸`) and collapses (`▲`, or `Tab` / `Escape`) like FMG's classic menu, paired with a floating top bar (`3D Globe | 2D Map`, Save/Load/Export/Search) and a unified physical + political cell inspector. Append `?legacy=1` to the URL at any time to boot FMG's original UI.

3. **Solar System Zoom-Out & Travel**  
   **Display → Solar System → Zoom out to system** pulls the camera out of the planet into its generated system: the star, its habitable zone and every orbit, with each sibling drawn as the world it would be — an Orogen planet, a procedurally cratered airless/icy/volcanic skin, or a shader-only gas giant. A **time scrub** and **orbital motion** move every body on its Kepler period, the **moons** appear in their own tier, and the habitable zone and snow line are annotated. Hover a body for its astro card; **click it (or its row in the list) to open it** — a new world is generated and the system re-anchors around it — and **◀ Homeworld** brings back the world you left, parked exactly as it was. Create-tab system seed, star class and **Reroll system** shape the star and siblings without touching the planet, and **Save Sector** writes one gzipped file with a recipe per opened world plus a full snapshot of each world you pin; **Load Sector** reopens it, unpacking pinned worlds exactly and rebuilding the rest from their recipes; a world you edited is marked **Modified**, and renames, colours and ownership edits are replayed from a journal while terrain edits ask whether to keep a snapshot. Recipes carry the settings they were built with and are covered by a repeatability audit. Cell records are base64 typed arrays and the deprecated SVG snapshot is gone, so snapshots are several times smaller. See [Orogen-Globe.md](docs/wiki/Orogen-Globe.md#5-the-solar-system--zoom-out-from-the-planet) and [sector-persistence.md](docs/plans/sector-persistence.md).

4. **[Living World](docs/wiki/Living-World.md), [Factions](docs/wiki/Factions.md), & [History](docs/wiki/History.md)** *(Integrated)*  
   Populates the physical planet with FMG's 360° seam-wrapping civilizations, burgs, states, routes, OpenCiv 7-yield economy, combined-arms warfare, procedural factions, villain schemes, and chronological epoch history. Deposit districts inform cell goods and production, while farmland suitability drives habitability and settlement growth.

5. **[Astral Cartographer](docs/wiki/Astral-Cartographer.md)** *(Integrated)*  
   Includes sci-fi name bases, culture sets (`AstralTrek`, `Grimdark`, `Verse`), and Astral star-sector support.

6. **Compact `.map` Persistence + IndexedDB Cache**  
   Saved `.map` files append a compact `__ASTRAL_OROGEN_V1__:` record (< 2 KB) containing the deterministic `OrogenSpec`, resolved antimeridian seam longitude, and visual state alongside full FMG world data. Local IndexedDB caching (`OrogenCache`) restores recent planets near-instantly on reload, and falls back to deterministic worker regeneration on a cold cache without overwriting edited FMG civilizations.

---

## Architecture & Upstream Boundaries

Keeping clear boundaries makes it straightforward to pull upstream FMG updates (`fmg`) and Orogen updates (`orogen`):

| Path | Role |
| :--- | :--- |
| `src/bridge/` | Orogen ↔ FMG integration: Web Worker service, IndexedDB cache, `OrogenGenerationPipeline`, river/biome/deposit/farming hydrators, Three.js `GlobeStage`, SVG→Canvas overlay compositor, `2D`/`3D` viewport bridge, compact `.map` persistence, and the solar-system model (`src/bridge/system/`, `src/bridge/skin/`). |
| `src/shell/` | Streamlined 3-tab UI shell (`Create`, `Layers`, `Editors`), collapsible drawer, top bar, inspector, and default 3D Globe boot (`src/shell/boot.ts`). |
| `vendor/orogen/` | Vendored upstream `raguilar011095/planet_heightmap_generation` (`git subtree`), carrying the tracked per-run solar-constant patch in `patches/orogen/`. |
| `src/model/`, `src/controllers/`, `src/renderers/`, `src/services/`, `src/ui/` | Core FMG engine and editors (`0xPaladin/Fantasy-Map-Generator`), kept clean with only minimal persistence hooks in `src/services/io/save.ts` and `src/services/io/load.ts`. |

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
npx biome check --write

# Run unit tests (Vitest)
npx vitest run bridge/ shell/

# Run Playwright E2E test
npx playwright test tests/e2e/astral-orogen-world.spec.ts
```

For architectural documentation, see [`docs/architecture/architecture.md`](docs/architecture/architecture.md), [`docs/architecture/data-model.md`](docs/architecture/data-model.md), and the wiki in [`docs/wiki/Home.md`](docs/wiki/Home.md).

---

## Credits & Upstream

- Original Fantasy Map Generator by [Azgaar](https://github.com/Azgaar): [Azgaar's Fantasy Map Generator](https://azgaar.github.io/Fantasy-Map-Generator)
- Modern TS/Vite & RPG/Living/Economy fork: [0xPaladin/Fantasy-Map-Generator](https://github.com/0xPaladin/Fantasy-Map-Generator)
- Planetary heightmap, climate, geology & 3D globe engine: [raguilar011095/planet_heightmap_generation](https://github.com/raguilar011095/planet_heightmap_generation)
- License: [MIT](LICENSE)
