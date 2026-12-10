# Spec — Story Manifest, Packaging & `.play.json` Save Schema

**Created:** 2026-12-08  
**Status:** Draft — Data contract specification (no code implemented yet)  
**Parent Plan:** [interactive-fiction.md](interactive-fiction.md)  
**Companion Spec:** [interactive-fiction-markup.md](interactive-fiction-markup.md)

---

## 1. Goals & Design Boundaries

1. **Cartridge / Save Separation:** The `.map` or `.sector.gz` file is an immutable **Story Cartridge**; player progress, POV states, and live world mutations are saved separately in `.play.json` (and IndexedDB autosaves).
2. **Reuse Existing AC Persistence Primitives:**
   - Sector bundling plugs into `SectorFileSchema` (`src/bridge/system/sector-file.ts`).
   - Runtime world mutations reuse `EditJournalEntry` (`src/bridge/system/edit-journal-schema.ts`) alongside a small `StoryWorldOp` union for domains not yet in `EDIT_JOURNAL_MODELS`.
   - World scoping keys (`"${systemKey}|${bodyId}"` and `"sector"`) match `SectorFileSchema` to prevent cross-system collisions.
3. **Strict Versioning & Safe Mismatch Handling:** Both `StoryBundle` and `.play.json` carry explicit `schemaVersion` and `contentHash` fields so updated cartridges never silently corrupt old player saves.

---

## 2. `StoryBundle` Schema (Packed in Cartridge)

### 2.1 Top-Level Structure

| Field | Type | Required | Purpose |
|---|---|---|---|
| `schemaVersion` | `1` | Yes | Format version for Zod validation and migrations. |
| `meta` | `StoryMeta` | Yes | Identity, presentation, entry scene, and lock flags. |
| `clock` | `StoryClockConfig` | Yes | Author-defined meaning and formatting of `tick`. |
| `declarations` | `StoryDeclarations` | Yes | Initial `vars`, named `clocks`, POV cast, codex, and spoiler rules. |
| `chapters` | `StoryChapter[]` | Yes | Ordered chapter modules (`source` and/or compiled `ast`). |

### 2.2 `StoryMeta`

- `id: string` — Stable UUID/slug generated on story creation (anchors IndexedDB saves even if the `.map` filename changes).
- `title: string` — Story title shown on the Cover Card and Play Mode header.
- `author?: string`
- `version: string` — Author-managed semantic or display version (e.g. `"1.0.0"`).
- `blurb?: string` — Synopsis shown on the Cover Card.
- `entryScene: string` — Target scene ID (`sceneId` or `chapterId.sceneId`) started by **New Story**.
- `coverStage?: LocationRef` — Camera/scale/layers displayed behind the Cover Card on boot.
- `playOnly: boolean` — Enforces Play Mode Only when opened (hides `Create`, `Editors`, Story Studio, and raw GM notes).
- `compiledOnly: boolean` — When `true`, export strips `chapters[].source` (and comments) and ships `chapters[].ast` only.
- `contentHash: string` — Short deterministic digest over compiled AST + declarations, used by `.play.json` to detect cartridge updates.

### 2.3 `StoryClockConfig`

Since `Living World` does not run in story cartridges, all time progression is defined here:

- `unitSingular: string` / `unitPlural: string` — e.g. `"watch"` / `"watches"`, `"day"` / `"days"`.
- `startTick: number` — Initial integer tick (default `0`).
- `ticksPerCycle?: number` — Optional cycle length (e.g. `4` ticks per day).
- `phases?: string[]` — Optional cycle phase labels (`["Dawn", "Midday", "Dusk", "Night"]`). Length should divide or match `ticksPerCycle`.
- `displayTemplate?: string` — HUD format string (e.g. `"Day {cycle} · {phase}"` or `"Cycle {tick}"`).
- `travelCosts?: { sectorJump?: number; systemBodyHop?: number; journeyPerHour?: number }` — Optional automatic tick costs during `@roam` travel (all default to `0`, keeping advancement 100% manual unless configured).

### 2.4 `StoryDeclarations`

- `vars: Record<string, { type: "boolean" | "number" | "string"; initial: boolean | number | string; label?: string }>`
- `clocks: Record<string, { label: string; max: number; initial: number; visible: boolean }>`
- `cast`:
  - `playablePovIds: number[]` — `pack.history.figures` IDs allowed as `@pov` targets.
  - `allowPlayerPovSwitch: boolean` — Enables the POV Switcher Strip in the Story Dock.
  - `perPovKnowledge: boolean` — If `true`, `! reveal ... for pov` and codex unlocks are tracked per character rather than globally.
  - `initialLocations?: Record<number, LocationRef>` — Optional starting cross-scale positions for characters (complementing `figure.cell` on single maps).
- `codex?: Record<string, { title: string; category?: string; body: string; linkedEntity?: EntityRef }>`
- `spoilerPolicy`:
  - `hideRawEntityNotes: boolean` — Suppresses GM `note` tooltips/inspectors in Play Mode (default `true`).
  - `hiddenMarkers: number[]` — Marker IDs hidden on the map until `! reveal marker:<id>`.
  - `hiddenPointmapNodes?: Record<number, number[]>` — Per-marker `pointmap` node IDs hidden until revealed.

### 2.5 `StoryChapter`

- `id: string` — Unique module identifier (`[a-zA-Z0-9_]+`).
- `title?: string`
- `defaultPov?: number`
- `tags?: string[]`
- `source?: string` — Raw markup text (present in drafts and editable cartridges; omitted when `meta.compiledOnly === true`).
- `ast?: ChapterAst` — Compiled AST JSON (always present on `compiledOnly` exports; cached alongside `source` in drafts for instant boot).

---

## 3. Shared Sub-Schemas (`LocationRef` & `WorldDelta`)

### 3.1 `LocationRef` (Cross-Scale Address)

Used by `@stage`, `coverStage`, `initialLocations`, and `activeStage`:

| Scale | Shape |
|---|---|
| `"sector"` | `{ scale: "sector", target?: EntityRef \| [number, number], zoom?: number, layers?: LayerId[], transition?: TransitionKind }` |
| `"system"` | `{ scale: "system", systemBurgId: number, bodyId?: string, focusBodyId?: string, layers?: string[], transition?: TransitionKind }` |
| `"world2d"` | `{ scale: "world2d", systemBurgId?: number, bodyId?: string, target?: EntityRef \| { cell: number } \| [number, number], zoom?: number, layers?: LayerId[], transition?: TransitionKind }` |
| `"globe3d"` | `{ scale: "globe3d", systemBurgId?: number, bodyId?: string, target?: EntityRef \| { lat: number; lon: number }, layers?: string[], transition?: TransitionKind }` |
| `"pointmap"` | `{ scale: "pointmap", systemBurgId?: number, bodyId?: string, markerId: number, nodeId?: number, transition?: TransitionKind }` |

*(Where `TransitionKind` is `"none" | "pan" | "jump" | "descent"`.)*

### 3.2 `WorldDeltaOp` (Runtime World Mutation)

Every `! world.*`, `! reveal`, `! pointmap.*`, `! journey.*`, or character-move effect executes through a validated model setter and records one entry in the active world's delta list:

- **Journaled Model Edit:** `{ kind: "journal", entry: EditJournalEntry }` — Uses `src/bridge/system/edit-journal-schema.ts` (`States`, `Provinces`, `Burgs`, `Cultures`, `Religions`, `Biomes`, `Zones`, `Routes`, `Features`, `Markers`, `AddedLabels`).
- **Extended Story World Edit:** `{ kind: "storyOp", domain: "Characters" | "Factions" | "Journeys" | "Military" | "Pointmap", method: string, args: (string | number | boolean | null)[] }` — Covers story mutations on domains outside `EDIT_JOURNAL_MODELS`.

---

## 4. Cartridge Packaging (`.map` & `.sector.gz`)

### 4.1 `.sector.gz` (`SectorFileSchema` v2)
Add an optional top-level `story?: StoryBundle` field to `SectorFileSchema` (`src/bridge/system/sector-file.ts`).
- **Backwards Compatibility:** Existing v1/v2 `.sector.gz` files without `story` load identically as pure worldbuilding sectors.
- **Export Dependency Audit:** Exporting a `.sector.gz` with a `story` checks all `systemBurgId` / `bodyId` targets in `LocationRef`s and warns if any referenced world has unpinned non-journaled edits (`unjournaled: true`) or belongs to an unvisited system whose terrain wasn't stabilized.

### 4.2 `.map` (Single-World & Standalone Cartridges)
Per `Save-Format.md` §6 (never renumber existing slots `0..58+`):
- **Astral / Orogen `.map`:** Store `story?: StoryBundle` inside the `__ASTRAL_OROGEN_V1__:` JSON envelope (alongside `authored` data, keeping Orogen/skin recipes and `worldFingerprint` deterministic).
- **Standalone 2D `.map` (without Astral envelope):** Append an optional self-delimiting trailer line `__ASTRAL_STORY_V1__:{...json...}` (mirroring the `__ASTRAL_OROGEN_V1__:` pattern so `load.ts` strips/parses it cleanly and older maps without it remain unaffected).

---

## 5. `.play.json` Player Savegame Schema

`.play.json` stores everything required to resume a playthrough at any scale without modifying the cartridge. IndexedDB autosaves use the exact same JSON structure, keyed by `storyMeta.storyId`.

### 5.1 Top-Level `.play.json` Structure

```jsonc
{
  "schemaVersion": 1,
  "savedAt": "2026-12-08T21:15:00.000Z",
  "slotName": "Before Port Haven",
  "storyMeta": {
    "storyId": "kessel-drift-v1",
    "storyVersion": "1.0.0",
    "contentHash": "8a4f2c19",
    "mapId": "1733690000000"
  },
  "cursor": {
    "mode": "scene",
    "currentScene": "01_kael.kessel_arrival",
    "activePov": 14,
    "activeStage": { "scale": "system", "systemBurgId": 12, "bodyId": "planet-2" },
    "endingTitle": null
  },
  "state": {
    "tick": 6,
    "clocks": { "alert": 2, "meltdown": 0 },
    "vars": { "clearance": 2, "kessel_warned": true },
    "visitedScenes": { "00_prologue.intro": 1, "01_kael.kessel_arrival": 1 },
    "visitedChoices": ["00_prologue.intro#0"],
    "unlockedCodex": ["kessel_relay"],
    "revealedGlobal": {
      "markers": [19],
      "pointmapNodes": { "19": [1, 2] },
      "pointmapRoutes": { "19": [1] },
      "journeys": [1]
    }
  },
  "povStates": {
    "14": {
      "location": { "scale": "system", "systemBurgId": 12, "bodyId": "planet-2" },
      "heroOverlay": {
        "xp": 3,
        "inventory": ["Imperial Cipher"],
        "condition": { "resolve": 4, "stamina": 3, "injuries": [] }
      },
      "relationsOverlay": { "factions": { "3": "Suspicion" } },
      "revealedForPov": {
        "markers": [8],
        "pointmapNodes": {},
        "codex": []
      }
    }
  },
  "worldDeltas": {
    "sector": [
      { "kind": "journal", "entry": { "model": "States", "method": "setRelation", "args": [1, 4, "Enemy"] } }
    ],
    "Sector-1/astral/system/12|planet-2": [
      { "kind": "journal", "entry": { "model": "Burgs", "method": "setPopulation", "args": [7, 18] } }
    ]
  },
  "transcript": [
    { "sceneId": "00_prologue.intro", "povId": 14, "tick": 0, "choiceLabel": "Burn for Kessel" }
  ]
}
```

### 5.2 Field Rules & Bounds

- **`cursor.mode`:** `"scene"` (Story Dock active), `"roam"` (map exploration active), or `"ended"` (ending card shown with `endingTitle`).
- **`state.visitedChoices`:** Canonical choice keys (`"${chapterId}.${sceneId}#${choiceIndex}"` or stable choice IDs) so one-shot `*` choices stay consumed across save/load.
- **`povStates`:** Sparse overlays keyed by `character.i`. Only characters modified during play need entries; unmodified characters read directly from `pack.history.figures`.
- **`worldDeltas`:** Keyed by `"sector"` (the sector chart or a standalone `.map`) or `"${systemKey}|${bodyId}"`. When Play Mode opens or returns to a world, the engine loads/rebuilds the cartridge base first and then replays `worldDeltas[scopeKey]` in order.
- **`transcript`:** Capped rolling window (e.g., last 200 beats) to prevent unbounded growth in long novels (per `architecture.md` memory discipline).

---

## 6. Runtime Load, Save & Compatibility Rules

1. **Opening a Cartridge:**
   - Parse `.map` or `.sector.gz`. If `story` is absent, boot normal Studio mode.
   - If `story.meta.playOnly === true`, hide Studio/GM chrome and present the Cover Card over `coverStage` (or jump straight to `entryScene` if no `coverStage` is set).
   - Check IndexedDB for an autosave matching `story.meta.id`: if found, enable **Continue** alongside **New Story** and **Import `.play.json`**.
2. **Importing `.play.json`:**
   - Validate against `PlaySaveSchema`.
   - Verify `storyMeta.storyId === story.meta.id`. If `storyId` differs, reject cleanly with a user notice.
   - If `storyId` matches but `contentHash` differs, warn the player that the cartridge was updated since the save was created and offer **Resume Anyway** (falling back to `entryScene` if `cursor.currentScene` no longer exists) or **Start New Story**.
3. **Reset / New Story:**
   - Clears `StoryRuntimeSession`, discards `worldDeltas`, and reloads the base cartridge cleanly so no playtest or prior playthrough mutations leak into a fresh run.
