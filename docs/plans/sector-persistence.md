# Sector persistence

Updated: 2026-12-04. **Status: the sector persistence implementation is complete and audited** —
recipes, pins, one compressed sector file, import with lazy chunk unpacking, dirty detection with a
keep/discard guard, the edit journal with replay, binary cell records, and a passing determinism
audit (§12). Sector files are now **v2**: they carry the chart `.map`, every visited system's
recipes and pins, and the authored RPG sheets and notes a world cannot replay. See
[Save-Format.md](../wiki/Save-Format.md) §5. The v1 sections below describe the original
single-system design and remain for history.

## 1. The problem

A `.map` is per-cell data: `save.ts` writes about twenty arrays over every cell (`h`, `temp`,
`prec`, `fl`, `pop`, `culture`, `state`, `province`, `religion`, `biome`, …), every entity list,
styles, routes, deals, history with one border snapshot per epoch, and the deprecated SVG record.
At AC's ~10k cells that is **roughly 1–2 MB uncompressed per world**.

A sector has 1000 systems. Saving a full map per visited world cannot work:

| Scope | Full snapshots | Notes |
| --- | --- | --- |
| 1000 systems × 3 visited worlds | ~4.5 GB | never |
| 1% visited, all saved | ~45 MB | still too much for an autosave |
| 20 authored worlds | ~5 MB gzipped | acceptable |

So the file must grow with **what the user authored**, not with **what they visited**.

## 2. Three tiers of a world

| Tier | What it is | Size | Policy |
| --- | --- | --- | --- |
| **Recipe** | surface spec, `civSeed`, civ/generation options, engine versions, content hash | ~1–2 KB | always saved, every opened world |
| **Derived** | Orogen world, FMG grid/pack, history | 1–2 MB | never saved; rebuilt from the recipe |
| **Authored** | renames, recolours, ownership, biome/zone/routes edits (replayed from a journal); heightmap strokes, cell painting, added entities, notes (snapshot only) | bytes → MBs | journal always; full snapshot only when needed or pinned |

The generated world is already deterministic from its spec — that is the cache key — and the AC
pipeline seeds `Math.random` with `Alea(civSeed ?? world.spec.seed)`. What was missing was storing
the `civSeed` that was actually used, the civ options, and a way to tell a rebuild apart from the
world it replaced. The recipe adds all three.

Most systems need **no recipe at all**: the catalog is deterministic from the sector seed, so the
1000 systems cost zero until one is visited. A recipe only exists for a world the session opened.

## 3. Decisions

- **Snapshot for exactness; journal for cheap edits.** A pin is the explicit signal that a world is
  worth its full size and is **always exact**. The journal (slice 4) carries the validated model
  edits — renames, recolours, ownership — so a world edited only through them is saved as a recipe
  and replayed on rebuild. Terrain and created entities still need a snapshot.
- **A pin forces a snapshot.** Pinned worlds are stored as complete `.map` strings, never as
  recipes, so they never depend on replay.
- **One compressed sector file**, not N `.map` downloads and not a folder. `CompressionStream`
  gzip is built into the platform, so there is no dependency and no zip writer.
- **Recipes always, snapshots only when needed.** An unpinned world that was only visited comes
  back by rebuilding; its recipe and journal are in the manifest.
- `.map` remains the single-world interchange format. The sector is a container around it.

## 4. The file

`exportSector` writes `sector-<seed>.sector.gz`: gzipped JSON (a Blob with type
`application/gzip`).

```jsonc
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-03T…",
  "system": {                       // an AstralSystemRecord
    "systemSeed": "Sector-1",
    "starClass": "G",
    "activeBodyId": "planet-3",
    "homeworld": { "bodyId": "planet-0", "surface": { … } },
    "worlds": [                     // a recipe per opened world; no world data
      {
        "bodyId": "planet-3",
        "surface": { "kind": "orogen", "spec": { … } },
        "civSeed": "Sector-1/planet-3:1733…",
        "civ": { "cultures": 12, "states": 20, … },
        "engine": { "map": 1, "orogen": 1, "skin": 1 },
        "hash": "9f2c…",
        "journal": [                  // replayable model edits (optional)
          { "model": "Burgs", "method": "rename", "args": [7, "Haven"] }
        ],
        "unjournaled": true           // set when a snapshot is required instead
      }
    ],
    "pinned": ["planet-0", "planet-3"]
  },
  "worlds": [                       // a full .map per pinned world only
    { "bodyId": "planet-0", "name": "…", "surface": { … }, "hash": "…", "map": "__ASTRAL_OROGEN_V1__:{…}\n…" }
  ]
}
```

- The **manifest** (`system`) is authoritative for recipes and pins. Each pinned chunk's embedded
  Astral header carries only the way home, so the recipe list is not duplicated per chunk.
- The manifest also carries the optional `structures` and `developments` arrays; both are omitted
  when empty and round-trip through `AstralSystemRecordSchema` / `SectorSystemSchema`.
- The **chunk** is the exact text `Save.prepareMapData()` produces for that world, serialized with
  the parked world's ambient globals and an envelope override. It restores through the existing
  single-world load path.
- `hash` is `worldFingerprint`: entity names/owners plus an evenly sampled slice of the cell
  arrays (~256 samples per array). It is the dirty baseline and a cheap guard for a recipe
  rebuild, not a byte digest.
- `journal` is the ordered list of validated model edits made to this world; `unjournaled` means
  the base cannot be reproduced from the recipe (a snapshot was loaded, or terrain/entities were
  painted). A journal is replayed after a recipe rebuild in order; an entry that no longer applies
  is skipped.
- `engine.map` is `MAP_ENGINE_VERSION`, bumped when generation changes in a way that rebuilds a
  world differently; it is deliberately not the app version (docs-only releases must not
  invalidate worlds).

## 5. Size report and UI

- **Pin to sector / Unpin** on a body card. Only a world that is open, parked, or carried as a
  sector chunk can be pinned, because a pin is a snapshot. Gas and ice giants have no pin.
- A **Pinned** badge on the body list row.
- **Save Sector** is enabled when at least one world is pinned or modified; its caption reports the
  pin count and, after a save, `uncompressed → compressed` (via `formatBytes`). **Load Sector** sits
  next to it and opens a `.sector.gz` (or plain JSON) file.
- A **Modified** badge marks a world whose content changed since it was generated or last written,
  and the caption appends `· N modified`. Leaving a modified **unpinned** world raises
  Keep / Discard / Cancel only when it cannot be replayed from its journal: Keep pins it for the
  next save, Discard accepts the session state without saving, Cancel stays. Journal-backed edits
  leave silently and are written as a recipe. **Save Sector** pins the open world first only when
  its edits are not journal-backed, so it is never silently omitted.
- The state carries `pinned: string[]` and `sectorExport` (worlds, pinned, bytes, compressed).

## 5.1 Import

**Load Sector** reads the gzip, validates it against `SectorFileSchema`, and adopts the manifest:

1. The homeworld surface comes from `system.homeworld`, else the active chunk, else the active
   recipe. `adoptSystem` rebuilds the catalog from `systemSeed` instantly.
2. Chunks are held in `sectorChunks`; recipes in `sectorRecipes`; pins in `pinnedIntent`.
3. The active body opens:
   - **pinned** → its `.map` chunk is unpacked through the normal loader, so the world is exact;
   - **unpinned** → it is rebuilt from its recipe with the stored `civSeed` and civ options, then
     its journal is replayed in order.

Chunks unpack **lazily**: opening a pinned sibling later loads its chunk only then. A
`preserveSectorOnRestore` flag keeps the imported parks, pins and seeds while the chunk's own
header is adopted (each chunk carries only its way home, not the manifest). A trusted recipe
(the journal is complete and the base is a recipe) keeps the journal attached after a chunk load,
so new edits continue the same chain; an untrusted one becomes a snapshot base and escalates.

Re-saving an imported sector is lossless: a pinned world that was opened this session is
re-serialized from its live state; one that was not is written back byte-for-byte from its
imported chunk. The 1000 unopened systems still cost nothing.

## 6. Remaining risks

A pinned world is a full snapshot, so a user who pins 500 worlds still writes ~100 MB. That is
accepted because pinning is explicit. The journal keeps the common text edits off the snapshot
path, binary cell records shrink each snapshot, and the audit below proves recipe reproducibility.
What remains:

- **Explicit authored randomness.** Culture rerolls and the first read of generated marker content
  use `Date.now` salts by design. They are authored actions, not part of a recipe rebuild; pin the
  world when they matter.
- **Direct writes outside the validated setters.** The journal cannot see them; the dirty hash and
  the keep/discard guard escalate the world to a snapshot.
- **Engine changes.** Recipes store the map/Orogen/skin engine versions. A future build that
  changes generation can rebuild a different base; the stored hash is the guard for surfacing it.

## 7. What shipped in slice 1

- `src/bridge/system/world-recipe.ts`: `CivOptionsSchema`, `WorldRecipeSchema`, `engineVersions`,
  `worldFingerprint`, `MAP_ENGINE_VERSION`.
- `AstralSystemRecordSchema` gains `worlds` and `pinned`; both survive the envelope round trip.
- `civSeed` recorded after a civilization regeneration (keyed by surface seed); restored recipes
  seed it again.
- `AstralShellController`: `isPinned`, `canPinBody`, `togglePin`, `buildSectorFile`, `exportSector`,
  `buildSystemWorlds`, `recipeFor`, `parkedForBody`.
- `gzipText` (`CompressionStream`) and `formatBytes`.
- UI: body-card pin, body-list **Pinned** badge, **Save Sector** plus the size report.
- Tests: `world-recipe.test.ts` (determinism, change detection, bare globals, schema), `gzip`
  round trip, the system record round trip with recipes and pins, and the shell flow (pin via the
  card, Pinned-only file, unpin keeps the recipe).

## 8. What shipped in slice 2

- `src/bridge/system/sector-file.ts`: `SectorFileSchema` / `parseSectorFile` (one snapshot per
  body, v1 only) and the shared `SectorFile` / `SectorWorldSnapshot` types.
- `gunzipText`: gzip by magic bytes, plain text passthrough.
- `services/io/load.ts`: `parseLoadedText` split out of the file reader, and `Load.loadSectorChunk`
  runs one chunk through the normal `.map` loader.
- `AstralShellController.importSector`: validate, adopt the manifest, hold chunks and recipes,
  open the active world (exact chunk or recipe rebuild). Chunk unpacking is lazy, and
  `preserveSectorOnRestore` keeps the sector's parks/pins/seeds while the chunk header is adopted.
- `openBody` order: this session's park → imported chunk → recipe rebuild → generate. A chunk is
  only unpacked for a world the session has not visited yet.
- `runFullPipeline(world, civSeed?)`, and a recipe's civ options and seed are applied on rebuild.
- Re-export is lossless for unopened pinned worlds (their chunk is written back unchanged).
- UI: **Load Sector** beside **Save Sector** with a hidden file input.
- Tests: the schema (valid, newer, malformed, duplicate snapshots), gzip/gunzip and plain
  passthrough, import that unpacks the active chunk and keeps an unopened sibling chunk intact, and
  a recipe rebuild that applies the stored civ options and seed then re-saves.

## 9. What shipped in slice 3

- **Baseline.** A world's `worldFingerprint` is remembered when it is generated, rebuilt, unpacked
  or restored. The baseline is keyed by surface seed, so a terraform variant has its own.
- **Dirty.** A world is dirty when its live fingerprint differs from that baseline. The controller
  computes it only at the moments that matter — leaving a world, exporting — never per frame.
- **Leave guard.** Opening another body while the current world is dirty and unpinned raises
  **Keep changes?**:
  - **Keep & continue** pins the departing world (its snapshot goes in on the next **Save
    Sector**) and resumes the travel;
  - **Discard & continue** accepts the session state, moves the baseline and leaves the saved file
    unchanged;
  - **Cancel** stays on the world.
- **Badges and report.** The body list shows **Modified** beside **Pinned**, and the sector caption
  appends `· N modified`.
- **Saving clears it.** A successful **Save Sector** sets each written chunk's and recipe's hash as
  the new baseline and drops those bodies from the dirty list; unopened imported chunks keep their
  stored hash. An explicit save pins the open world first only when its edits are not journal-backed,
  so the button never silently omits the world you are on.

## 10. What shipped in slice 4

- **Journal layer.** `src/bridge/edit-journal.ts` wraps the validated setters of States, Provinces,
  Burgs, Cultures, Religions, Biomes, Zones, Routes, Features, Markers and AddedLabels once. While a
  world is attached, each successful outermost call is stored as
  `{ model, method, args }`; nested calls record only once. Only primitive arguments are accepted.
- **Persistence.** `WorldRecipeSchema` gained `journal` and `unjournaled`; every recipe the shell
  writes carries the journal of its world. `buildSystemWorlds` also keeps the manifest's recipes for
  imported worlds that were not opened this session.
- **Replay.** A recipe rebuild runs the pipeline with the stored civ seed and options, then replays
  the journal in order inside a suspended recorder; entries for an entity removed earlier are
  skipped. The baseline is taken after replay.
- **Policy.** A dirty world whose base is a recipe and whose journal is complete is rebuildable:
  leaving it raises no snapshot guard, and **Save Sector** writes it as a recipe instead of pinning
  it. A world whose base came from a chunk or a plain `.map`, or that was marked `unjournaled`,
  still escalates to a snapshot (Keep or an automatic pin on save).
- **Raster escalation.** Heightmap finalize, coastline changes, biome/state/province/culture/
  religion/zone painting, label edits and entity creation (`add`) call `markUnjournaled()`; their
  worlds are snapshot-only. This is the intended boundary from the plan: heights, coasts and
  created entities stay snapshot-sized.
- **Coverage guard.** Dirty detection compares both the content fingerprint and the journal
  revision. A fingerprint change with no journal revision means an edit came from outside the
  validated setters, so the journal is marked unjournaled and escalates to a snapshot
  automatically; this catches unhooked direct writes. The fingerprint now also covers notes,
  biomes, provinces, religions, zones, routes, features and added labels, so those edits are
  visible even when their editor is not journaled.
- **Known limit.** A direct write made in the same window as a journaled edit can hide behind the
  revision change. The journal is a best-effort record of editor actions, not a proxy over the
  whole pack; the dirty baseline and snapshot fallback cover the rest. The determinism audit
  (next) is what makes replay verification strict.
- Tests: recording/replay, suspended windows, snapshot bases, resume after parking, saving a
  journal-backed world without a snapshot, leaving it without the guard, and replaying a journal
  when an imported recipe is rebuilt.

## 11. What shipped in slice 5

- **Binary cell records.** `src/services/io/record-encoding.ts` writes dense cell arrays as
  `b64:<kind>:<base64>` (u8, u16, i8, i16, f32) and reads the legacy comma form unchanged. The
  prefix is self-describing, so a slot decoded with the wrong kind fails loudly rather than
  producing garbage.
- **Every per-cell record converted:** heights, precipitation, fertility, temperature and its
  variation; biome, burg, conf, culture, feature land, population, river, salinity, state,
  religion, province, good, market, prosperity and development.
- **The deprecated SVG record is now empty.** Saving no longer clones the live SVG, clears relief
  icons, or serializes a multi-megabyte snapshot that no current map reads. Legacy maps keep their
  SVG for auto-update.
- **Compatibility:** old maps load through the comma fallback; new maps require this build or
  later. The save format stays self-delimiting (`\r\n`) and the Astral record line is unchanged.
- **Effect:** the per-cell share of a `.map` shrinks (base64 is 1.33 bytes per byte, versus several
  characters per number) and the SVG’s share disappears entirely, before the sector’s gzip. Sector
  chunks wrote through `Save.prepareMapData` inherit this automatically.
- Tests: codec round trips for every kind (including negatives and float precision), legacy comma
  input, wrong-kind rejection, a size comparison on 10k cells, and a saved-record test that checks
  every converted slot's tag and decodes the records the loader will read.

## 12. Determinism audit

`src/bridge/determinism.test.ts` is the audit. It generates the Orogen base and runs the whole FMG
pipeline from scratch for every sample, then compares the world fingerprint and section digests
(grid, cell arrays, entities and coordinates, markers, routes, population, names). Point
`AUDIT_SEED` at another system seed to widen it; the default run is about 80 seconds.

Results:

1. **Same recipe, twice** — identical hash and identical sections after fixing a real leak.
2. **Civ seed only** — the physical grid is byte-identical while the world hash changes, so the
   recipe's `civSeed` is isolated from its surface.
3. **Same journal edit** — editing after generation is reproducible.
4. **Changed generation panel** — a different `states.growthRate` / `cultures.growthRate` rebuilds
   the same world once the recipe's `generation` snapshot is applied.
5. **Changed map units** — a different population scale rebuilds the same world once the recipe's
   map-settings snapshot is applied.

Two fixes came out of the audit:

- **Markers reset their occupied cells at the start of generation.** `Markers.generate` used to
  clear `occupied` only at the end; markers added by the previous run's chronicle left cells
  excluded, so a palm-grove could move between otherwise identical rebuilds.
- **Recipes now carry the generation inputs.** `WorldRecipe.generation` stores
  `options.generation`, and `WorldRecipe.settings` stores the generation-relevant map sections
  (goods, population, military, lore, units, burgs, cultures, eras, transports, astral, climate,
  coastline). A recipe rebuild applies both after the shell's civ fields, so the saved world wins
  over whatever the session's panels say now. Presentation-only sections stay out.

The audit deliberately does not include explicit authored randomness (culture rerolls, marker
content first read with `Date.now` salts) or direct property writes the journal cannot see; those
remain the snapshot/pin path described in §6.