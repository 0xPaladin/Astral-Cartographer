# Save file format

A `.map` file is FMG's full project: a header line, one positional record per line, and an optional
Astral line at the end. Records are separated by `\r\n`. The header carries the **map-format version**
(`MAP_VERSION`), which moves independently from the Astral product version (`ASTRAL_VERSION`); the
loader auto-updates older layouts and rejects newer ones with a clear message.

Saving is implemented in `src/services/io/save.ts`, loading in `src/services/io/load.ts`. Cell
records use `src/services/io/record-encoding.ts`. The Astral layer lives in
`src/bridge/world-persistence.ts`.

## 1. Header

The first line is `|`-separated:

```text
VERSION|license|date|mapSeed|graphWidth|graphHeight|mapId
```

`VERSION` here is the map-format version, not the Astral product version.

`mapId` is when the map on screen was created. `settings` (record 1) carries the rest of
`options.map`, including the map name, graph, geography, climate, units, population, goods, style
and lore.

## 2. Records

Indices are fixed: a record keeps its slot even when deprecated, so old and new files stay aligned.

| # | Record | Encoding |
| --- | --- | --- |
| 0 | header | `VERSION\|license\|date\|seed\|width\|height\|mapId` |
| 1 | settings | JSON of `options.map` (plus `viewOnly` for a view-only copy) |
| 2 | — | deprecated separate map coordinates |
| 3 | biomes | JSON of `pack.biomes` |
| 4 | — | deprecated notes array (notes are entity fields now) |
| 5 | SVG snapshot | **empty in new saves**; legacy maps keep theirs for auto-update |
| 6 | grid general | JSON `{spacing, cellsX, cellsY, boundary, points, features}` |
| 7 | heights | `b64:u8` |
| 8 | precipitation | `b64:u8` |
| 9 | fertility | `b64:u16` |
| 10 | temperature | `b64:i8` |
| 11 | temperature variation | `b64:i8` |
| 12 | features | JSON of `pack.features` |
| 13 | cultures | JSON of `pack.cultures` |
| 14 | states | JSON of `pack.states` |
| 15 | burgs | JSON of `pack.burgs` |
| 16 | cell biome | `b64:u8` |
| 17 | cell burg | `b64:u16` |
| 18 | cell confluence | `b64:u16` |
| 19 | cell culture | `b64:u16` |
| 20 | cell feature land | `b64:u16` |
| 21 | cell population | `b64:f32` |
| 22 | cell river | `b64:u16` |
| 23 | — | deprecated `cells.road` |
| 24 | cell salinity | `b64:i16` |
| 25 | cell state | `b64:u16` |
| 26 | cell religion | `b64:u16`; absent in old maps |
| 27 | cell province | `b64:u16`; absent in old maps |
| 28 | — | deprecated `cells.crossroad` |
| 29 | religions | JSON of `pack.religions` |
| 30 | provinces | JSON of `pack.provinces` |
| 31 | name bases | `id\|name\|min\|max\|d\|m\|names`, bases joined by `/` |
| 32 | rivers | JSON of `pack.rivers` |
| 33 | — | deprecated rulers (now `pack.measurers`) |
| 34 | fonts | JSON list of used fonts |
| 35 | markers | JSON of `pack.markers` |
| 36 | cell routes | JSON of `pack.cells.routes` |
| 37 | routes | JSON of `pack.routes` |
| 38 | zones | JSON of `pack.zones` |
| 39 | ice | JSON of `pack.ice` |
| 40 | cell good | `b64:u16` |
| 41 | — | deprecated goods list (now in settings) |
| 42 | markets | JSON of `pack.markets` |
| 43 | deals | JSON of `pack.deals` |
| 44 | cell market | `b64:u16` |
| 45 | — | deprecated custom good icons (now in settings) |
| 46 | measurers | JSON of `pack.measurers` |
| 47 | added labels | JSON of `pack.addedLabels` |
| 48 | styles | JSON of `styles` |
| 49 | relief | JSON of `pack.relief` |
| 50 | layers | JSON of `Layers.state` |
| 51 | graph override | JSON of `GraphOverride.state` |
| 52 | journeys | JSON of `pack.journeys` |
| 53 | legends | JSON of `pack.legends` |
| 54 | cell prosperity | `b64:u8` |
| 55 | cell development | `b64:u8` |
| 56 | factions | JSON of `pack.factions` (each org holds `scale`, 5-part `capital`, `corruption`, `stability`, `hq.buildings[]`, and `outposts[].buildings[]`; legacy `building` / `treasury` migrate on load) |
| 57 | history | JSON chronicle (`pack.history`) |
| 58+ | epoch borders | one comma-joined `Uint16Array` per epoch |

## 3. Binary cell records

Dense cell arrays are a self-describing base64 string:

```text
b64:<kind>:<base64>
```

| kind | Type | Bytes per value |
| --- | --- | --- |
| `u8` | `Uint8Array` | 1 |
| `u16` | `Uint16Array` | 2 |
| `i8` | `Int8Array` | 1 |
| `i16` | `Int16Array` | 2 |
| `f32` | `Float32Array` | 4 |

Values are the array's native byte order (little-endian on every supported browser platform); the
base64 payload is the array's byte buffer. The loader checks the tag against the slot's expected
kind, so a corrupted or mis-serialized record fails loudly instead of producing a silently wrong
map.

**Legacy maps** store the same slots as comma-separated numbers. The loader detects the absence of
the `b64:` prefix and reads them exactly as before, including the old wrapping of negative values
into `Uint16Array`. New saves are smaller, and the empty SVG slot removes the largest record.

## 4. Astral record

When the map has an Orogen or skin world, saving appends one extra line:

```text
__ASTRAL_OROGEN_V1__:{...json...}
```

The loader strips any line with that prefix wherever it appears. The envelope carries the schema
version, the `orogenSpec` **or** `skin` spec, painter/viewport choices, the civ settings, and the
system record. The recipe and journal fields are what make a sector world reproducible without a
full snapshot.

```jsonc
{
  "schemaVersion": 1,
  "orogenSpec": { "seed": "…", "plates": {…}, "climate": {…} },
  "painter": { "layer": "natural" },
  "mode": "globe3d",
  "civCultures": 12,
  "civStates": 20,
  "system": {
    "systemSeed": "Sector-1",
    "starClass": "G",
    "name": "…",
    "cultureRegime": "swordAndPlanet",
    "coreWorlds": "several",
    "habitabilityBoost": true,
    "societySeed": "Sector-1/rev/441892",
    "portals": [{ "id": "portal-1", "fromBodyId": "planet-0", "toBodyId": "planet-3", "name": "The Shortcut" }],
    "activeBodyId": "planet-3",
    "homeworld": { "bodyId": "planet-0", "surface": {…} },
    "pinned": ["planet-0", "planet-3"],
    "worlds": [
      {
        "bodyId": "planet-3",
        "surface": { "kind": "orogen", "spec": {…} },
        "civSeed": "Sector-1/planet-3:1733…",
        "civ": { "cultures": 12, "states": 20, "…": "…" },
        "engine": { "map": 1, "orogen": 1, "skin": 1 },
        "hash": "9f2c…",
        "generation": { "states": { "growthRate": 1, "…": "…" } },
        "settings": { "units": {…}, "goods": […], "lore": {…} },
        "journal": [
          { "model": "Burgs", "method": "rename", "args": [7, "Haven"] }
        ],
        "unjournaled": false
      }
    ]
  }
}
```

- **`worlds`** is one recipe per opened world; it contains no world data.
- **`forceHabitable`**, **`planetCount`**, **`orbitScale`**, **`orbitOverrides`**, **`bodyArchetypes`**, **`cultureRegime`**, **`coreWorlds`**, **`habitabilityBoost`**, **`societySeed`**, and **`portals`** (optional fields on `system`) persist custom star-system generation counts/spacing, per-planet `AU` overrides, user-selected planet archetypes, system-culture regimes, the one/several core-worlds split, Barsoomian habitability uplift, society reroll seeds, and hand-placed portal chords across `.map` and `.sector.gz` reloads. All remain optional so plain `.map` saves stay unaffected; portals whose worlds a reroll removed are dropped on load.
- **`generation`** and **`settings`** are the generation inputs captured at save time. A rebuild
  applies them after the session's civ fields, so the saved world wins over whatever the panels say
  now. Presentation-only settings stay out.
- **`journal`** is an ordered list of validated model edits (`States`, `Provinces`, `Burgs`,
  `Cultures`, `Religions`, `Biomes`, `Zones`, `Routes`, `Features`, `Markers`, `AddedLabels`) with
  primitive arguments. Replay runs after the pipeline.
- **`authored`** carries the hand-written RPG sheets (`state.kingdom`, `state.fateKingdom`,
  `burg.downtime`, `burg.fate`, `burg.kingdom`) and entity notes. Sheets are data, not replayable
  setter calls: a rebuild puts them back after the journal replay, and editing one still rebuilds
  exactly, so it never forces a snapshot. It is part of the fingerprint, so such an edit marks the
  world modified.
- **`unjournaled: true`** means the base cannot be reproduced from the recipe alone (a snapshot base
  or terrain/cell edits); pin the world instead.
- **`engine`** records the map/Orogen/skin generation versions. A build that changes generation can
  rebuild a different base; the stored `hash` is the content guard.

## 5. Sector file

**Save Sector** writes `sector-<seed>.sector.gz`, gzipped JSON validated by
`src/bridge/system/sector-file.ts`. Version 2 is the whole sector: the chart, every visited system
and every pinned world. Version 1 files (one system) still load.

```jsonc
{
  "schemaVersion": 2,
  "exportedAt": "2026-12-04T…",
  "chart": { "seed": "Sector-1", "map": "1|…full .map text…" },
  "systems": [
    {
      "key": "Sector-1/astral/system/12",
      "burgId": 12,
      "name": "Gant",
      "options": {
        "starClass": "G",
        "planetCount": 5,
        "cultureRegime": "nearFuture",
        "habitabilityBoost": false,
        "societySeed": "Sector-1/rev/441892",
        "activeBodyId": "planet-0"
      },
      "homeworld": { "bodyId": "planet-0", "surface": {…} },
      "recipes": [ /* one WorldRecipe per opened world, as above */ ],
      "pinned": ["planet-3"]
    }
  ],
  "worlds": [
    { "systemKey": "Sector-1/astral/system/12", "bodyId": "planet-3", "name": "…", "surface": {…}, "hash": "…", "map": "…full .map text…" }
  ],
  "vessels": [
    { "id": "vessel-1", "name": "Grand Horizon", "vesselClass": "worldship", "status": "active", "location": { "kind": "sector", "x": 420, "y": 180 }, "governance": "autonomous_ai", "lengthKm": 60, "widthKm": 20, "bays": 24, "speedLyPerDay": 8, "population": 500000000, "capabilities": ["habitat", "shipyard", "foundry", "trade_hub"] }
  ],
  "story": { "schemaVersion": 1, "meta": {…}, "clock": {…}, "declarations": {…}, "chapters": […] }
}
```

- **`chart`** is the GM's main workspace as a plain `.map`: the empires, systems, hyperlanes,
  networks, labels and every RPG sheet and note attached to them. It is always saved, so edits made
  on the chart cannot be lost. A standalone world opened via **Focus on 1 World** has no chart.
- **`systems`** is one entry per visited system, keyed by the system seed. Each carries the
  generation options (star class, planet count, orbit spacing and overrides, planet archetypes,
  `cultureRegime`, `habitabilityBoost`, `societySeed`), the recipes of the worlds opened in it, and
  its pinned bodies. Systems that were imported and never opened this session are written back
  unchanged, and unpinned worlds rebuild from their recipe with the restored `SystemSociety` context.
- **`worlds`** holds a full `.map` only for pinned worlds; each snapshot names its system so body
  ids (`planet-3`) cannot collide across systems.
- **`vessels`** (optional) holds sector-level mobile megaships (`SectorVessel` records defined in
  `src/model/astral/sector-vessels.ts`), each tracking its `vesselClass`, specs, governance,
  capabilities, and `location` (`system`, `sector`, or `transit`).
- **Load Sector** accepts `.sector.gz` (gzip) or plain JSON. With a `chart`, it restores the chart and
  stays on the sector view; an old v1 file opens its single system's active world as before. Pinned
  chunks are unpacked lazily when their body is opened, and unpinned worlds rebuild from their
  recipe, generation/settings snapshot, journal and authored sheets.
- **`story`** (optional) holds an embedded [Scripting](Scripting.md#12-interactive-fiction) `StoryBundle` spanning the sector, systems, and worlds. In standalone `.map` files, the same `StoryBundle` travels as an optional `__ASTRAL_STORY_V1__:{...json...}` trailer line (`src/bridge/story-persistence.ts`).
- **`scripts`** (optional) holds the [Scripting](Scripting.md) workspace: pinned user scripts, the active script id and per-script stores. In `.map` files it travels as a self-delimiting `__ASTRAL_SCRIPTS_V1__:{...json...}` trailer beside the story trailer (`src/bridge/scripting/script-persistence.ts`). Both trailers are optional and are stripped before the legacy positional records are parsed.
- Re-saving an imported sector keeps unopened pinned chunks byte-for-byte and preserves systems that
  were never visited.

## 6. Compatibility

- **Old maps:** comma cell records still load; old SVG snapshots remain available to auto-update.
- **New maps:** binary records require this build or later. Ship them under a newer map-format
  version so older builds show their usual "newer map" message; an older build of the *same* format
  version would try to read the `b64:` text as a comma list and corrupt the map.
- **The Astral line is optional.** A vanilla FMG map has none; a `.map` without one clears the 3D
  globe and stays in 2D.
- **The format is positional.** Add new data at a new index or inside the Astral record; never
  renumber an existing slot.