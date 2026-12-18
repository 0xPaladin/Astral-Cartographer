# Plan — System Developments (Location-Anchored Installations)

**Created:** 2026-12-11
**Status:** Phase 4 + icon/UI polish shipped — model, persistence, editor, icon summary, legacy adoption, optional kingdom links and development-only installation icons
**Branch:** `astral-system-developments` (from `astral-settlement-buildings`)  
**Related:** [setting-content.md](setting-content.md), [kingdom-sheet.md](kingdom-sheet.md), [astral-system-dialog.md](astral-system-dialog.md), [system-non-planetoids.md](system-non-planetoids.md), [system-region-generation.md](system-region-generation.md), [sector-persistence.md](sector-persistence.md), [development-economy.md](development-economy.md)

### Implementation status (2026-12-11)

**Phase 1 shipped:** `SystemModel.developments`, the initial 16-entry catalog, pure add/update/remove/anchor helpers, `AdoptSystemOptions.developments`, `persistedSystemOverrides().developments`, Zod schemas and `.sector.gz`/`.map` round-trips. Existing maps load unchanged with developments absent.

**Phase 2 shipped:** the **System Developments Editor** (add, edit, filter, remove), system-dialog and Editors-tab entry points, and Developments count columns in the Region, Belt and Structure editors. Region, belt, structure, body-orbit and star-orbit placements are all available; orphaned hosts show a warning.

**Phase 3 shipped:** the system installation icons now derive from active developments with a legacy-flag fallback, show count badges when several developments back one icon, open the editor filtered by tag, and offer an explicit **Adopt legacy** action in the Developments Editor.

**Phase 4 shipped:** developments can link to an existing settlement structure or create their suggested PF2e structure in a chosen settlement. Creation validates the burg, kingdom, settlement grid, lot placement, water-border and capital-only rules, then links the new instance. The link is metadata only; development and kingdom effects are not applied twice.

**Icon/UI polish (2026-12-13):** the system dialog now shows only active installations and opens the system's Developments Editor on click; Hospital uses the `✚` glyph; the catalog no longer points at missing `icon-*` classes.

**Spaceports (2026-12-16):** every inhabited system seeds a generated `spaceport` development on its homeworld region (belt/structure fallback) with a `tier` derived from FMG's settlement class and population band: villages/hamlets `outpost`, towns `station`, cities/capitals `major`. Legacy `burg.port` remains the shipyard flag and its adoption sets the spaceport tier. See [astral-spaceports.md](astral-spaceports.md).

**Next:** [development-economy.md](development-economy.md) — convert the remaining PF2e settlement structures and connect development effects to gross production, friction, upkeep, unrest and access in `SystemEconomy`.

**Catalog coverage (2026-12-17):** Phase 5A of the economy plan shipped: **79 templates** now cover **75 unique PF2e structures** (`rubble` excluded); effect profiles and ledger-aligned `DevelopmentEffects` are in place. Phase 5B added the pure `resolveDevelopmentEffects` resolver and the shell-maintained per-burg `DevelopmentEffects` registry. Phase 5C wired the summary into the non-market `SystemEconomy` (production, corruption/friction, upkeep, unrest, access and stockpile days), local upkeep allocation, the Developments Editor effect summary, the System Capacity dialog and CSV exports. Phase 5D added setting-pack reskinning of development names: pack `developments` vocabulary → shared core → linked PF2e structure name → catalog fallback, with authored development names kept authoritative. Market worlds remain unchanged.

---

## 1. Executive Summary

Add a **location-anchored development layer** to the Astral system model. A development is a user-authored installation or improvement — a spaceport, bastion, shielding grid, civic core, shrine, drift, mine, habitat, shipyard, and so on — placed at one of:

- a **planet region** (`bodyId + regionId`),
- an **asteroid belt** (`beltId`),
- an existing **system structure** (station, Orbital, Ringworld, Dyson shell),
- a **body orbit** (low/high/Lagrange),
- or a **star orbit**.

The layer works **without a kingdom**. It gives users the flavor and variety of the old FMG burg installations without requiring `burg.kingdom` or the Pathfinder settlement grid. When a kingdom settlement does exist, a development can optionally link to a PF2e settlement structure for the rules layer.

The existing FMG installation icons (`capital`, `port`, `citadel`, `walls`, `plaza`, `temple`, `shanty`) remain as a **summary and fallback**, not the source of truth.

### What this plan does not do

- It does not replace PF2e settlement structures or `burg.kingdom`.
- It does not make developments a full economy simulation in the first slice.
- It does not auto-mirror effects between developments and kingdom structures. Two-way syncing would double-count Crime, trade, Unrest and bonuses.
- It does not change the existing `SystemStructure` megastructure types into a generic “everything” type.

---

## 2. Locked Decisions

1. **Separate collection, not embedded records.** `SystemModel.developments: SystemDevelopment[]`; do not put developments inside `WorldRegion`, `Belt` or `SystemStructure`. This gives one persistence path, one editor and one query surface.
2. **Anchor is a discriminated union.** Region, belt, structure, body orbit and star orbit are first-class placements.
3. **Developments are independent of kingdoms.** They live entirely on the system model and work when `burg.kingdom` is absent.
4. **Kingdom links are optional soft links.** `kingdomStructureId` maps a development template to a PF2e `StructureDef`; `kingdomLink` associates a placed development with one `burg.kingdom` structure instance when the user asks.
5. **FMG icons become summary + fallback.** If developments exist, they determine the icon state; otherwise the legacy `burg` flags remain editable and visible.
6. **No automatic two-way sync.** Adding/removing an icon must not silently create or destroy settlement lots. Any settlement write is an explicit, validated action.
7. **One instance per template per anchor in the MVP.** A development can have a tier/status; duplicate copies are a later extension unless a template explicitly allows multiples.
8. **Region and belt anchors must survive regeneration.** Pin the region map or belt when a development anchors to it, or keep the development with an explicit orphan warning. Never delete authored content silently.
9. **UI work stays in `src/shell/`.** Model, catalog and persistence changes stay outside the shell; new UI uses the existing `astral-*` components and modular CSS.

---

## 3. Current State Audit

### 3.1 The system-dialog icons

`src/controllers/astral-system-editor.ts` renders the “Installations” row:

| Icon | `data-feature` | Astral tooltip | Storage |
| :--- | :--- | :--- | :--- |
| ⭐ | `capital` | Empire capital | `burg.capital` |
| ⚓ | `port` | Shipyard | `burg.port` (water feature id) |
| ♜ | `citadel` | Bastion | `burg.citadel` (0/1) |
| 🛡 | `walls` | Shielding | `burg.walls` (0/1) |
| 🏬 | `plaza` | Civic core | `burg.plaza` (0/1) |
| ⛪ | `temple` | Shrine | `burg.temple` (0/1) |
| ⛺ | `shanty` | Drift | `burg.shanty` (0/1) |

`Burgs.setBuilding` handles only `citadel`, `plaza`, `shanty`, `temple` and `walls`
(`src/model/political/burgs-generator.ts`). `port` and `capital` are separate: a water feature id and a status flag. The Astral labels are in `TRAITS` in `src/model/physical/astral-naming.ts`.

### 3.2 Existing location models

| Layer | Type | File | Notes |
| :--- | :--- | :--- | :--- |
| Planet region | `WorldRegion` | `src/model/system/world-regions.ts` | Generated region map; `regionMapAuthored` marks a kept map. |
| Belt | `Belt` | `src/model/physical/astral-system/system.ts` | Procedural + `customBelts` / `beltOverrides`. |
| Megastructure | `SystemStructure` | `src/model/system/system-structures.ts` | `station`, `orbital`, `ringworld`, `dyson`; anchor is star/body/belt. |
| System model | `SystemModel` | `src/bridge/system/system-model.ts` | Owns `structures`, `belts`, `customBelts`, `society`. |

There is no generic development record and no region anchor. `SystemStructure` already has station roles (`shipyard`, `citadel`, `trade_hub`, `habitat`, `mining`, `research`, `waystation`) that can seed the development vocabulary.

### 3.3 Persistence

System data is saved through `persistedSystemOverrides(model)` and the `SystemOverrides` schema in `src/bridge/world-persistence.ts`; `.sector.gz` fields are listed in `src/bridge/system/sector-file.ts`. `structures` already round-trips. Developments need the same treatment.

---

## 4. Design Overview

```mermaid
flowchart LR
    DEV["SystemDevelopment[]<br/>on SystemModel"]
    ANCHOR["Anchor<br/>region · belt · structure · body orbit · star orbit"]
    DEF["DevelopmentDef catalog<br/>icon · category · tags · effects"]
    EDITORS["System / Region / Belt /<br/>Structure editors"]
    ICONS["FMG installation icons<br/>summary + fallback"]
    KINGDOM["Optional kingdom link<br/>burg.kingdom structure"]
    SAVE["SystemOverrides<br/>SectorFile · world envelope"]

    DEF --> DEV
    ANCHOR --> DEV
    DEV --> EDITORS
    DEV --> ICONS
    DEV -. optional .-> KINGDOM
    DEV --> SAVE
```

The important distinction:

- **Development** = location/narrative record.
- **DevelopmentDef** = reusable catalog entry.
- **SystemStructure** = physical megastructure.
- **Kingdom structure** = settlement lot with PF2e rules and effects.

---

## 5. Data Model

New file: `src/types/development.ts` (or `src/types/planetary.ts` if the team prefers one spatial types file).

```ts
export const DEVELOPMENT_STATUSES = [
  "planned",
  "construction",
  "active",
  "damaged",
  "derelict",
  "ruin"
] as const;
export type DevelopmentStatus = (typeof DEVELOPMENT_STATUSES)[number];

export type DevelopmentAnchor =
  | { type: "region"; bodyId: string; regionId: string }
  | { type: "belt"; beltId: string }
  | { type: "structure"; structureId: string }
  | { type: "body"; bodyId: string; zone: "low" | "high" | "lagrange" }
  | { type: "star"; orbitAU: number };

export interface DevelopmentEffects {
  populationCapacity?: number;
  trade?: number;
  defense?: number;
  industry?: number;
  research?: number;
  influence?: number;
  prosperity?: number;
  corruption?: number;
  upkeep?: number;
}

export interface DevelopmentDef {
  id: string;
  name: string;
  icon: string;
  category: "civic" | "military" | "industry" | "habitat" | "science" | "faith" | "logistics" | "hardship";
  allowedAnchors: DevelopmentAnchor["type"][];
  tags: string[];
  /** Optional PF2e settlement structure id for later linking. */
  kingdomStructureId?: string;
  /** Display order inside the add picker. */
  order?: number;
  /** Numeric effects are optional in the MVP; tags/notes are enough at first. */
  effects?: DevelopmentEffects;
  /** Default is one instance per anchor; set true for habitats/drift. */
  allowMultiple?: boolean;
}

export interface SystemDevelopment {
  id: string;
  defId: string;
  /** Overrides the catalog name for this instance. */
  name?: string;
  anchor: DevelopmentAnchor;
  status: DevelopmentStatus;
  tier?: "outpost" | "station" | "major";
  ownerPolityId?: string;
  population?: number;
  notes?: string;
  /** User-authored records are locked so system regeneration keeps them. */
  lock?: boolean;
  removed?: boolean;
  source?: "manual" | "kingdom" | "generated" | "legacy";
  kingdomLink?: {
    burgId: number;
    structureInstanceId: string;
  };
}
```

`SystemModel` gains:

```ts
developments: SystemDevelopment[];
```

### Model helpers

New file: `src/model/system/system-developments.ts`:

- `developmentDef(id)`
- `anchorKey(anchor)` — stable key for uniqueness and debugging
- `validateAnchor(anchor, bodies, belts, structures)` — returns an error string or `null`
- `addDevelopment(model, input)` — validates, assigns a unique `dev-N` id, defaults `lock: true`
- `updateDevelopment(model, id, patch)` — revalidates anchor and uniqueness
- `removeDevelopment(model, id)` — removes user record or marks generated record `removed`
- `developmentsAt(model, anchor)` / `developmentsForLocation(model, kind, id)`
- `resolveInstallationSummary(model, burg)` — the icon projection

The helpers should be pure, like `system-structures.ts` and `kingdom-settlements.ts`.

---

## 6. Development Catalog

New file: `src/data/developments.ts`.

Start with the seven FMG concepts plus a few natural Astral additions. These are flavor-first; `kingdomStructureId` is a suggestion, not a requirement.

| ID | Label | Category | Allowed anchors | Tags | PF2e link |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `spaceport` | Spaceport | Logistics | region, belt, structure, body, star | `port`, `trade` | `waterfront` |
| `landingPier` | Landing Pier | Logistics | region, belt | `port` | `pier` |
| `bastion` | Bastion | Military | region, structure, body | `citadel`, `defense` | `keep` |
| `citadel` | Citadel | Military | region, structure | `citadel`, `defense` | `castle` |
| `shielding` | Shielding | Military | region, structure | `walls`, `defense` | `wallStone` |
| `civicCore` | Civic Core | Civic | region, structure | `plaza`, `civic` | `marketplace` |
| `administrativeCenter` | Administrative Center | Civic | region, structure | `plaza`, `civic` | `townHall` |
| `shrine` | Shrine | Faith | region, structure | `temple`, `faith` | `shrine` |
| `temple` | Temple | Faith | region, structure | `temple`, `faith` | `temple` |
| `hospital` | Hospital | Civic | region, structure | `civic`, `health` | `hospital` |
| `drift` | Drift | Hardship | region, belt, structure | `shanty`, `habitat` | `tenement` |
| `habitatCluster` | Habitat Cluster | Habitat | region, belt, structure | `habitat` | `houses` |
| `mine` | Mine | Industry | region, belt | `industry`, `extraction` | — |
| `refinery` | Refinery | Industry | region, belt, structure | `industry` | `foundry` |
| `researchOutpost` | Research Outpost | Science | region, belt, structure | `science` | `library` / `university` |
| `shipyard` | Shipyard | Logistics | belt, structure, body, star | `port`, `military`, `industry` | `waterfront` |
| `defensePlatform` | Defense Platform | Military | body, star, structure | `walls`, `defense` | `watchtower` |

Catalog rules:

- `capital` is **not** a development. It remains `burg.capital`; a capital can optionally have `administrativeCenter` or `spaceport`.
- `port` remains `burg.port` for trade routes. A development tagged `port` also sets the icon summary.
- Labels are content. If they should vary by setting, add a `developments` group to the setting vocabulary later; do not hardcode fantasy terms.
- `allowMultiple` should be false for `bastion`, `citadel`, `civicCore`; it may be true for `drift`, `habitatCluster`, `mine` and `shielding` if we want counts.

---

## 7. Placement and Validation

### 7.1 Region anchor

- Requires an existing body and a region in `body.regionMap.regions`.
- For a generated region map, pin it (`regionMapAuthored = true`) when the first development is placed, or retain the development with an orphan warning if the map is rerolled.
- A region development can later be promoted/linked to a `WorldBurg` or a surface settlement.

### 7.2 Belt anchor

- Requires an existing belt id.
- If the belt is a procedural belt, a development should lock/pin the belt or at least preserve the anchor independently of belt regeneration.
- Good for mining, refinery, shipyard, habitat and drift developments.

### 7.3 Structure anchor

- Requires an existing `SystemStructure`.
- Multiple developments per structure are allowed; one per template unless `allowMultiple`.
- A structure development is a module/role, not a reason to create another structure.

### 7.4 Body and star orbit anchors

- Body orbit: `bodyId` + `low` / `high` / `lagrange`.
- Star orbit: positive `orbitAU`.
- These represent free-floating developments. If the object needs to be a full 3D station, create a `StationStructure` and attach the development to its `structureId` instead.

### 7.5 Uniqueness and deletion

- `anchorKey(anchor)` + `defId` is unique unless `allowMultiple`.
- Deleting a host (body, belt, structure) prunes or orphans its developments. The preferred behaviour is to keep the development with `orphaned: true`-style display state until the user reassigns or deletes it; silent deletion is not acceptable.
- A development can be `planned`, `construction`, `active`, `damaged`, `derelict` or `ruin`; only `active` counts for the icon summary unless the product wants planned sites visible.

---

## 8. FMG Icon Summary and Cross-Reference

The existing icons remain the quick summary. Add a resolver:

```ts
function resolveInstallationSummary(
  model: SystemModel,
  burg: Burg
): Record<"capital" | "port" | "citadel" | "walls" | "plaza" | "temple" | "shanty", boolean>
```

Precedence:

1. If any active developments exist for the relevant tag, use them.
2. Otherwise fall back to the legacy `burg` flag.
3. `capital` always comes from `burg.capital`.

| Icon | Development tags | Legacy fallback | PF2e cross-reference |
| :--- | :--- | :--- | :--- |
| ⭐ capital | — (status) | `burg.capital` | `palace` — **Governor’s Complex** |
| ⚓ port | `port` | `burg.port` | `pier` — **Landing Pier** → `waterfront` — **Spaceport Concourse** |
| ♜ citadel | `citadel` | `burg.citadel` | `keep` — **Bastion** → `castle` — **Citadel** |
| 🛡 walls | `walls` | `burg.walls` | `wallWooden` — **Wall, Field** → `wallStone` — **Wall, Armored** |
| 🏬 plaza | `plaza` | `burg.plaza` | `marketplace` — **Trade Concourse** / `townHall` — **Administration Center** |
| ⛪ temple | `temple` | `burg.temple` | `shrine` — **Memorial Beacon** → `temple` — **Sanctuary** → `cathedral` — **Grand Sanctuary** |
| ⛺ shanty | `shanty` | `burg.shanty` | `tenement` — **Hab Stack** → `houses` — **Hab Blocks** |

When more than one development backs an icon, show a count badge. Clicking the icon should open the Developments editor filtered to that tag, not mutate the map.

---

## 9. Kingdom Independence and Optional Linking

### Without a kingdom

- Developments are added, edited and saved entirely on `SystemModel`.
- Icons and editors work normally.
- No settlement grid is created.
- No PF2e costs, lots, construction checks or turn state are required.

### With a kingdom

- A development may carry `kingdomLink`.
- `DevelopmentDef.kingdomStructureId` supplies the suggested structure.
- A “Link to settlement” action associates a placed development with an existing `burg.kingdom` structure instance.
- A separate “Create settlement structure” action may call `Kingdom.buildStructure` after validating the burg, lot space, water border, capital-only rules and settlement type. This is explicit, not automatic.
- Pick one owner for mechanics:
  - **Recommended:** developments are the location/narrative layer; settlement structures are the economic/rules layer.
  - If both exist, do not add both effects. The link is for navigation and description, not doubling bonuses.

---

## 10. Persistence, Regeneration and Migration

### 10.1 Save path

- `SystemModel.developments` (runtime).
- `AdoptSystemOptions.developments` (adopt/restore).
- `persistedSystemOverrides(model).developments` — persist records with `lock` (and any user-authored flags).
- `SystemOverrides` Zod schema in `src/bridge/world-persistence.ts`.
- `.sector.gz` field list in `src/bridge/system/sector-file.ts`.
- Tests in `src/bridge/world-persistence.test.ts` and `src/bridge/system/sector-file.test.ts`.

### 10.2 Regeneration

- Region-anchored development pins the body’s authored region map, or survives as an orphan with a warning.
- Belt-anchored development pins the belt or survives as an orphan.
- Structure-anchored development is pruned only when the structure is removed; if the structure is user-locked, the development stays.
- `persistedSystemOverrides` should not drop locked developments.
- Existing maps with no `developments` load unchanged.

### 10.3 Legacy FMG flags

Do not auto-create development records for every old `burg.citadel` etc. That would bloat saves and turn every map into a migration project.

Instead:

- Keep legacy flags as the icon fallback.
- Offer an explicit **“Adopt legacy installations”** action on a system. It creates development records from the current flags and marks them `source: "legacy"`.
- Adoption is idempotent: adopting again does not duplicate records.

---

## 11. UI and UX

### 11.1 System dialog

- Keep the Installation row as the summary.
- Add an **Open developments** action next to the icons.
- Icon click opens the Developments editor filtered to that category; it does not toggle state directly.
- When no developments exist, the legacy icons still toggle as they do today.

### 11.2 Developments editor

New editor, parallel to Belts / Structures / Regions:

- Left: location tree — Worlds → Regions, Belts, Structures, Orbit.
- Right: table with Location, Development, Category, Status, Tier, Owner, Notes.
- Add flow: choose location type → choose host → choose template → set status/tier/owner.
- Edit/remove actions, plus “Link to settlement” when a kingdom exists.
- Search and location filters.

### 11.3 Entry points

- **System dialog:** button / icon.
- **Region editor:** a Developments column or row action; opens filtered to that region.
- **Belt editor:** same.
- **Structure editor:** a developments panel or row action.
- **Megastructures / sector overview:** optional count and link later.

### 11.4 Shell conventions

Per `src/shell/AGENTS.md`:

- Use existing `astral-*` components and `src/shell/styles/` component CSS.
- Do not add page-specific selectors or legacy `.active` / `.hidden` state.
- Dialogs use the `Dialog` component and shell form/table components.
- Dashboard counts and summaries belong in shell; catalog/model logic stays outside.

---

## 12. Effects and Mechanics

### MVP

No numeric effects. A development has:

- `defId`, name, anchor, status, tier, owner, population, notes, tags.

This is enough for flavor, variety, icon summaries and future links.

### Later

Add `DevelopmentEffects` and a pure resolver:

- Region: population capacity, trade, defense, prosperity, corruption.
- Belt: extraction output, population, piracy/security.
- Structure: habitat capacity, shipyard/trade/research role, defense.
- System: aggregate population, trade, defense and upkeep.

Rules:

- Do not reuse PF2e structure effects directly; map through `kingdomStructureId` only when linking.
- Keep effects additive and capped.
- Document the order: developments → system stats; kingdom structures → kingdom stats; never both for the same linked feature.

---

## 13. Scripting (Later)

Add capabilities once the data layer is stable:

- `system.development.add`
- `system.development.update`
- `system.development.remove`
- `system.development.setStatus`
- `system.development.linkSettlement`
- Query: `systemDevelopments` with anchor/tag filters

Follow the existing capability registry in `src/bridge/scripting/system-capabilities.ts` with `commit` / `plan` / `sandbox` sinks. This is a follow-up, not part of the first UI slice.

---

## 14. Phases

| Phase | Size | Deliverable | Depends on |
| :--- | :--- | :--- | :--- |
| **0 — Plan** | S | This document; locked decisions and catalog direction. | — |
| **1 — Model & persistence** | M | ✅ Types, catalog, pure helpers, `SystemModel.developments`, `AdoptSystemOptions`, `persistedSystemOverrides`, Zod schema, sector-file field, round-trip tests. | 0 |
| **2 — Editor & entry points** | M | ✅ Developments editor; add/edit/remove from system dialog, regions, belts and structures; location filters and orphan warnings. | 1 |
| **3 — Icon summary & legacy adoption** | S/M | ✅ Summary resolver with legacy fallback, count badges, icon-click filtering, explicit legacy adoption. | 2 |
| **4 — Kingdom bridge** | M | ✅ Optional `kingdomLink`, PF2e `kingdomStructureId` suggestions, “Link to settlement” and explicit “Create settlement structure.” | 2 |
| **5 — Effects & scripting** | M/L | Numeric effects, system stat aggregation, capabilities and Action Plan support. | 3, 4 |

### Phase 1 acceptance

- A system with no kingdom can store a region, belt, structure, body-orbit and star-orbit development.
- `.sector.gz` and `.map` round-trip the records.
- Old maps load with `developments` absent and no behaviour change.
- Locked developments survive regeneration; unlocked/generated records behave predictably.

### Phase 2 acceptance

- Add a shrine to a region, a mine to a belt, and a shipyard to a station.
- Edit name/status/tier/owner/notes.
- Remove a development without touching the host.
- Region and belt anchors show an orphan warning if the host disappears.

### Phase 3 acceptance

- Icons derive from developments when present, otherwise from legacy flags.
- Clicking an icon opens the filtered editor.
- “Adopt legacy installations” creates one record per flag and is idempotent.

### Phase 4 acceptance

- A development can link to one settlement structure.
- The PF2e cross-reference is visible but not applied twice.
- Creating a settlement structure validates burg, lots, water border and capital rules.

---

## 15. File Impact

| Area | File |
| :--- | :--- |
| Types | `src/types/development.ts` (new) |
| Catalog | `src/data/developments.ts` (new) |
| Pure model | `src/model/system/system-developments.ts` (new) |
| System model | `src/bridge/system/system-model.ts` |
| Persistence schema | `src/bridge/world-persistence.ts` |
| Sector file | `src/bridge/system/sector-file.ts` |
| System dialog | `src/controllers/astral-system-editor.ts` |
| Editors | `src/shell/tabs/system-editors.ts` + new development editor module |
| Shell CSS | `src/shell/styles/` (reuse components; add only if needed) |
| Scripting (later) | `src/bridge/scripting/system-capabilities.ts` |
| Tests | new model/catalog tests, `system-model.test.ts`, `sector-file.test.ts`, `world-persistence.test.ts`, UI editor tests |

---

## 16. Test Plan

### Unit / model

- Every catalog id is unique and every `kingdomStructureId` exists.
- Every `allowedAnchors` value is a real anchor type.
- Region anchor requires an existing body and region.
- Belt anchor requires an existing belt.
- Structure anchor requires an existing structure.
- One-per-template uniqueness; `allowMultiple` overrides it.
- `lock` and `source` persistence rules.
- Orphan detection when a host disappears.
- Icon summary precedence: development tags over legacy flags.
- Legacy adoption idempotence.

### Persistence

- `persistedSystemOverrides` includes locked developments and excludes unlocked generated ones.
- `.sector.gz` and `.map` system envelope round-trip all five anchor types.
- Old files without `developments` still load.
- Host removal/reroll does not silently delete authored developments.

### UI

- Add/edit/remove from each location type.
- Filtered views from the system icons, region editor, belt editor and structure editor.
- Icon fallback works with only legacy flags.
- Count badges appear when multiple developments back one icon.
- No kingdom is required for any of the above.

### Commands

- `npx tsc --noEmit`
- `npx biome check --write` on touched files
- targeted Vitest suites first, then the full suite.

---

## 17. Risks and Open Questions

### Risks

- **Region/belt churn.** Generated hosts can change. Pinning or orphan handling is mandatory.
- **Double counting.** Kingdom structures, system icons and developments can each imply effects. Pick one mechanic owner.
- **Icon semantics.** `capital` and `port` are not ordinary buildings; they need status/geography handling.
- **Schema growth.** New persisted arrays must be optional and backward-compatible.
- **UI complexity.** A location tree plus detail editor is a larger shell component; reuse existing table/form/dialog components.
- **Overloading `SystemStructure`.** Do not turn megastructures into a generic development bag.

### Open questions

1. One instance per template per anchor, or counts for habitats/mines/drift?
2. Should a standalone space development always create a `SystemStructure`, or can it remain a lightweight star/body orbit record?
3. Do developments need numeric effects in Phase 1, or are tags/status/notes enough for the first release?
4. Should `capital` become a development (e.g. `seat_of_government`) or remain a `burg` status?
5. Do we pin region maps and belts automatically on placement, or ask the user?
6. Should legacy adoption be offered only when developments are first opened, or at any time?
7. Which setting-pack words should later cover development names?

---

## 18. Recommended MVP

Build **Phases 1–3** first:

- a location-anchored `SystemDevelopment` collection;
- the catalog and pure helpers;
- persistence in `.map` / `.sector.gz`;
- a Developments editor with region, belt, structure and orbit anchors;
- entry points from the system dialog, region editor, belt editor and structure editor;
- icon summary with legacy fallback and legacy adoption;
- no economic effects, no kingdom requirement, no scripting yet.

That delivers the flavor and variety immediately, keeps old maps working, and leaves the kingdom bridge and mechanics as clean follow-ups.

---

## 19. Phase 1 completion record (2026-12-11)

**Shipped files**

- `src/types/development.ts` — statuses, tiers, anchor union, catalog and instance types.
- `src/data/developments.ts` — 16 runtime travel/defence/faith/habitat/industry/science templates, keyed by stable camelCase ids; the optional `kingdomStructureId` links point at real PF2e structure ids.
- `src/model/system/system-developments.ts` — pure `addDevelopment` / `updateDevelopment` / `removeDevelopment`, anchor validation, anchor keys, tag/anchor filters and saved-record normalization.
- `src/bridge/system/system-model.ts` — `SystemModel.developments`, `AdoptSystemOptions.developments`, adopt/rebuild preservation, and locked-only persistence in `persistedSystemOverrides`.
- `src/bridge/world-persistence.ts` — `DevelopmentAnchorSchema` and `SystemDevelopmentSchema`; optional `developments` on `AstralSystemRecord`.
- `src/bridge/system/sector-file.ts` and `src/shell/shell-state.ts` — `.sector.gz` pick/restore and envelope save/load wiring.

**Behaviour**

- All five anchor types (region, belt, structure, body orbit, star orbit) are stored and round-trip.
- Invalid hosts, disallowed anchors and duplicate non-multiple templates are rejected without mutating the model.
- Locked records persist; unlocked records stay runtime-only; generated removals are tombstoned.
- Saved records with missing region/belt/structure hosts are not silently deleted in the model; Phase 2 surfaces them as orphans in the editor.
- `resolveDevelopments` normalizes names/notes and drops removed, duplicate-id and unknown-template records on load.

**Tests**

- `src/model/system/system-developments.test.ts`: catalog integrity, all anchor types, add/update/remove, duplicates, tag/anchor filters and saved-record normalization.
- `src/bridge/system/system-model.test.ts`: adopt, persistence, restore and society rebuild with developments.
- `src/bridge/world-persistence.test.ts` and `src/bridge/system/sector-file.test.ts`: all anchor types through the `.map` envelope and `.sector.gz` round trip.
- `npx tsc --noEmit` clean; targeted suites 48 tests green; full suite **442 files / 5,242 tests passed**.

**Deferred to the next phases**

- Icon summary resolver and legacy-flag adoption.
- Orphan reassignment UI.
- Kingdom links and numeric effects.

---

## 20. Phase 2 completion record (2026-12-11)

**Shipped files**

- `src/shell/tabs/system-developments-editor.ts` — the **System Developments Editor**: location type filter, search, add bar (location + template), inline name/status/tier/owner/notes editing, remove, and orphan warnings.
- `src/shell/tabs/editors-tab.ts` — **Developments** chip in the system Editors panel.
- `src/controllers/astral-system-editor.ts` — **Developments** button in the System Level Editors list and action wiring.
- `src/shell/shell-state.ts` — `addSystemDevelopment`, `updateSystemDevelopment`, `removeSystemDevelopment`.
- `src/shell/tabs/system-editors.ts` — Developments count columns in the Region, Belt and Structure editors; clicking a count opens the editor filtered to that host; `developments` panel dispatch.

**Behaviour**

- Add a shrine to a region, a mine to a belt and a shipyard to a station from one editor.
- Switch the location filter between region, belt, structure, body orbit and star orbit.
- Edit name, status, tier, owner and notes inline.
- Remove a development without touching its host.
- Open the editor from the system dialog, the Editors tab, or a region/belt/structure row.
- A development whose host disappears shows the ⚠ orphan marker.

**Tests**

- `src/shell/tabs/system-editors.test.ts` — add/edit/remove across region, belt and structure anchors; entry points from each editor; orphan warning after a belt is removed.
- `npx tsc --noEmit` clean; targeted `system-editors` suite **19 tests green**; full suite **442 files / 5,245 tests passed**.

**Deferred to Phase 3**

- Icon summary resolver (`capital/port/citadel/walls/plaza/temple/shanty`) with legacy fallback and count badges.
- Legacy FMG adoption action.
- Reassignment UI for orphans.

---

## 21. Phase 3 completion record (2026-12-11)

**Shipped files**

- `src/model/system/system-developments.ts` — `resolveInstallationSummary` (active developments → icon state, legacy fallback, counts and names) and `adoptLegacyInstallations` (idempotent legacy-flag adoption).
- `src/controllers/astral-system-editor.ts` — icons read the summary, show count badges, expose count/name tooltips and open the Developments Editor filtered by tag when active developments exist.
- `src/shell/tabs/system-developments-editor.ts` — tag filtering, clear-filters action and the **Adopt legacy** toolbar action.
- `src/shell/shell-state.ts` — `adoptLegacySystemDevelopments(burgId)`.
- `src/index.css` — count badge styling on `.burgFeature[data-count]`.

**Behaviour**

- `capital` remains a `burg.capital` status.
- `port`, `citadel`, `walls`, `plaza`, `temple` and `shanty` derive from active developments tagged accordingly, falling back to the legacy FMG flags.
- Multiple active developments behind one icon show a numeric badge; the tooltip lists their names.
- Clicking an icon with active developments opens the editor filtered to that tag; clicking a legacy-only icon still toggles the old flag.
- **Adopt legacy** converts the current six building flags to development records once; running it again is a no-op. `capital` is not converted.

**Tests**

- `src/model/system/system-developments.test.ts` — summary precedence, counts/names, construction excluded, legacy adoption and idempotence.
- `src/shell/tabs/system-editors.test.ts` — adoption action wiring in the editor.
- `npx tsc --noEmit` clean; targeted suites **31 tests green**; full suite **442 files / 5,248 tests passed**.

**Deferred to Phase 4**

- Optional kingdom `kingdomLink` and PF2e structure suggestions.
- Explicit “Link to settlement” / “Create settlement structure.”
- Orphan reassignment UI.
- Numeric effects and scripting.

---

## 22. Phase 4 completion record (2026-12-12)

**Shipped files**

- `src/model/political/kingdom.ts` — `SettlementActionResult.instanceId` so a newly built structure can be linked immediately.
- `src/shell/shell-state.ts` — `listSettlementStructures`, `linkSystemDevelopment`, `unlinkSystemDevelopment` and `createSettlementStructureForDevelopment`; sector-pack swapping keeps `Kingdom` operations on the chart while a system is open.
- `src/shell/tabs/system-developments-editor.ts` — **Settlement** column, link/create/unlink dialog, suggested structure creation and linked-structure labels.
- `src/model/political/kingdom.test.ts` — build results carry the placed instance id.

**Behaviour**

- The Settlement column shows the linked burg and structure, or `—` when unlinked.
- **Link** associates a development with an existing `burg.kingdom` structure.
- **Create** uses `DevelopmentDef.kingdomStructureId`, validates burg/kingdom/settlement/lots, water borders and capital-only rules, builds the structure through `Kingdom.buildStructure`, and links its new instance.
- **Unlink** clears `kingdomLink` without touching the settlement.
- The bridge is metadata only: development effects and kingdom structure effects are never both applied.

**Tests**

- `src/shell/tabs/system-editors.test.ts` — settlement dialog opens, link and create actions wire to the controller.
- `src/model/political/kingdom.test.ts` — built structures return their instance id.
- `npx tsc --noEmit` clean; targeted suites **63 tests green**; full suite **442 files / 5,249 tests passed**.

**Still pending**

- Orphan reassignment UI.
- Numeric development effects and scripting.

---

## 23. Icon/UI polish (2026-12-13)

- Added the `hospital` development (`kingdomStructureId: "hospital"`) with the `icon-hospital` glyph (`✚`).
- Replaced missing catalog icons: Habitat Cluster → `icon-home`, Refinery → `icon-cog`, Shipyard → `icon-ship`; the editor fallback is `icon-help`.
- The system dialog’s installation row now hides inactive icons. Only active developments or legacy flags are visible.
- Clicking a visible installation opens the system’s Developments Editor. The icons are now a summary and navigation affordance, not toggles; legacy flags stay editable through legacy adoption and the Burg editor.
- Count badges and development-name tooltips remain.
- `npx tsc --noEmit` clean; targeted suites **32 tests green**; full suite **442 files / 5,249 tests passed**.