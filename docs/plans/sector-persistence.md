# Sector persistence

Updated: 2026-12-03. **Status: slices 1–3 shipped** (recipes, pins, single compressed sector
export, import with lazy chunk unpacking, and dirty detection with a keep/discard guard). The edit
journal, binary cell arrays and the determinism audit are next.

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
| **Authored** | renames, recolours, notes, added burgs/states, heightmap strokes, reroll salts, generated marker HTML, simulation outcomes | bytes → MBs | saved only when the world is pinned |

The generated world is already deterministic from its spec — that is the cache key — and the AC
pipeline seeds `Math.random` with `Alea(civSeed ?? world.spec.seed)`. What was missing was storing
the `civSeed` that was actually used, the civ options, and a way to tell a rebuild apart from the
world it replaced. The recipe adds all three.

Most systems need **no recipe at all**: the catalog is deterministic from the sector seed, so the
1000 systems cost zero until one is visited. A recipe only exists for a world the session opened.

## 3. Decisions

- **Pin and snapshot first.** No edit journal yet. A pin is the explicit signal that a world is
  worth its full size, and it is easy to explain and to undo.
- **A pin forces a snapshot.** Pinned worlds are stored as complete `.map` strings, never as
  recipes, so they are **always exact** — no dependence on generator versions or on replay.
- **One compressed sector file**, not N `.map` downloads and not a folder. `CompressionStream`
  gzip is built into the platform, so there is no dependency and no zip writer.
- **Recipes always, snapshots only when pinned.** An unpinned world that was only visited comes
  back by rebuilding; its recipe is still in the manifest so a later slice can offer that.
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
        "hash": "9f2c…"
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
- The **chunk** is the exact text `Save.prepareMapData()` produces for that world, serialized with
  the parked world's ambient globals and an envelope override. It restores through the existing
  single-world load path.
- `hash` is `worldFingerprint`: entity names/owners plus an evenly sampled slice of the cell
  arrays (~256 samples per array). It is a cheap guard for a recipe rebuild, not a byte digest.
- `engine.map` is `MAP_ENGINE_VERSION`, bumped when generation changes in a way that rebuilds a
  world differently; it is deliberately not the app version (docs-only releases must not
  invalidate worlds).

## 5. Size report and UI

- **Pin to sector / Unpin** on a body card. Only a world that is open, parked, or carried as a
  sector chunk can be pinned, because a pin is a snapshot. Gas and ice giants have no pin.
- A **Pinned** badge on the body list row.
- **Save Sector** is enabled only when at least one world is pinned; its caption reports the pin
  count and, after a save, `uncompressed → compressed` (via `formatBytes`). **Load Sector** sits
  next to it and opens a `.sector.gz` (or plain JSON) file.
- A **Modified** badge marks a world whose content changed since it was generated or last written,
  and the caption appends `· N modified`. Leaving a modified **unpinned** world raises
  Keep / Discard / Cancel: Keep pins it for the next save, Discard accepts the session state
  without saving, Cancel stays. **Save Sector** is enabled for modified worlds too and pins the
  open one before writing, so it is never silently omitted.
- The state carries `pinned: string[]` and `sectorExport` (worlds, pinned, bytes, compressed).

## 5.1 Import

**Load Sector** reads the gzip, validates it against `SectorFileSchema`, and adopts the manifest:

1. The homeworld surface comes from `system.homeworld`, else the active chunk, else the active
   recipe. `adoptSystem` rebuilds the catalog from `systemSeed` instantly.
2. Chunks are held in `sectorChunks`; recipes in `sectorRecipes`; pins in `pinnedIntent`.
3. The active body opens:
   - **pinned** → its `.map` chunk is unpacked through the normal loader, so the world is exact;
   - **unpinned** → it is rebuilt from its recipe with the stored `civSeed` and civ options.

Chunks unpack **lazily**: opening a pinned sibling later loads its chunk only then. A
`preserveSectorOnRestore` flag keeps the imported parks, pins and seeds while the chunk's own
header is adopted (each chunk carries only its way home, not the manifest).

Re-saving an imported sector is lossless: a pinned world that was opened this session is
re-serialized from its live state; one that was not is written back byte-for-byte from its
imported chunk. The 1000 unopened systems still cost nothing.

## 6. Growth that is still unbounded

A pinned world is a full snapshot, so a user who pins 500 worlds still writes ~100 MB. That is
accepted for now because pinning is explicit and rare. The next slices bound it:

1. **Edit journal** — model classes already own edits (`Burgs.rename`, `States.recolor`, …), so a
   journal of `(entity, method, args)` replays on rebuild. Heights, coastlines and imports stay
   snapshot-sized, so a journal world can still escalate to a pin.
2. **Binary cell arrays** — drop the deprecated SVG record and store arrays as base64 binary;
   another 2–4× before gzip.
3. **Determinism audit** — culture rerolls and first-read generated markers use `Date.now` salts
   (authored, not reproducible). Everything else must be proven deterministic before recipes are
   trusted to rebuild silently; the hash guard is what turns a silent difference into a visible
   one.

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
- **Saving clears it.** A successful **Save Sector** sets each written chunk's hash as the new
  baseline and drops those bodies from the dirty list; unopened imported chunks keep their stored
  hash. An explicit save also pins the open world first if it is modified, so the button never
  silently omits the world you are on.
- Tests: the guard fires on a real pack edit, Cancel dismisses it, Keep pins the world and resumes
  the travel, and the list shows the modified body.