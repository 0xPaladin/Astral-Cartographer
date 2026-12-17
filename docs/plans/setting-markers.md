# Plan — Setting-Driven Markers: Native Top-Level Anomalies per Setting Pack

**Created:** 2026-12-16. **Status:** Complete — Phases 1–3 shipped (schema, resolvers, native sci-fi generation, 6 gated sci-fi marker types, profiles across all 6 sci-fi setting packs, tests, and documentation).

**Companions:** [astral-anomalies.md](astral-anomalies.md) (original two-step anomaly reading + conversion), [system-hooks.md](system-hooks.md) (`nearbyAnomalyFamilies` boosts), [organization-settings.md](organization-settings.md) (how `SettingPack` drives organizations across settings).

---

## 1. Goal

Today `Markers.generate()` always populates ~40 FMG fantasy marker types with fantasy names, icons, and legends (inns, tavern menus, highwaymen, jousts, dungeons), and `applyAstralMarkers()` / `AstralMarkers.apply()` later prepends one global sci-fi legend above `<hr>` followed by the fantasy note.

We want marker generation itself rolled into `SettingPack`:

1. **Sci-fi settings generate native markers directly** (`sciFi: true` packs skip fantasy generation—no tavern/dungeon legends and no `<hr>` split). `applyAstralMarkers()` and `AstralMarkers.apply()` remain strictly for one-way conversion/migration of legacy fantasy `.map` files into the active setting's register.
2. **Preserve the 40 existing internal `type` IDs and add a small setting-gated batch** (all mapped into `ANOMALY_FAMILIES`, `MARKER_IMPACTS`, and `MARKER_READINGS` so saved maps, impacts, and `chartFacts` boosts never break).
3. **Stay top-level only** for this effort: per-setting marker visibility/weights, reading names, icons, titles, and prose legends—without rewriting structured sub-generators (`createDungeonContent`, `createBanditContent`, `createRuinContent`, `createBeastContent`).

---

## 2. Architecture

### 2.1 New `SettingPack.markers` schema (`src/data/settings/types.ts`)

```ts
export interface SettingMarkerTypeOverride {
  /** display / anomaly label for this type in this setting */
  reading?: string;
  /** emoji/glyph override for pin rendering and native generation */
  icon?: string;
  /** override ANOMALY_FAMILIES bucket (used for legend pools and SystemHook boosts) */
  family?: string;
  /** density multiplier; `0` disables automatic generation in this setting */
  multiplier?: number;
  min?: number;
  each?: number;
  /** weighted/pickable title templates or short proper names for generated markers */
  names?: string[];
  /** setting-specific legend lead/coda lines for this exact type */
  leads?: string[];
  codas?: string[];
}

export interface SettingMarkerFamilyText {
  leads?: string[];
  codas?: string[];
}

export interface SettingMarkerConfig {
  types?: Record<string, SettingMarkerTypeOverride>;
  families?: Record<string, SettingMarkerFamilyText>;
}
```

### 2.2 New setting-gated marker types (`src/model/story/markers-generator.ts` + `src/data/astral-markers.ts`)

Keep all 40 existing FMG types (`volcanoes` through `customs-houses` + `party`) and add **6 new sector-scale marker types** whose `default` multiplier is `0` under `fantasy` and enabled by default in `sciFi: true` packs (and tunable per setting):

| New `type` key | Default sci-fi reading | Icon | `ANOMALY_FAMILIES` | Placement candidate rule | `MARKER_IMPACTS` |
|---|---|---|---|---|---|
| `listening-array` | Listening Array | `📻` | `lanes` | Border land/void frontier cells near foreign states or chokepoints | `{ economy: 0.5, stability: 2 }` |
| `sleeper-ark` | Sleeper Ark | `🛸` | `derelicts` | Unclaimed / low-pop outer cells or deep open space | `{ economy: 1, stability: -1 }` |
| `quarantine-buoy` | Quarantine Cordon | `☣️` | `stations` | Populated edge cells with low habitability or isolated systems | `{ economy: -1.5, stability: 2 }` |
| `dyson-fragment` | Megastructure Fragment | `🔆` | `relics` | High-dev / ancient core or deep orbit cells | `{ economy: 2.5, stability: 1 }` |
| `warp-storm` | Phase Storm | `⛈️` | `phenomena` | Open space / shoal cells along lanes or unsettled gaps | `{ economy: -2.5, stability: -5 }` |
| `conduit-anchor` | Conduit Anchor | `⚓` | `lanes` | Route hubs (`routes >= 3`) or system junctions | `{ economy: 3, stability: 2 }` |

*(If a chosen emoji doesn't yet exist in `Icons`, pick verified emojis from `Icons` / Twemoji catalog covered by tests.)*

### 2.3 Top-level setting resolution (`src/data/astral-markers.ts`)

- `resolveMarkerReading(type, settingId?)`
  - Reads `getSettingPack(settingId).markers?.types?.[type]`, merging `{ reading, icon }` on top of `MARKER_READINGS[type]` (returns `undefined` for unknown custom types unless the setting defines a `reading`).
- `resolveMarkerFamily(type, settingId?)`
  - Reads `setting.markers?.types?.[type]?.family ?? ANOMALY_FAMILIES[type]`.
- `resolveAstralLegend(type, seed, settingId?, context?)`
  - Lookup priority:
    1. `setting.markers?.types?.[type]?.leads` / `codas`
    2. `setting.markers?.families?.[family]?.leads` / `codas`
    3. Shared `ANOMALY_LEGENDS[family]` (core sci-fi baseline)
  - Optional lightweight token interpolation (`{state}`, `{culture}`, `{burg}`, `{good}`) when context is provided by `Markers` generation, falling back cleanly when called without map context (e.g., unit tests or conversion).

### 2.4 Generation vs Conversion (`markers-generator.ts`, `astral-mode.ts`, `astral-markers.ts`)

- **During `Markers.generate()` / `Markers.regenerate()` / `Markers.add()`**:
  - Look up `const setting = getSettingPack(options.generation?.setting);`
  - Effective config for each entry in `getConfig()` applies `setting.markers?.types?.[type]` overrides (`multiplier`, `min`, `each`, `icon`), defaulting the 6 new types to `multiplier: setting.sciFi ? 1 : 0` unless overridden by `setting.markers?.types?.[type]?.multiplier`.
  - When `setting.sciFi === false` (**Fantasy**): run existing `base.add(marker, cell)` handlers unchanged.
  - When `setting.sciFi === true` (**Astral Trek, Astral Imperium, Grimdark, Verse, Near Future, Sword & Planet**): skip fantasy `base.add(...)` completely and call a new top-level `populateSettingMarker(marker, cell, setting)` helper:
    - Resolves `reading` + `icon` via `resolveMarkerReading(type, setting.id)`
    - Writes native `marker.name` (from setting `names` templates + local burg/state/good/region flavor, or capitalized reading)
    - Writes native `marker.note` via `resolveAstralLegend(type, seed, setting.id, cellContext)` — **zero `<hr>` and zero fantasy prose**
    - Does **not** call `createGeneratedContent` (stays top-level).
- **During `applyAstralMarkers()` & `AstralMarkers.apply()`** (legacy fantasy `.map` conversion):
  - Keeps `<hr>${originalFantasyNote}` preservation idempotently.
  - Uses `resolveMarkerReading(type, options.generation?.setting)` and `resolveAstralLegend(type, seed, options.generation?.setting)` so legacy conversions match the active setting pack!
- **Display & `chartFacts` alignment**:
  - `draw-markers.ts`, `map-tooltip.ts`, `markers-editor.ts` read `resolveMarkerReading(type, options.generation?.setting)`.
  - `chart-facts.ts` (`nearbyAnomalyFamilies`) reads `resolveMarkerFamily(marker.type, options?.generation?.setting)`.

---

## 3. Setting Profiles Overview

| Setting Pack | Tuned density shifts | Reading / Icon & Prose Voice |
|---|---|---|
| `fantasy` | Keeps classic 40 FMG types (`0×` on the 6 new sci-fi types). | Classic FMG overland names, inns, delves, and legends untouched. |
| `astralTrek` | Boosts `portals`, `mirage`, `libraries`, `listening-array`, `sacred-*` (Federation treaty worlds); cuts/reduces `disturbed-burials` (0.3×), `necropolises` (0.3×), `warp-storm` (0.5×). | Science Directorate relays, Prime Directive preserves, subspace apertures, border raiders. |
| `astralImperium` | Boosts `bridges` (Toll Gates), `merchant-houses`, `statues`, `conduit-anchor`, `quarantine-buoy`. | House Navigator conduits, Imperial Warrants, dynastic tomb-moons, court psion registries. |
| `grimdark` | Boosts `battlefields`, `dungeons` (Space Hulks), `necropolises` (Void-Ossuaries), `rifts`, `warp-storm`, `pirates`; drops/cuts `fairs`, `dances`, `circuses` (0.2×). | Warp fractures, Astronomican buoys, Space Hulks, Confessor exclusion cordons, Inquisitorial seals. |
| `verse` | Boosts `statues`, `libraries`, `rifts`, `dyson-fragment`, `conduit-anchor`, `sea-monsters` (Void Leviathans). | Celestial Conduits, Ancient Whisper-Vaults, Noosphere Stacks, panhuman diaspora fairs, Essence shears. |
| `nearFuture` & `swordAndPlanet` | Optional compact overrides (`sciFi: true` baseline; `nearFuture` cuts `rifts`/`sacred-*`, boosts `mines`/`listening-array`/`quarantine-buoy`; `swordAndPlanet` boosts `ruins`/`jousts`/`statues`). | Orbital industrial claims & cislunar relays vs radium-era relics & sky-corsair beacons. |

---

## 4. Phases

| Phase | Scope | Key files | Acceptance | Size |
|---|---|---|---|---|
| **1 — Schema, resolver & core legend engine** ✅ | Added `SettingMarkerConfig` to `SettingPack` (`types.ts`, `settings/index.ts`); exported `resolveMarkerReading`, `resolveMarkerFamily`, `resolveMarkerTitle`, `resolveAstralLegend` (`astral-markers.ts`); updated `draw-markers.ts`, `map-tooltip.ts`, `markers-editor.ts`, `chart-facts.ts`, `astral-mode.ts`, `astral-markers.ts`; added native top-level sci-fi branch in `Markers.generate()`/`add()` skipping fantasy prose, `<hr>`, and sub-recipes when `sciFi: true` while keeping `applyAstralMarkers()`/`AstralMarkers` for legacy fantasy map conversion. | `src/data/settings/types.ts`, `src/data/settings/index.ts`, `src/data/astral-markers.ts`, `src/model/story/markers-generator.ts`, `draw-markers.ts`, `map-tooltip.ts`, `markers-editor.ts`, `chart-facts.ts`, `astral-mode.ts`, `astral-markers.ts`, tests | Generating markers under a sci-fi setting produces clean setting legends with no `<hr>` and no fantasy text; `fantasy` keeps classic generation; `applyAstralMarkers()` converts legacy fantasy maps idempotently (8 test files, 89 tests passed). | M |
| **2 — New marker batch & setting pack profiles** ✅ | Added the 6 setting-gated marker types (`listening-array`, `sleeper-ark`, `quarantine-buoy`, `dyson-fragment`, `warp-storm`, `conduit-anchor`) with placement lists (`list*` + fallback `addSciFiFallback`), sci-fi gating in `generateTypes()`, `MARKER_IMPACTS`, `ANOMALY_FAMILIES`, and `MARKER_READINGS`; authored per-setting `markers` profiles (`types` multipliers/icons/readings/names + `families` prose) across `astralTrek`, `astralImperium`, `grimdark`, `verse`, `nearFuture`, and `swordAndPlanet`. | `src/data/markers.ts`, `src/data/astral-markers.ts`, `src/model/story/markers-generator.ts`, `src/data/settings/*.ts`, tests | Every type & setting override icon resolves in `Icons`; canonical type keys & family mappings verified in tests; 8 test files / 92 tests pass. | M |
| **3 — Tests & documentation** ✅ | Expanded unit and integration test coverage for `SettingPack.markers` (valid icon glyphs, canonical type & family keys, multiplier gating/suppression, deterministic per-setting legends, native sci-fi vs fantasy sub-recipe branching, and cross-setting profiles) and updated `docs/wiki/Astral-Cartographer.md` and `docs/plans/astral-anomalies.md`. | `src/data/astral-markers.test.ts`, `src/model/story/markers-generator.test.ts`, `src/data/settings/settings.test.ts`, `docs/wiki/Astral-Cartographer.md`, `docs/plans/astral-anomalies.md` | `npm run lint`, `npx tsc --noEmit`, and Vitest suites pass cleanly (8 test files / 95 tests passed). | S |

---

## 5. Risks & Guardrails

- **Saved maps & UI dropdowns:** Keep all 40 existing `type` keys unchanged so legacy saves, filters, and `MARKER_IMPACTS` stay valid.
- **Icon glyph coverage:** `astral-markers.test.ts` checks `Icons.reference(icon)` resolves to a known glyph (`/^glyph-/`); validate every setting override icon and new marker icon in tests.
- **No accidental sub-generation in sci-fi settings:** `Markers.add` / `Markers.generate` under `sciFi: true` skips `createGeneratedContent`, ensuring fantasy delve tables never leak into new sector maps.
