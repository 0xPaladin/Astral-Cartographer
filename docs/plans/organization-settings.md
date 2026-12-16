# Plan — Setting-Driven Organization Archetypes

**Status:** Phases 1–5 delivered
**Goal:** One scale-independent organization archetype catalog, driven by setting packs, shared by
Sector and System creation. Settings change labels, defaults, icons, name patterns and starting
packages — not organization rules.

**Companions:** [setting-content.md](setting-content.md),
[astral-faction-simplification.md](astral-faction-simplification.md),
[faction-personnel.md](faction-personnel.md)

---

## 1. Current state

- Sector creation uses the ten hardcoded `FACTIONS_CATALOG` archetypes.
- System creation uses the fourteen `PF_ORGANIZATIONS_CATALOG` downtime templates plus a custom
  option.
- Both levels now store and edit the same `Faction` records, so the split between the two catalogs
  is UI/configuration only, not a data distinction.
- `SettingPack.vocabulary` already supports `organizations`, `factionArchetypes`,
  `factionCategories`, `teams`, `buildings`, `rooms`, `managers` and `vehicleKinds` overrides.
- The catalog **membership**, **defaults** and **starting personnel/buildings** are still hardcoded.
  There is no MegaCorp, AI collective, research institute, intelligence agency or trade league in
  the shared archetype list.

The missing layer is an organization catalog that resolves through the active setting pack.

---

## 2. Locked decisions

1. **One archetype catalog for both scales.** Sector and System creation offer the same resolved
   archetypes. Scale is only a default/presentation value.
2. **Archetype is not starting package.** An archetype says what the organization *is* (Megacorp,
   Order, Syndicate, Fleet). A starting package says what it *starts with* (Pathfinder teams,
   building template and rooms).
3. **Settings reskin, not fork.** Packs override labels, categories, default allegiance/scope,
   icons, name patterns, starting packages and visibility. Mechanics and ids remain shared.
4. **Keep mechanics categories stable.** Start with the existing six categories (`commercial`,
   `adventuring`, `underworld`, `religious`, `political`, `martial`). MegaCorp is a commercial
   archetype unless it later earns distinct rules.
5. **Stable ids.** Existing `Faction.type` values and PF organization template ids keep working.
   Unknown ids fall back to the catalog default.
6. **No proper names from published settings.** Pack labels and name patterns use original words in
   the register.
7. **System organizations remain slices.** A system organization is still a location slice linked
   to its Sector `Faction`; the catalog changes creation, not the slice relationship.
8. **Only display/config layers move.** Pathfinder capitals, teams, buildings, rooms, costs and
   downtime checks are untouched.

---

## 3. Data model

### 3.1 Shared organization catalog

New: `src/data/organizations.ts`

```ts
export interface OrganizationStartingPackage {
  id: string;
  name: string;
  teams: readonly { teamId: string; count: number }[];
  buildings?: readonly {
    templateId?: string;
    name?: string;
    rooms: readonly { roomId: string; count: number }[];
  }[];
  capital?: Partial<DowntimeCapitalPool>;
}

export interface OrganizationArchetypeDef {
  id: string;
  name: string;
  category: FactionCategory;
  defaultAllegiance: FactionAllegiance;
  defaultExpansionScope: FactionExpansionScope;
  defaultScale?: DowntimeScale;
  defaultAlignment: Alignment;
  icon: string;
  description: string;
  startingPackageId: string;
  /** Original name patterns, e.g. "{prefix} {suffix}" or "{name} Combine". */
  namePatterns?: readonly string[];
}
```

- The catalog owns the shared sci-fi/generic set of archetypes.
- Existing `FACTIONS_CATALOG` entries become archetype ids with aliases for old type names.
- Existing `PF_ORGANIZATIONS_CATALOG` entries become starting packages, not archetypes.
- `OrganizationStartingPackage` is resolved against the existing team/building catalogs and
  `PF_BUILDINGS_CATALOG`; no second facility model is introduced.

### 3.2 Setting-pack extension

Extend `SettingPack` in `src/data/settings/types.ts` with an optional organization block:

```ts
export interface SettingOrganizationConfig {
  /** Add setting-native archetypes or override shared definitions. */
  archetypes?: Record<string, Partial<OrganizationArchetypeDef> & { hidden?: boolean }>;
  /** Replace or extend starting packages. */
  packages?: Record<string, Partial<OrganizationStartingPackage>>;
  /** Override archetype defaults without touching mechanics. */
  defaults?: Partial<Record<string, Partial<Pick<
    OrganizationArchetypeDef,
    "category" | "defaultAllegiance" | "defaultExpansionScope" | "defaultScale" | "icon"
  >>>>;
  /** Optional extra name patterns per archetype id. */
  namePatterns?: Record<string, readonly string[]>;
}
```

Add `organizations?: SettingOrganizationConfig` to `SettingPack`.

Resolution lives beside `resolveTerms()` in `src/data/settings/index.ts`:

- `resolveOrganizationArchetypes(settingId?)` merges core catalog + pack additions/overrides, filters
  `hidden`, and applies vocabulary labels.
- `resolveOrganizationArchetype(id, settingId?)` resolves one id with legacy aliases.
- `resolveOrganizationPackage(id, settingId?)` resolves a starting package with pack overrides.
- Labels continue through `Vocabulary.organizations` / `factionArchetypes` / `factionCategories`;
  pack config supplies membership, defaults and packages.

### 3.3 Name patterns and icons

- Archetype icons come from the resolved archetype, with a pack override.
- Sector/System creation uses pack `namePatterns` when the name field is blank; user-entered names
  are never overwritten.
- Patterns are simple token templates (`{prefix}`, `{suffix}`, `{name}`, `{category}`), not a
  second name generator.

---

## 4. Core archetypes

Keep the current ten and add the high-value sci-fi concepts:

| Archetype | Category | Default allegiance | Notes |
|---|---|---|---|
| `megacorp` | commercial | chartered | Conglomerate / combine / corporate arcology |
| `trade_league` | commercial | autonomous | Merchant guild, shipping consortium, cartel |
| `research_institute` | adventuring | autonomous | University, think tank, survey corps |
| `intelligence_agency` | political | state_arm | Secret police, espionage network |
| `labor_combine` | political | autonomous | Union, cooperative, workers' combine |
| `media_network` | political | autonomous | Broadcaster, propaganda ministry, news combine |
| `colonial_company` | commercial | chartered | Colonization/terraform/frontier company |
| `ai_collective` | adventuring | autonomous | Machine intelligence, robot guild, transhumanist faction |
| `xeno_order` | religious | autonomous | Uplift society, xenorelations order, exploration cult |
| `ai_order` | religious | autonomous | Machine cult, data-shrine order |

Existing archetypes stay: `merchant_consortium`, `adventurer_guild`, `arcane_college`,
`ranger_wardens`, `holy_order`, `heretical_cult`, `shadow_syndicate`, `noble_league`,
`mercenary_company`, `dread_host`.

Starting packages are separate. For example:

- `megacorp` → corporate office/arcology package: bureaucrats, drivers, security, office and
  conference rooms.
- `mercenary_company` / `dread_host` → existing mercenary company package.
- `holy_order` / `heretical_cult` → existing cult/shrine package.
- `ai_collective` → cabal/engineer package with data archive and power rooms.
- `trade_league` → caravan/ship crew package with storefront and warehouse rooms.

Package contents use existing team and room ids, so scale, vocabulary and downtime rules keep
working.

---

## 5. Setting reskins

Packs should be table-driven. Illustrative targets:

| Setting | Megacorp | Martial | Underworld | Religious | Political |
|---|---|---|---|---|---|
| Astral Trek | Commercial Combine / Trade Authority | Starfleet Task Group | Orion-style Syndicate | Order of Seekers | Federation Mission |
| Astral Imperium | Chartist Combine / Rogue Trader Dynasty | Imperial Guard / Battlefleet | Underworld Cartel | Ministorum Order | Governor's Court / Administratum |
| Grimdark | Forge Combine / Noble House | Warband / Fleet | Smuggler Ring | Cult / Preacher Order | Noble Court |
| Verse | Alliance Conglomerate / Independents Guild | Alliance Fleet | Reaver Syndicate | Shepherd Order | Parliamentary Mission |
| Near Future | Megacorporation | Private Military Company | Cartel | Megachurch | Political Party / Agency |
| Sword & Planet | Merchant-Prince House | Sky Fleet | Slave Ring | Sun Order | Dynasty |
| Fantasy | Merchant Guild / Banking House | Mercenary Company | Thieves' Guild | Temple / Cult | Noble Court |

Each pack can also:

- mark an archetype hidden (for example fantasy can hide `ai_collective`);
- add a setting-native archetype;
- change the starting package, icon, default allegiance/scope and name patterns.

---

## 6. UI changes

### 6.1 Sector creation

The inline **+ Create** row resolves `resolveOrganizationArchetypes(setting)` instead of
`getAllFactionArchetypes()`.

- Group options by resolved category label.
- Show the resolved archetype label and description.
- Read the default scale from the archetype if present.
- Seed the chosen starting package when the `Faction` is created.
- Name falls back to `namePatterns` when blank.

### 6.2 System creation

The System Organizations **+ Create** row uses the same resolved archetype list. The existing PF
template selector becomes a **Starting package** selector:

- archetype comes from the shared catalog;
- package defaults to `archetype.startingPackageId`;
- the user may choose another resolved package;
- "Custom organization" remains a blank package.

Creating a System organization still creates/links its Sector `Faction`; the scale is the System
default (`10×`) unless the archetype overrides it.

### 6.3 Tables and editors

- Both overview tables continue using the shared `organizationOverviewColumns` and
  `renderOrganizationOverviewRow`; only labels change through the vocabulary.
- Category labels, archetype labels, team/building/room names and icons resolve through the active
  setting.
- Manage Organization dialog remains identical across Sector and System.

---

## 7. Compatibility and migration

- No save schema change is required for existing organizations:
  - Sector `Faction.type` remains an archetype id; legacy aliases resolve to the new catalog.
  - System `templateId` remains a starting-package id; legacy PF organization ids resolve.
- Existing saved labels remain readable; vocabulary is applied at display/creation time.
- Existing organization names, teams, buildings, rooms and capitals are not regenerated.
- If a pack hides or removes an archetype, existing organizations using that id still render with
  a fallback label and keep working.
- New settings default to the shared sci-fi catalog; `fantasy` uses the generic catalog plus its
  vocabulary.

---

## 8. Phases

### Phase 1 — Catalog and resolution — **delivered**

- `src/data/organizations.ts` defines the shared archetypes (legacy ten plus MegaCorp, Trade League,
  Research Institute, Intelligence Agency, Labor Combine, Media Network, Colonial Company,
  AI Collective, Xeno Order and Machine Order) and starting packages.
- `src/types/organizations.ts` defines `OrganizationArchetypeDef`, `OrganizationStartingPackage`,
  `OrganizationArchetypeOverride` and `SettingOrganizationConfig`.
- `SettingPack.organizations` accepts archetype overrides/hidden entries, defaults, name patterns and
  package overrides.
- `src/data/settings/index.ts` exposes `resolveOrganizationArchetypes()`,
  `resolveOrganizationArchetype()`, `resolveOrganizationPackages()` and
  `resolveOrganizationPackage()`.
- Legacy `FACTIONS_CATALOG` types and `PF_ORGANIZATIONS_CATALOG` ids resolve through aliases; PF
  organizations become starting packages rather than archetypes.
- Tests cover catalog membership, package reference integrity, vocabulary labels, overrides,
  hidden entries and legacy aliases.

### Phase 2 — Core archetypes and setting packs — **delivered**

- New sci-fi archetypes and MegaCorp carry icons, scopes, default scales and name patterns.
- Starting packages are defined from the existing team/building/room catalogs.
- Every shipped setting now supplies `SettingPack.organizations` overrides:
  - labels and package names for Trek, Imperium, Grimdark, Verse, Near Future and Sword & Planet;
  - pack-native additions (`rogue_trader` in Astral Imperium, `forge_cult` in Grimdark);
  - pack defaults and name-pattern overrides;
  - the new sci-fi archetypes hidden in Fantasy.
- Tests validate resolved archetype ids, package reference integrity and hidden entries for every
  shipped setting, plus pack labels, additions and defaults.

### Phase 3 — Creation and seeding — **delivered**

- Sector creation resolves archetypes through the active setting, seeds the archetype's starting
  package (teams, building and rooms, capital) and falls back to pack name patterns when the name
  is blank.
- System creation uses the same resolved archetype catalog plus a starting-package selector; the
  selected archetype updates the default package, and package personnel/facilities are seeded into
  the system slice.
- System organizations record their `archetypeId`; conversion to the linked Sector `Faction`
  carries the same archetype/defaults.
- Custom organizations remain available (blank archetype/package).
- Creation routes Sector Factions through the active/parked Sector pack while in system view.
- Tests cover Sector package seeding/name fallback and System archetype/package seeding, including
  linked Sector faction creation and legacy aliases.

### Phase 4 — UI vocabulary and polish — **delivered**

- Both overview tables render through the shared row markup with setting-resolved category labels
  and archetype icons/tooltips; category options keep the current category selectable even when a
  setting hides every archetype.
- Sector and System add forms group resolved archetypes by setting category labels, show resolved
  icons and descriptions, and display a setting note with the visible archetype count or an
  empty-catalog custom-organization hint. Category filters use the same resolved lists.
- Manage Organization shows resolved category and archetype badges (including fallback labels/icons
  for existing organizations whose archetype is hidden), resolves team/building/room/manager/capital
  and scale vocabulary through the active setting, and receives the System setting when opened from
  a system organization.
- Added `resolveOrganizationArchetypeDisplay()` for existing hidden archetypes and
  `resolveOrganizationCategories()` for ordered visible-category lists.
- Regression tests cover shared column markup, setting labels, archetype icon fallback, hidden
  archetype display, empty catalogs, setting notes, Manage Organization vocabulary, and System
  inline editing.

### Phase 5 — Documentation and calibration — **delivered**

- Updated [Factions](../wiki/Factions.md), [Economy](../wiki/Economy.md),
  [setting-content.md](setting-content.md) and [data-model.md](../architecture/data-model.md) with
  the shared archetype catalog, starting packages, setting overrides, System slices and UI behavior.
- Checked every shipped setting's archetype packages through the Pathfinder 1e downtime engine.
  Legacy PF organizations output 2.8–8.9 Take-10 gp per scale; all resolved packages now output
  2.5–9.0 gp per scale with positive headcount and at least one active facility.
- Adjusted two outlier rosters without touching global rules:
  - `research_institute` now uses a university subset (classrooms, archive, scriptorium, offices
    and observation dome) instead of the full academy template.
  - `colonial_company` now uses a waterfront outpost subset (dock, storage, office and
    workstation) instead of the full waterfront template.
- Added `src/model/political/organization-packages.test.ts` to pin the calibration band across
  every shipped setting, the adjusted rosters, package instantiation and capital pools.
- Full suite, `tsc` and `biome` pass.

---

## 9. Out of scope

- New org mechanics (subsidiaries, shareholder councils, corporate charters as a separate rule).
- A second organization data model; the single `Faction` model stays.
- Replacing Pathfinder teams, buildings or rooms with a new sci-fi facility system.
- Per-setting engine forks or new economy modes.
- Changing the System slice/split allocation model.

---

## 10. Exit criteria

1. Sector and System create dialogs offer the same resolved archetype catalog for the active
   setting.
2. MegaCorp and the new sci-fi archetypes are available and have valid starting packages.
3. Every shipped setting resolves its labels, icons, defaults and hidden entries without changing
   rules or save shape.
4. Existing organizations and old saves load unchanged with fallback labels.
5. Both levels continue to use the exact same organization table and Manage Organization dialog.
6. Full test suite, `tsc` and `biome` pass.
