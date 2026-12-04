# Plan — Solar System: the next zoom-out, from the Orogen planet to its star

Updated: 2026-12-03. **Status: Phases 1–3 and the selected Phase 4 items shipped** (model, spec
mapping, skin generator, gas material, job queue, vendor patches; the system zoom-out; opening and
travelling between worlds, with the system in the `.map`; orbital motion and a time scrub, the moons
tier, zone annotations, the system bundle export, and the rotation/year patch). Inputs:
[solar-system-colonization.md](solar-system-colonization.md) (the FMG-template orrery, shipped),
[astral-system-details.md](astral-system-details.md) (the astro port),
[Orogen-Globe.md](../wiki/Orogen-Globe.md) (the bridge as shipped),
[procedural-gas-giants](https://github.com/BarthPaleologue/procedural-gas-giants) (MIT; the gas-giant shader),
`patches/orogen/` (the vendored Orogen patch),
`src/bridge/`, `src/model/physical/astral-system/`, `src/model/system/solar-system.ts`,
`vendor/orogen/v2/js/` (`app/globe-view.js`, `climate/`, `core/sim-mesh.js`).

## 1. Goal

The studio stops at one planet: Orogen bakes it, FMG populates it, `GlobeStage` shows it as a 3D
globe. This plan adds the level above it, in the same persistent WebGL scene:

1. **Zoom out** from the globe and the planet takes its place in a generated solar system — its
   star, its orbit, its sibling planets — without leaving the canvas or the session.
2. **Every rocky body can be opened as a real, editable FMG world.** Habitable worlds are Orogen
   planets; airless, icy and volcanic bodies get a procedural skin; gas giants are never landable.
3. **Nothing is lost when you travel.** The world you left is parked and restored intact, and the
   `.map` carries the system so it all comes back on load.

Zoom-out roadmap: **Planet → System (this plan) → Sector** (many systems; the FMG star chart).

## 2. Current state

| Piece | Status | Where |
| --- | --- | --- |
| Astro port: star, Titius–Bode planets, moons, `HI`, `insolation`, `tempC`, `hydrographics` | ✅ pure, stateless | `src/model/physical/astral-system/` |
| Body catalog: names, archetypes, periods, `homeworldId` | ✅ `SolarSystem.initFromSeed` | `src/model/system/solar-system.ts` |
| Archetype classification and exo-biomes 13..27, keyed on `options.map.geography.archetype` | ✅ FMG core | `biomes-generator.ts`, `data/planetary-biomes.ts` |
| `Crater` heightmap tool and five planetary templates | ✅ FMG core; they author FMG's graph, about 10k points in AC | `heightmap-generator.ts` |
| Body materialization (`switchBody` → `GenerationPipeline`) | ✅ FMG heightmap templates, not Orogen | `SolarSystem.materialize` |
| 3D orrery on its own WebGL canvas, 256×128 thumbnails | ✅ legacy UI only (`?legacy=1`); the system zoom-out lives in the AC scene | `src/renderers/system-3d-renderer.ts`, `src/bridge/system/system-layer.ts` |
| Orogen planet → FMG → persistent `GlobeStage` | ✅ | `src/bridge/`, `src/shell/` |
| A second world of any kind | ❌ one worker, one job, one `currentWorld` | `orogen-service.ts` |
| Orogen's per-run sun | ✅ patched; the bridge sets `solarConstantWm2` | `vendor/orogen/v2/js/climate/`, `patches/orogen/` |
| Orogen's per-run sun, rotation and year | ✅ patched; the bridge sets all three | `vendor/orogen/v2/js/climate/`, `patches/orogen/` |
| Orogen's radius | ❌ still module `const`s; the wide patch remains | `core/sim-mesh.js`, the climate modules |
| Astro → world mapping, system level in the 3D stage, system in the `.map` | ❌ | — |

The generation half already exists upstream: the astro port, the `SolarSystem` catalog and FMG's
archetype biomes are reused as-is. The bridge needs the mapping, a job queue, a skin generator, a
gas shader, the scene level and the persistence.

## 3. Decisions

| # | Decision | Why |
| --- | --- | --- |
| D1 | **One scene.** The system is drawn into the existing `GlobeStage` scene; the vendor `GlobeView` stays untouched. | One WebGL context, a continuous camera, and the vendor globe keeps its seam/pole shader, clouds, overlay and pins. The legacy orrery keeps its own canvas under `?legacy=1`. |
| D2 | **The camera stays anchored on the active world.** The system is laid out around it on a compressed log scale; "focus a sibling" means "open it" (the anchor swaps). | `GlobeView.easeZoom`, `lookAt` and `uvAt` all assume the camera orbits the origin. Moving the orbit target would fight the vendor. |
| D3 | **Three surface sources.** Habitable water worlds are **Orogen worlds**. Airless, cryogenic and volcanic rocky bodies are **skin worlds**: a bridge-side procedural raster — craters, cracks, dunes, calderas, no plate tectonics — through the same hydration, FMG biomes and civilization pipeline. Gas giants are a **fragment shader** and never landable. | Orogen is a water-world simulator with Earth's physics (§5.3); an airless body has nothing for it to simulate. Every landable body stays a real, editable FMG world. |
| D4 | **Reuse the catalog read-only.** `SolarSystem.initFromSeed` builds the bodies; AC never calls its `switchBody` / `returnToOrigin`. An AC-side `SystemSession` owns sources, parked worlds and persistence. | No FMG-core change; the template-bound materializer is bypassed, not modified. |
| D5 | **The planet you are on is the homeworld.** A system is adopted lazily around the current planet from `${systemSeed}/astral/system`, and that body is pinned to the planet's own source. Star class, system seed and name are editable; a reroll never touches the pinned planet. | One mental model for old and new maps. The seed shape matches upstream's sector scheme (`${mapSeed}/astral/system/${burgId}`), so a later sector level maps its burgs onto the same generator. |
| D6 | **Extend the existing envelope** with the surface and an optional `system` record. No new prefix, no `save.ts` / `load.ts` change. | The two persistence hooks stay the only FMG-core touch-points. |
| D7 | **The vendored Orogen is patched**, not asked. The patch is one small per-run option (`solarConstantWm2`), tracked in `patches/orogen/` and re-applied after every subtree pull. | Upstream does not take requests, and Orogen's solar constant is the one input a *habitable* world needs to be something other than Earth's. The patch is behaviour-preserving at the default and lives in three climate files. |

## 4. Non-goals

- **Sector level** — many systems on a chart. The next zoom-out after this one.
- **True-scale distances**, a log-depth camera, axial-tilt visuals and orbital motion. Phase 4 may
  add motion; the rest stays out.
- **Shared civilizations across bodies** and interplanetary routes (upstream's unshipped Phase 5).
- **Per-world persistence beyond the active body.** A pin forces a full snapshot into the sector
  file; unpinned worlds rebuild from their recipe. See [sector-persistence.md](sector-persistence.md).
  The active body's civilization is still the only one carried by an ordinary `.map` (§5.7).
- **Orogen for airless or gas bodies.** Not a constants change (§5.3); skins and the shader cover them.

## 5. Design

### 5.1 One scene, anchored on the active world

```mermaid
flowchart LR
    ASTRO["astral-system<br/>generateSystem(seed)"] --> CAT["SolarSystem catalog<br/>bodies, star, homeworldId"]
    CAT --> MODEL["SystemModel<br/>pinned homeworld, system seed"]
    MODEL --> ORO["Orogen world<br/>bodySpec()"]
    MODEL --> SKIN["Skin world<br/>SkinSpec → raster"]
    MODEL --> GAS["Gas shader<br/>per body seed"]
    ORO --> LAYER["SystemLayer<br/>star, orbits, siblings, labels"]
    SKIN --> LAYER
    GAS --> LAYER
    SESSION["SystemSession<br/>active body, parked worlds"] --> LAYER
    ORO --> PIPE["Pipeline<br/>hydrate → FMG civilization"]
    SKIN --> PIPE
```

The active world stays the vendor's unit sphere at the origin, so every vendor code path keeps
working. Everything else is laid out around it (scene units, y = ecliptic normal):

- **Orbits** on a compressed log scale, `orbitSceneRadius(a) = 20 · ln(1 + 3a) / ln 4`:
  0.1 AU → 3.8, 0.5 → 13.2, 1 → 20, 5 → 40, 20 → 59, 77 → 79. The star sits at that distance
  from the active world in a fixed direction; each ring is the upstream `ellipsePoint` ellipse with
  the star at its focus, rotated to pass through the origin for the active body.
- **Radii** on a compressed ladder, `clamp((R / R⊕)^0.5, 0.45, 2.2)`: an Earth-sized sibling is 1,
  like the anchored globe. The star is 3.2, scaled by `mass^0.5`; a sibling ring that falls inside
  it is pushed out to its radius + 1.5.
- **Camera.** `controls.maxDistance` rises from 8 to 130 when a system exists (OrbitControls clamps
  the radius to it on every `update`, and `zoomBy` reads it live). Beyond `d = 8` the wheel step
  goes from `0.0015` to `0.004` per px. The far side of a 77-AU ring is about 230 units from the
  farthest camera, so `camera.far` goes from the vendor's 200 to 400 for as long as a system exists.
- **Tier mix** `m = smoothstep(6, 14, d)` drives everything: the system layer's opacity, body
  labels, and the dimming of burg/state pins and of the FMG overlay sphere.
- **Light.** The vendor's `DirectionalLight` is a child of the camera, aimed over the viewer's
  shoulder. While `m > 0` it is re-aimed to come from the star — `sun.position =
  camera.worldToLocal(star)`, `sun.target.position = camera.worldToLocal(origin)` — and the
  vendor's `AmbientLight` is dimmed with `m` so a terminator appears. Siblings take a `PointLight`
  at the star (`decay = 0`). Both vendor lights are restored at `m = 0`.
- **Starfield.** The vendor's is off in AC (`orogen.space` is never set), so the layer brings its
  own camera-attached `Points` with `sizeAttenuation: false`, visible with `m`.
- **Labels** are DOM pins in the existing `astral-globe-pins` layer (`astral-pin--body`,
  `astral-pin--star`), projected from world positions and frustum-culled.
- **Picking.** A `Raycaster` against the sibling and star meshes runs before the globe pick and wins
  on a hit.
- **Fly-out and return.** The transition rotates the camera by writing only its *direction* each
  frame (a slerp toward a framing direction that keeps the star in view) and lets the vendor's
  `zoomBy` own the distance, so nothing fights `easeZoom`. The framing distance is
  `clamp(2.2 · R(a_active), 24, 110)`. The pre-flight centre is saved and restored on return.
- **Moons.** Listed in the body card, not drawn. Exception: when the active body is a moon, its
  parent giant is drawn 4 units away and the star is placed for the parent's orbit.

The wheel interception is a capture-phase listener on `#astral-viewport` — an ancestor, so it runs
before the vendor's listener on the canvas, which is at-target.

### 5.2 Three surface sources

A body's `archetype` (from the catalog's `resolveArchetype`) picks its source:

| Body | Source | Landable | Look in the orrery |
| --- | --- | --- | --- |
| `terran` rocky planet or moon | Orogen world (`bodySpec`) | yes | Orogen raster through the Orogen painter |
| `lunar`, `martian`, `icy_moon`, `titan`, `volcanic` | Skin world (`SkinSpec`) | yes | Skin raster through the Orogen painter |
| `gas_giant` | Gas shader | no | Fragment shader |
| Any rocky body, on request | Orogen world — *Terraform* | yes | Orogen raster |

```ts
type Surface = { kind: "orogen"; spec: OrogenSpec } | { kind: "skin"; spec: SkinSpec };
```

All landable worlds share one path: a height raster → `hydrateGridPhysicalFromOrogen` → FMG
features → biomes → civilization → `GlobeStage.setWorld`. `OrogenWorldData` gains a `source`
discriminator and its `mesh` / `heightKm` / `shade` become optional; the Orogen-specific consumers
already tolerate their absence (`applyOrogenDeposits` and `applyOrogenFarming` return early without
geology or farming, `snapOrogenRivers` takes an empty set, the inspector falls back).

Every opened body also sets the map's own kilometer scale from its astro radius through upstream's
`computePlanetaryDistanceScale(radiusKm, graphHeight, kmPerUnit)`, whatever its source.

### 5.3 Orogen worlds: what Orogen can be told, and what it cannot

Orogen's climate already takes per-run options: `finish.js` passes `climateOptions` straight into
`planetClimate`, which is how AC's `greenhouseWm2` and `precipScale` and Orogen's own `tiltDeg`
work. The solar constant is now one of them, through the tracked patch; the other three planetary
constants are still ES-module `const` bindings (the next patch increments).

| Constant | Where | How it is used | Patch size | What it buys |
| --- | --- | --- | --- | --- |
| `SOLAR_CONSTANT = 1361` | `climate/insolation.js` | `dailyInsolation(…, S0)` and `insolationTable(…, S0)` already take it. Five callers use the default (`temperature.js` 132, 477, 510, 598; `rain.js` 330); five thresholds are ratios of it and scale along; `WET_SUN_REF = 400` is absolute. | **Shipped:** about 25 lines in `climate.js`, `temperature.js` and `rain.js`; the stages read `solarConstantWm2` from the options. | The hot and cold edge of the water-world class, insolation 0.8–1.5. `greenhouseWm2` alone is clamped to ±30 W/m², about ±3 % of the absorbed flux. |
| Rotation `OMEGA_ROT = 7.292e-5` | `circulation.js`, `ocean.js`, `rain.js` 292 | 18 references in 4 files: Hadley width, geostrophic winds, gyres, storm growth. | **Shipped:** `rotationPeriodHours` (default 24) is computed in the circulation, ocean and rain stages. | A slow or fast rotator. The circulation is a diagnostic scheme balanced on Coriolis: sane from about 0.5× to 2× Earth. A tidally locked Ω → 0 is outside the model, so locked worlds use a 96 h day as an approximation. |
| Year `SECONDS_PER_YEAR = 3.156e7` | `temperature.js`, `rain.js` | The seasonal harmonic's frequency, a month's length and every `*_DAYS` tunable. | **Shipped:** `yearLengthDays` (default 365.25) drives the harmonic and the rain stage's month. | Seasonal amplitude and season length: a 20-day year has 20-day "months", so the seasons are short and weak. |
| Radius `PLANET_RADIUS_KM`, `R_PLANET`, literal `6371` | core, tectonics, finish, geology, farming, climate | 82 + 53 + 127 references across about 70 files. | Mechanical but wide: a `PLANET.radiusKm` read at call time, behaviour-preserving at the default. | The kilometre scale of everything, and Coriolis and Hadley width in the climate. |
| About 150 climate tunables | `climate/config.js` `PARAMS` | Albedos, OLR coefficients, heat stores. `setParams()` exists for the tuning suite. | none | Reachable today from the worker before `finishPlanet`. Off-label — "the app always uses the defaults" — and the priors bound them to Earth-like ranges. |

**What no constant fixes.** Orogen's pipeline is a water-world simulator: an energy balance under a
moist atmosphere, sea ice, rivers, ice sheets, farming. Given Mars's 590 W/m² it would produce a
frozen ocean, not an airless desert. Parameterizing the constants widens the range of
*habitable-class* water worlds — which is worth having — and cannot produce an airless, volcanic or
gas body. That is what D3's other two sources are for.

**Order of work.**

1. **Shipped — the sun.** `solarConstantWm2` threaded through `climateStages` into the temperature
   stage and read by the rain stage; the thresholds are shares of the run's sun, so they scale with
   it. The map's distance scale per body (§5.2) follows in Phase 3.
2. **Shipped — rotation and the year.** `rotationPeriodHours` and `yearLengthDays` ride the same
   options path into the circulation, ocean, temperature and rain stages; the Coriolis terms, the
   sunlight thresholds, the seasonal harmonic and a "month" all follow the run's values. Next:
   `PLANET.radiusKm`, wide and mechanical, as its own patch beside
   `patches/orogen/0001-planet-solar-constant.patch` and `0002-planet-rotation-and-year.patch`.
3. **The tilts and the air** need no patch: `tiltDeg` is Orogen's own option, and the ~150 tunables
   in `climate/config.js` are reachable through `setParams()` before `finishPlanet` (off-label — the
   app has always used the defaults).

**From astrophysics to a spec.**

```ts
export function bodySpec(systemSeed: string, body: CelestialBody, quality: OrogenQuality): OrogenSpec
```

| `OrogenSpec` field | `terran` | *Terraform* |
| --- | --- | --- |
| `seed` | `${systemSeed}/${body.id}` | `${systemSeed}/${body.id}/terraformed` |
| `plates.landCoverage` | `clamp(1 − hydro / 100, 0.08, 0.92)` | seeded 0.22–0.38 (the `WORLD_PRESETS` range) |
| `climate.solarConstantWm2` | `clamp(round(1361 · insolation), 300, 3000)` | same |
| `climate.greenhouseWm2` | the atmosphere's share: Trace −25, Inert −15, Filterable/Breathable 0, Toxic +10, Corrosive +20, Crushing +30 | seeded −4…+6 |
| `climate.precipScale` | `clamp(0.5 + 0.7 · hydro / 100, 0.5, 1.5)` | seeded 0.8–1.2 |
| `climate.tiltDeg` | `0` when probably locked, else seeded 15–32° from `${seed}/tilt` | same |
| `plates.*`, `sculpt.*` | defaults | defaults |

**Why `tempC` is not an input.** The astro port's readout is a black-body temperature with no
greenhouse in it — an ocean Earth at Earth's flux reads about −20 °C, and the whole `HI 1` class
spans −40…+50 °C. Forcing Orogen's greenhouse to match it would double-count the sun that
`solarConstantWm2` already supplies. So the sun comes from `insolation`, the air's warmth from the
atmosphere class, and Orogen's own energy balance does the rest. `tempC` still drives the skin
worlds' temperature raster, where nothing else would.

A body that is probably tidally locked (`isProbablyLocked`: a K or M primary and a period under 60
days) gets `tiltDeg: 0`. That is an honest approximation — *no seasons* — because the slow
rotation itself is not in Orogen's circulation model; the body card says so.

The same spec drives both the world and its orrery texture, so a planet never changes under the
user on landing. Previews use `quality: "preview"` and `paintOrogenPhysicalCanvas(world, canvas,
{ layer: "terrain", palette: "satellite", shaded: false })` at 512×256.

**Job queue.** `orogenService.generate()` gains `priority: "interactive" | "background"`, and the
worker a second request type for skins.

- Interactive is today's behaviour: it cancels whatever runs and owns the worker.
- Background jobs queue FIFO and run only while nothing interactive is queued or running; an
  interactive `generate()` cancels the running background job and pauses the queue.
- Background results never touch `currentWorld` and bypass the IndexedDB cache; `SystemSession`
  keeps them in an in-memory LRU of 8.

`OrogenClimateSpecSchema` gains optional `solarConstantWm2` and `tiltDeg`, and the runner fills in
Earth's values when they are absent (`climateOptionsFor`). Optional keeps `hashOrogenSpec` stable
for every existing spec and cache entry. `skipCache` now skips the write as well as the read, so a
background preview never enters IndexedDB.

### 5.4 Skin worlds

Airless and small bodies have no plate tectonics, no water and no air, so they get no Orogen. They
get a deterministic raster instead, authored at the Orogen `fast` resolution (1024×512) so the
globe texture is as sharp as an Orogen world's. FMG's `Crater` tool and planetary templates do the
same job upstream, but on FMG's graph — about 10k points in AC, too coarse for a 2048×1024 globe
texture — and through the template pipeline.

```ts
interface SkinSpec {
  archetype: "lunar" | "martian" | "icy_moon" | "titan" | "volcanic";
  seed: string;
  cratering: number; // 0..1, relative to a saturated surface
  liquids: number;   // 0..1, how far the lowest ground floods
}
```

`runSkinGeneration(spec)` is pure and runs in the Orogen worker as a background job:

1. **Base.** Low-frequency fBm on the unit sphere: broad highlands and basins.
2. **Landforms, by archetype, all seeded.** *Lunar:* a few large shallow maria with flat floors.
   *Martian:* a hemispheric dichotomy, two to four shield volcanoes with calderas, one long rift.
   *Icy moon:* a smooth shell cut by lineae — great-circle cracks with a double ridge and a shallow
   trough. *Titan:* dune belts as parallel ridges in the equatorial band, basins at the poles.
   *Volcanic:* flood plains, calderas, lava channels.
3. **Craters.** A power-law size distribution (`N ∝ D⁻²`), placed uniformly on the sphere and
   stamped with a `cos(lat)` stretch so they stay round. Each has a bowl, a raised rim, a decaying
   ejecta roughness and, when large, a central peak. `cratering` sets the density; maria and young
   plains take fewer.
4. **Output** in the `OrogenWorldData` shape: `raster.heightM` (Int16), `ocean` / `water` from
   `liquids`, a `tAnnual` raster from a latitude rule around the body's `tempC`, zero
   precipitation and no Köppen class.

**Heights are authored in FMG's classifier bands.** `Biomes.getPlanetaryId` reads FMG's 0–100
heights: lunar calls 62 and above ejecta ridge, 34 and above highlands, the rest mare, and a polar
cell below 38 a shadowed ice crater. Through `orogenElevationToFmgHeight` that is rims above
3.5 km and highlands above 0.7 km, so the generator tunes its amplitudes to land there.

**On the map.** `options.map.geography.archetype` is set from the spec and the biome step calls
FMG's `Biomes.generate()` — which appends biomes 13..27 and classifies by height, temperature and
latitude — instead of `applyOrogenBiomesAndIce`. Features and lakes come from the masks, with
FMG's archetype lake subtypes (lava, frozen). Rivers are skipped. Civilization uses upstream's
`preparePlanetaryGenerationConfig`: outposts scale with `HI`.

**On the globe.** `paintOrogenPhysicalCanvas(world, canvas, { layer: "terrain", palette, shaded:
true, water: true })` with the palette by archetype — lunar `grey`, martian `arid`, icy moon
`frozen`, titan `alien`, volcanic `volcanic` — gives hillshaded relief through the vendor's painter.
A per-pixel `colorAt` tints the liquids: methane orange, lava ember, brine green.

**In the inspector.** No Köppen, rock or soil. The pick result carries `source.kind`, and the
inspector shows the FMG biome name and the elevation instead.

### 5.5 Gas giants

A giant has no surface, so it is a look, not a world. [procedural-gas-giants](https://github.com/BarthPaleologue/procedural-gas-giants)
(MIT) is about forty lines of GLSL: a 4D simplex fractal of `(unit sphere point, seed)` computes a
warp along latitude, and two more fractals of `(latitude ± warp, seed)` choose between three
colours through `smoothstep`. That is the bands and the turbulence; lighting is `max(0, n·l)` from
the star plus a Blinn highlight. BabylonJS is only its wrapper.

- `src/bridge/system/gas-giant-material.ts` ports it to a Three.js `ShaderMaterial`: the sample
  point is `normalize(position)` in object space, `cameraPosition` is Three's own uniform, and the
  star is the layer's `PointLight`. The Ashima 4D simplex (MIT) and `fractalSimplex4` are inlined;
  attribution goes in the file header. No dependency is added.
- **Colours** come from upstream's `gasGiantBandColors(bodyId)`, deterministic and shared with the
  System Editor, in place of the repo's seeded HSV rule.
- **Cost** is about eleven simplex evaluations per covered pixel, and the vendor renders only when
  something changed, so a still frame costs nothing. *Ice giants* take the same shader with a
  low-contrast palette and fewer octaves. A body whose `astro.subtype` is `Neptune-like` is one,
  whatever the catalog says: `generateSystem` classes every non-giant as rocky, so
  `surfaceOf()` checks the subtype and makes an ice giant a shader body, not a landable one.
- **Rings** follow upstream's rule — every second planet — with a banded `RingGeometry`.
- **Never landable.** The body card says *no solid surface* and shows the astro readout.

### 5.6 Traveling between worlds

```ts
interface ParkedWorld {
  bodyId: string;
  world: OrogenWorldData;
  grid: GridGraph;      // by reference
  pack: PackedGraph;    // by reference
  options: OptionsData; // structuredClone
  styles: StylesData;   // structuredClone
  painter: OrogenPainterOptions;
  civ: ShellCivSettings;
  center: [lonDeg, latDeg];
}

class SystemSession {
  model: SystemModel | null;
  activeBodyId: string | null;
  ensure(planetSurface: Surface): SystemModel;    // adopt around the current planet
  reroll(patch: { systemSeed?; starClass?; name? }): void;
  openBody(bodyId: string): Promise<void>;        // park current → restore or generate
  toRecord(): AstralSystemRecord;
  restore(record: AstralSystemRecord): void;
}
```

`openBody(id)`:

1. **Park** the active world as a `ParkedWorld` (upstream's `WorldSnapshot` shape plus the world,
   painter, civ settings and camera centre).
2. **Restore or generate.** A parked target is restored: `undraw()`, reassign the ambient
   `grid` / `pack` / `options` / `styles`, `setActiveOrogenWorld(world)`, push the shell state,
   `viewportBridge.setWorld(world, painter)`, then the same DOM sync `runWithDomSync` runs after a
   generation (`applyGraphSize`, `Hatches.sync`, `Layers.drawAll`, `registerMap`). An unopened
   target runs the generation path with its surface: `generateWorld(seedOverride?)` is refactored so
   that `generateWorld` and `openBody` share one `runGeneration(surface)`. A skin world needs no
   Orogen run; its raster is already in hand.
3. **Re-anchor** the system layer for the new active body; the previous one becomes a sibling mesh
   textured from its parked world.

Openability follows the catalog: `colonizable` rocky bodies open; *Terraform* is offered on every
rocky body; gas giants are refused with a tip, as upstream does.

### 5.7 Persistence

```ts
const AstralSystemRecordSchema = z.object({
  systemSeed: z.string().trim().min(1),
  starClass: z.string().optional(),
  name: z.string().optional(),
  activeBodyId: z.string(),
  homeworld: z.object({ bodyId: z.string(), surface: SurfaceSchema }).optional()
});
```

`AstralPersistenceEnvelopeSchema` gains `skin: SkinSpecSchema.optional()` and
`system: AstralSystemRecordSchema.optional()`. `orogenSpec` becomes optional beside `skin`, and the
schema requires one of the two.

- **The active body's surface is always the envelope's.** `homeworld` is written only when the
  active body is not the homeworld, so the user's original planet can be found again from a
  sibling's save. The record is about 0.5 KB.
- **Cache keys** are `hashOrogenSpec` and a sibling `hashSkinSpec`, in the same IndexedDB store.
- **Load:** the active body restores exactly as today; `SystemSession.restore` then rebuilds the
  catalog from the seed (pure and instant) and pins the homeworld. Nothing is generated until the
  user zooms out.
- **Old and vanilla maps:** a `.map` without `system` adopts lazily on first zoom-out with
  `systemSeed = orogenSpec.seed`. A vanilla FMG `.map` has no world, so the zoom-out is offered
  disabled with a tip.
- **Known limit:** only the active body's civilization is saved. Other bodies' edits live in the
  session's parked worlds, and a homeworld opened after a reload regenerates its civilization from
  its pinned spec. A pinned world can be saved as a full snapshot in a sector file, and **Load
  Sector** restores the manifest and unpacks those snapshots exactly; see
  [sector-persistence.md](sector-persistence.md).

## 6. Phases

Each phase ships alone.

### Phase 1 — Model, sources, queue (no UI) — **shipped**

**Files:** `src/bridge/system/{system-model,system-spec,system-scale,gas-giant-material}.ts`,
`src/bridge/skin/{skin-spec,skin-generator}.ts`, `src/bridge/{hash,world-data}.ts` (+ tests),
`orogen-spec.ts`, `orogen-runner.ts`, `orogen-worker.ts`, `orogen-service.ts`, `orogen.d.ts`,
`world-persistence.ts`, `world-hydrator.ts`, the bridge consumers widened to `PlanetWorldData`, and
`patches/orogen/0001-planet-solar-constant.patch` with the three patched climate files.

- `system-model.ts`: `adoptSystem(homeworldSurface, { systemSeed?, starClass?, name? })` builds the
  catalog through `SolarSystem.initFromSeed` and pins the homeworld to it. `surfaceForBody` returns
  the homeworld's own surface, an Orogen spec for a terran body, a skin for any other rocky body, or
  a terraform spec; `isLandable` refuses gas giants and (whatever the catalog says) Neptune-likes.
- `system-spec.ts` and `system-scale.ts`: pure, with the mapping and the scale table of §5.3/§5.1.
- `skin-generator.ts`: base relief, archetype landforms (maria, shields and a rift, lineae, dunes,
  calderas), a power-law crater field with rims and central peaks, liquids, and the temperature
  raster. Seamless across the antimeridian by construction (sphere noise, wrapping stamps).
- `gas-giant-material.ts`: the shader port, with the curated palette; ice giants take a cold
  palette and three warp octaves.
- The vendor patch: `climateStages` takes `solarConstantWm2`, the temperature stage's three
  derived thresholds become shares of it, and the rain stage reads it from `ctx.options`.
- `PlanetWorldData` (a `kind` discriminator on the world); the `skin` worker request; the priority
  queue; `skipCache` skips writes; the envelope carries `orogenSpec` or `skin` (and a `system`
  record for Phase 3).
- **Still to measure before Phase 2:** the size and time of a `preview` world, a `fast` world and a
  skin, to set the two LRU sizes. The 1° climate grid is about 10 MB per Orogen world whatever its
  quality; a skin has none.

**Acceptance met:** `system-scale`, `system-spec`, `system-model`, `skin-generator`,
`gas-giant-material` and `orogen-climate` unit suites pass; the envelope round-trips both surfaces;
the queue runs previews FIFO, off `currentWorld` and out of IndexedDB. `tsc --noEmit` and Biome are
clean.

### Phase 2 — The zoom-out — **shipped**

**Files:** `src/bridge/system/{system-layer,system-look}.ts`, `globe-stage.ts`, `system-scale.ts`,
`orogen.d.ts`, `viewport-mode-bridge.ts`, `src/shell/{shell-state,shell-mount}.ts`,
`tabs/layers-tab.ts`, `styles/{breadcrumb,body-list}.css` (+ tests).

- `SystemLayer` draws the system into the vendor scene: the star (coloured by its spectral class,
  with a glow sprite and a point light), the habitable-zone annulus, the compressed orbit rings, the
  sibling planets (skin raster, Orogen preview, or gas-giant shader) and their rings, and DOM labels
  projected per frame.
- The globe's camera-attached sun is re-aimed from the star as the tier mix rises, and the vendor
  ambient is dimmed, so the anchored planet shows a terminator; the FMG overlay sphere and the
  burg/state pins fade out with the same mix.
- `GlobeStage` gained `setSystem`, `clearSystem`, `flyToSystem`, `returnToPlanet` and
  `setSystemToggles`. While a system exists it raises `controls.maxDistance` (8 → 130) and
  `camera.far` (200 → 400) and restores both on clear; `dispose()` releases the layer, its
  geometries, materials and textures.
- Beyond the planet tier a capture-phase wheel listener on `#astral-viewport` steps faster
  (0.004/px), so 1.4 → the system is a handful of notches, and the flight eases out and back in
  (1.2 s) by writing the camera direction and `zoomTo` only, never fighting `easeZoom`.
- **Display tab:** a *Solar System* fold with the zoom/return button, the orbits/labels/habitable-
  zone chips, the `Surveying… n/n` line, and the planet list (swatch, name, class, `HI`, homeworld
  or giant badge). Selecting a row shows its card; clicking a body in the scene selects it too.
- **Breadcrumb:** `Solar System ▸ <homeworld>` with **◀ Return to planet** over the globe.
- **Inspector:** a body card with orbit, radius, gravity, surface temperature, atmosphere, water,
  habitability and moon count; giants say *no solid surface*.
- **Previews:** after the first zoom-out, each sibling's surface is baked in the background, one at
  a time through the interactive-preemptible queue (skins and Orogen previews alike), and swapped
  in when it arrives; until then the body wears its archetype colour.

**Acceptance met:** unit suites for the scale geometry, look mappings and the shell flow pass;
`tsc --noEmit`, Biome and `npm run build` are clean. The wheel returns continuously to the home
view, 2D mode is untouched, and `clearSystem` restores the vendor camera, lights and opacity.
The visual pass (flight framing, label crowding, giant shading) needs a browser, which Playwright
must not be run for automatically.

### Phase 3 — Open a sibling, travel, persistence — **shipped**

**Files:** `src/shell/{shell-state,shell-mount}.ts`, `tabs/create-tab.ts`, `tabs/layers-tab.ts`,
`src/bridge/{globe-stage,system/system-layer,system/system-scale}.ts`,
`tests/e2e/astral-solar-system.spec.ts`, and the tests.

- **Travelling:** clicking a sibling in the scene, or its row in the Display-tab list, opens it. A
  rocky body generates its world (Orogen or skin) on its own spec behind the existing progress
  modal, and the system re-anchors around it; the camera flies back in to the planet tier. Gas and
  ice giants are refused with a *No solid surface* badge in the list and a tip on click.
- **Outposts, not civilizations:** a hostile skin opens through upstream's
  `preparePlanetaryGenerationConfig` — cultures 1, states 0–1 (`HI 5` → none), at most 12 burgs, no
  religions, full province coverage — so an airless world reads as a colony. Terraformed and terran
  worlds keep the user's civilization settings.
- **Parked worlds:** every opened body's map data is parked by surface, keyed by its spec seed
  (`grid`/`pack` by reference, `options`/`styles` cloned, plus its painter, spec, civ settings and
  camera centre), so returning to it is instant and lossless — and a terraformed visit is a
  different surface from the native one, not a stale park.
- **Breadcrumb:** in the system it reads `Solar System ▸ <active body>` with **◀ Return to planet**;
  on an off-home world it reads `World ▸ <active body>` with **◀ Homeworld**, which opens the pinned
  planet from its park.
- **Body card:** `Open world`, plus `Terraform` on every non-terran rocky body (an Orogen world from
  the body's own sun, seeded Earth-like air and water).
- **Create tab:** a *Solar System* fold with system seed (+ 🎲), star class
  (`Auto / M / K / G / F / A / B`), system name and **Reroll system** — the star and siblings change,
  the pinned planet never does.
- **Persistence:** the envelope carries `system` (`systemSeed`, star class, name, `activeBodyId`,
  and the homeworld's surface when the active body is not it). Loading rebuilds the catalog and the
  anchor without generating anything; a homeworld reached after a reload regenerates its
  civilization from its pinned spec (only the active body's world is in the file).
- `generateWorld` on a new seed resets the session, so the next zoom-out adopts a new system.

**Acceptance met (tests):** a lunar skin hydrates through the full pipeline with biomes 13..27, no
rivers and the lunar archetype (`orogen-pipeline.test.ts`); opening a skin sibling applies the
outpost limits; a native trip parks and returns the *same* world without regenerating it; a
terraform visit is a distinct surface; a reroll changes the star and keeps the pinned planet; the
envelope carries the system record and loading rebuilds the catalog and the anchor
(`world-persistence.test.ts`). The e2e spec (`tests/e2e/astral-solar-system.spec.ts`: zoom out →
open a sibling → save → home) is written but, per the repo rule, was not run automatically; the
visual pass still needs a browser.

### Phase 4 — Polish and follow-ups (partly shipped)

**Shipped:**

- **Orbital motion and a time scrub.** The scene is a star-centred frame translated so the active
  body stays at the origin; a clock in years advances every body by its own Kepler period
  (`orbitAngle`). **Time (years)** scrubs it and **Orbital Motion** plays it (0.15 yr/s, 0–100
  years); the layer reports the clock a few times a second. Gas-giant lighting follows the star,
  and the fly-out framing is computed from where the star is now.
- **Moons neighbourhood tier.** Between the planet and the system, the active body's moons appear
  on compressed orbits (`moonNeighbourhoodRadius`, 2.4 units outward), with labels and their
  catalogue sizes, fading in from a 3.5-unit camera and out as the system takes over. **Moons**
  toggles them; clicking one opens it like a planet.
- **Zone annotations.** The habitable zone (0.95–1.37·√L AU) and the snow line (2.7·√L AU) are
  translucent rings, each with a toggle, plus an AU caption for the current star in the Display tab.
- **Sector export and import (slices 1–2).** **Save Sector** writes one gzipped `.sector.gz`: a
  manifest with a recipe per opened world (surface, `civSeed`, civ options, engine versions, content
  hash) and a full `.map` string only for each **pinned** world — pinning forces the snapshot, so a
  pinned world is always exact. A parked world is serialized by swapping its ambient map data in
  under an envelope override, so its file carries its own surface, civ settings and the way home;
  the active world's data is restored afterwards. **Load Sector** adopts the manifest, unpacks a
  pinned world's exact snapshot when it is first opened, and rebuilds an unpinned one from its
  recipe. Growth follows what the user authored, not what they visited. A world whose content
  changed is marked **Modified**; validated model edits replay from its recipe's journal, while
  terrain and created entities ask Keep / Discard and need a snapshot. Design and backlog:
  [sector-persistence.md](sector-persistence.md).

**Also shipped — the next Orogen patch increments:** `rotationPeriodHours` and `yearLengthDays`
through the climate stages (§5.3); `bodySpec` takes the year from the body's orbit and a seeded day
(96 h for probably locked worlds, labelled as the approximation it is).

**Still open (the rest of the backlog):**

- **Colonies across worlds:** seed a sibling's culture from the homeworld's capital through
  `extractSystemOriginContext` / `seedPlanetaryCultures`, so one polity can span worlds.
- **Skin depth:** real depth–diameter ratios, ejecta rays, secondary cratering, tidal bulges on
  moons locked to a giant.
- **The Orogen radius patch:** the wide, mechanical `PLANET.radiusKm` change.
- **Sector zoom-out** — its own plan, not this one.

## 7. Tests

- **Vitest** (`src/bridge/system/`, `src/bridge/skin/`, `src/bridge/`, `src/shell/`): `system-scale`
  (monotonic orbits, the anchor ring through the origin, framing, the tier ramp, orbit time and the
  moons band), `system-spec`, `system-model` (adoption, landability, per-body sources), `system-look`,
  the skin generator, `orogen-service` queue (previews, preemption), `orogen-climate` (the patched
  sun/day/year forwarding), `globe-stage` geometry, and the shell flow (zoom out, time/motion,
  annotations, list, travel to a sibling, restore the parked homeworld without regenerating it,
  terraform, reroll, sector export with recipes and pins, and the envelope override).
- **E2E** (`tests/e2e/astral-solar-system.spec.ts`, never run automatically): boot → zoom out →
  system labels and the planet list → open a grounded sibling → `waitForNextMap` → the breadcrumb
  leads home → the save contains `"system":{` and `"activeBodyId"` → return home. The existing
  `< 2048` bytes assertion keeps holding: that flow never adopts a system.

## 8. Docs

- This plan; [Orogen-Globe.md](../wiki/Orogen-Globe.md) has the *Solar System* section — shipped
  with Phases 2 and 3.
- [Astral-Cartographer.md](../wiki/Astral-Cartographer.md): a pointer from *Moving between views* to
  the AC hierarchy (Planet → System → Sector) — shipped with Phase 2.
- `README.md`: a core-feature bullet and `src/bridge/{system,skin}/` in the boundary table, and the
  vendor row pointing at `patches/orogen/`.
- `MERGING.md`: the vendored Orogen patch (files, reason, re-apply strategy) — done with Phase 1.

## 9. Risks and open points

- **The vendored Orogen patch.** `patches/orogen/0001-planet-solar-constant.patch` must be
  re-applied after every `git subtree pull`, and it will conflict if upstream touches the same
  climate lines. The patch is behaviour-preserving at Earth's default, and the next increments
  (rotation, year, radius) are separate files. See `MERGING.md`.
- **No upstream help.** Upstream does not take requests, so every planetary input Orogen lacks is
  ours to maintain. Keep each patch small, tested and listed.
- **Skins are authored, not simulated.** Their craters and lineae are drawn from rules; they read
  right at globe scale and are not a cratering model. Depth and rays are Phase 4.
- **Procedural look lives in FMG core.** `ellipsePoint`, `gasGiantBandColors` and `rockyBaseColor`
  are exported from `system-3d-renderer.ts`, but importing that module eagerly drags the legacy
  orrery into the AC bundle. *Recommended:* a small upstream FMG commit extracting them into a pure
  `src/renderers/system-body-look.ts`, recorded in `MERGING.md`. *Fallback:* about 30 lines
  reimplemented in `system-scale.ts`.
- **Vendor drift.** The light re-aim finds the camera's only `DirectionalLight` and the scene's
  `AmbientLight` by type. If a subtree pull moves them, fall back to AC-owned lights.
- **`OrbitControls` clamps on every `update()`.** Never lower `maxDistance` while the camera is
  beyond 8, or the view snaps.
- **Memory.** Every Orogen world carries the 1° climate grid whatever its quality. Previews stay
  out of IndexedDB and in a small in-memory LRU; the IDB LRU rises only after the Phase 1 measure.
- **Ambient state on restore.** A parked world comes back only if `activeOrogenWorld`, the layers
  and the shell state come back with it. Erase before adopting, never after.
- **Pinned-body readout.** The adopted homeworld shows its *generated* astro readout, which may not
  match the user's planet. Cosmetic; hydrographics and radius can be read from the world later.
- **Legacy path.** `?legacy=1` is untouched; its orrery and `SystemLayer` never run together.
