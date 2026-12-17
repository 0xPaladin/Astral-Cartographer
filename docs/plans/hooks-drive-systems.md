# Plan — Hooks & Tags Drive Systems: structures, developments and organizations from Reason and World Tags

**Created:** 2026-12-16. **Status:** Implemented — Phases 1–5 complete (profiles, composer, context plumbing, driven structures/developments/organizations + tombstones, and live Reason/Tag regeneration).

**Companions:** [system-hooks.md](system-hooks.md) (the 79-hook Reason layer), [world-tags.md](world-tags.md) (the 114-tag trope layer), [organization-settings.md](organization-settings.md) (the shared setting-driven organization archetypes), [system-developments.md](system-developments.md), [system-non-planetoids.md](system-non-planetoids.md).

---

## 1. Goal

Today a system's **hook** (its **Reason** — `forge-world`, `fleet-anchorage`, `holy-world`, `pirate-port`, etc.) and its two **world tags** (`trade-hub`, `alien-ruins`, `prison-planet`, `psychic-academy`, etc.) stay on the sector chart. Once the GM enters that system, all three interior layers still fall back to generic defaults:

| Interior layer | Today | With hook + tag seeding |
|---|---|---|
| **Structures** (`SystemStructure[]`) | Empty (`[]`) unless the user manually builds and locks one. | The hook seeds the primary station(s) (shipyards, citadels, trade hubs, mining rigs, research platforms, waystations, derelicts/ruins), and station-bearing world tags can add or upgrade stations up to a tight cap. |
| **Developments** (`SystemDevelopment[]`) | Adopts legacy `burg` flags, else drops one generic `habitatCluster` / `researchOutpost` / `mine`. | Places hook developments first, then additive tag developments on matching anchors (regions, belts, stations, orbits) alongside legacy flags. |
| **Organizations** (`SystemDowntimeState`) | Every system gets the same hardcoded `[artisans_guild, mercenary_company, thieves_guild]` (+ `cabal` in verse/grimdark/shattered). | The hook seeds the core institutional organization(s), and both world tags add trope-specific organizations from the setting-resolved `CORE_ORGANIZATION_ARCHETYPES` catalog across regions, stations, and belts. |

The **hook** defines the system's backbone (why it exists); the **two world tags** add local texture, complications, and secondary institutions on top — while preserving every user-locked structure, development, organization, and tombstoned removal, and **rebuilding unlocked entries immediately whenever Reason or Tags change**.

---

## 2. Locked decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Two profile tables (`src/data/hook-profiles.ts`, `src/data/tag-profiles.ts`), 100% coverage.** Every id in `SYSTEM_HOOK_IDS` (79 hooks) and `WORLD_TAG_IDS` (114 tags) maps to a typed `SystemSeedProfile`, combined by one pure composer (`composeSystemSeed`). | One unified pipeline drives all three layers; content tests guarantee no hook or tag is omitted or references invalid catalog keys. |
| 2 | **Hook leads; tags are additive and budgeted.** Composition applies `[hook, tag1, tag2]` with deduplication and hard per-system caps (≤ 3 structures, ≤ 5 developments, ≤ 4 primary organizations). Tags add variety or upgrade a matching station's tier, never duplicate or erase the hook. | Prevents bloated systems when a hook and two tags overlap (e.g. `fleet-anchorage` + `major-spaceyard`). |
| 3 | **Additive and lock-preserving, never destructive.** Generated entries are marked `lock: false` (and `source: "generated"` for developments); user-authored or locked entries (`lock: true`) and explicit removals (`removed: true`) always win. | GM edits never vanish when a hook or tag rolls or a system rehydrates. |
| 4 | **Stations first; megastructures (`orbital`, `ringworld`, `dyson`) stay rare/authored.** Hooks and tags generate `kind: "station"` entries (with `status`: `active`, `construction`, `derelict`, or `ruin`). | Keeps megastructures special and prevents Dyson/Ringworld inflation across ordinary sectors. |
| 5 | **Use the unified setting-driven catalogs.** Structures use `STATION_ROLES` / `STATION_TIERS` / `STRUCTURE_STATUSES`; organizations use `CORE_ORGANIZATION_ARCHETYPES` + `CORE_ORGANIZATION_PACKAGES` (`src/data/organizations.ts`) resolved via `resolveOrganizationArchetype` / `resolveOrganizationPackage` (`src/data/settings/index.ts`) and instantiated with `createPackageTeams` / `createPackageBuildings` (`src/model/political/organization-packages.ts`); developments expand by only ~6 focused templates where gaps exist. | Aligns with shipped `organization-settings` so sci-fi archetypes (`megacorp`, `trade_league`, `research_institute`, `intelligence_agency`, `labor_combine`, `media_network`, `colonial_company`, `ai_collective`, `xeno_order`, `ai_order`) and setting packs reskin generated orgs automatically. |
| 6 | **Void-aware (`habitable`) anchor fallbacks.** Non-habitable systems (`habitable === false`) have no habitable planetary regions; region/cradle placements fall back to stations, belts, or body-orbit nodes. | Aligns with void-share scaling so airless systems still materialize believable stations, mines, and orbital orgs. |
| 7 | **Standalone and Sol-preset systems stay untouched.** Hook + tag driving activates only when sector context (`systemHook` or `worldTags`) is present (never `isSolPreset`). | Preserves existing standalone/Sol generation behavior and test invariants. |
| 8 | **Changing either Reason or Tags immediately updates what is generated.** `Burgs.setSystemHook` / `rollSystemHook` and `Burgs.setWorldTags` / `rollWorldTags` trigger `astralShell.refreshSectorSystemSeeds(burgId)`, rebuilding unlocked structures, developments, organizations, and dependent society/routes/characters on any active or parked `SystemModel` while keeping `lock: true` and `removed: true` edits. | Guarantees the system's interior never drifts out of sync with its Reason or Tags. |
| 9 | **Deterministic seeding and source-keyed IDs.** Generated IDs encode their source (`hook-...` vs `tag-<tagId>-...`) and roll from `${systemSeed}/...`. | Locking one tag's station/org keeps its ID stable even if the hook or other tag changes. |

---

## 3. Current state (verified)

- **Hook and tag propagation stops at the sector:** `extractSystemOriginContext(pack, burgId)` (`src/model/system/planetary-polity.ts`) builds `SystemOriginContext` (`src/types/planetary.ts`) for `buildSystemModelForBurg` (`src/shell/shell-state.ts`). Neither `SystemOriginContext` nor `AdoptSystemOptions` (`src/bridge/system/system-model.ts`) carries `systemHook` or `worldTags` yet (though `habitable?: boolean` is already plumbed).
- **Structures (`src/model/system/system-structures.ts`, `src/bridge/system/system-model.ts`):**
  - `adoptSystem` calls `resolveStructures(options.structures, bodies, belts)` (only saved/locked entries) before `rebuildModelSociety`.
  - `generateSystemSociety`, `generateSystemRoutes`, and `generateSystemOrganizations` already consume `opts.structures` automatically when present.
  - `BaseStructure` does not yet have `removed?: boolean`, and `persistedSystemOverrides` only persists `structure.lock === true`. Tombstoning (`removed?: boolean`) is needed so deleted generated stations do not respawn.
- **Developments (`src/data/developments.ts`, `src/model/system/system-developments.ts`, `src/shell/shell-state.ts`):**
  - 17 `DevelopmentDef` templates exist (`spaceport`, `landingPier`, `bastion`, `citadel`, `shielding`, `civicCore`, `administrativeCenter`, `shrine`, `temple`, `hospital`, `drift`, `habitatCluster`, `mine`, `refinery`, `researchOutpost`, `shipyard`, `defensePlatform`).
  - `seedSystemDevelopments(rawModel, burg)` runs in `shell-state.ts` only when `!saved?.options.developments`. If even one development is locked (`saved.options.developments` is non-empty), `seedSystemDevelopments` is skipped entirely rather than merging unlocked seeds with locked ones.
  - `persistedSystemOverrides` filters `development.lock && !development.removed`, so `removed: true` tombstones on unlocked generated developments would be dropped unless persisted.
- **Organizations (`src/data/organizations.ts`, `src/data/settings/index.ts`, `src/model/political/organization-packages.ts`, `src/model/system/system-organizations.ts`):**
  - `CORE_ORGANIZATION_ARCHETYPES` (20 archetypes: 10 legacy + `megacorp`, `trade_league`, `research_institute`, `intelligence_agency`, `labor_combine`, `media_network`, `colonial_company`, `ai_collective`, `xeno_order`, `ai_order`) and `CORE_ORGANIZATION_PACKAGES` (14 PF packages + 10 sci-fi packages) are now the shared organization catalog across Sector and System, resolved through `resolveOrganizationArchetype` and `resolveOrganizationPackage` and instantiated via `createPackageTeams` / `createPackageBuildings`.
  - `generateSystemOrganizations` in `system-organizations.ts` still seeds a hardcoded `[artisans_guild, mercenary_company, thieves_guild, cabal]` list instead of reading `resolveOrganizationArchetype` / `resolveOrganizationPackage` or the system's hook/tags.
  - `adoptSystem` already merges `lockedOnly` overrides (`o.lock || o.removed`) over `generatedOrgs` via `mergeById`, and `reconcileSectorOrgsForSystem` overlays sector faction HQs/outposts separately.

---

## 4. Design

### 4.1 Shared profile schema — `src/data/hook-profiles.ts` & `src/data/tag-profiles.ts`

Both hooks (`SYSTEM_HOOK_IDS`, 79) and world tags (`WORLD_TAG_IDS`, 114) use the same `SystemSeedProfile` shape (tags may omit structures or developments when a trope is purely social/organizational):

```ts
export interface SeedStructureSpec {
  role: StationRole; // "shipyard" | "citadel" | "trade_hub" | "habitat" | "mining" | "research" | "waystation"
  anchor: "belt" | "homeworld_low" | "homeworld_high" | "homeworld_lagrange" | "outer_body" | "star";
  status?: StructureStatus; // default "active"; e.g. "derelict" | "ruin" | "construction"
  minTier?: StationTier; // scaled up by core/population
  nameHint?: string; // e.g. "Anchorage Yards", "Customs Waystation", "Quarantine Ring"
}

export interface SeedDevelopmentSpec {
  defId: string; // key in DEVELOPMENTS_BY_ID
  anchor: "region" | "belt" | "structure" | "body_orbit" | "star";
  name?: string; // optional hook/tag-flavored display name on the placed instance
  status?: DevelopmentStatus; // default "active"; e.g. "construction" | "ruin"
}

export interface SeedOrgSpec {
  archetypeId: string; // key in CORE_ORGANIZATION_ARCHETYPES
  packageId?: string; // optional override in CORE_ORGANIZATION_PACKAGES (defaults to archetype.startingPackageId)
  allegiance?: FactionAllegiance; // optional override (defaults to archetype.defaultAllegiance)
  anchor: "cradle" | "secondary" | "station" | "belt";
  managerId?: string; // optional key in PF_MANAGERS_CATALOG
  branch?: {
    archetypeId: string;
    packageId?: string; // e.g. "caravan_crew", "ship_crew", "bounty_hunters"
    vehicleTemplateId?: string;
    anchor: "cradle" | "secondary" | "station" | "belt";
  };
}

export interface SystemSeedProfile {
  structures: readonly SeedStructureSpec[]; // hooks: 0–2; tags: 0–1
  developments: readonly SeedDevelopmentSpec[]; // hooks: 1–3; tags: 0–2
  orgs: readonly SeedOrgSpec[]; // hooks: 1–2; tags: 0–1
}
```

### 4.2 Mapping across the 10 hook groups

| Hook group | Typical structures (`StationRole` + status) | Typical developments (`DevelopmentDef`) | Typical organizations (`CORE_ORGANIZATION_ARCHETYPES` + package overrides) |
|---|---|---|---|
| **production** (`forge-world`, `agriworld`, `mining-concern`, `fuel-skimming`, `refinery-world`, `shipbreakers`, `deep-vein`, `vintner-world`, `major-exporter`) | `mining` on belt (`mining-concern`, `deep-vein`, `fuel-skimming`); `shipyard` (`derelict` salvage yard for `shipbreakers`); `trade_hub` (`major-exporter`). | `refinery`, `mine`, `agricomplex` (`agriworld`, `vintner-world`), `shipyard` (`shipbreakers`), `spaceport`. | `labor_combine` (`forge-world`, `mining-concern`), `colonial_company` (`deep-vein`, `agriworld`), `merchant_consortium` (`major-exporter`, `vintner-world`) + `caravan_crew` / `ship_crew` branch. |
| **trade** (`trade-junction`, `way-station`, `free-port`, `shadow-port`, `toll-gate`, `exchange-house`, `bonded-depot`, `beast-market`) | `trade_hub` (`trade-junction`, `bonded-depot`, `exchange-house`); `waystation` (`way-station`, `toll-gate`, `free-port`). | `spaceport`, `civicCore`, `archive` (`exchange-house`), `defensePlatform` (`toll-gate`), `drift` (`shadow-port`). | `trade_league` (`trade-junction`, `way-station`, `bonded-depot`, `toll-gate`), `merchant_consortium` (`exchange-house` with `bank`, `beast-market`), `shadow_syndicate` (`shadow-port`, `free-port`). |
| **military** (`fleet-anchorage`, `shipyard-world`, `fortress-world`, `listening-post`, `penal-legion`, `munitions-depot`, `proving-grounds`, `blockade-point`, `picket-station`) | `shipyard` (`fleet-anchorage`, `shipyard-world`); `citadel` (`fortress-world`, `blockade-point`, `munitions-depot`); `research` (`listening-post`, `proving-grounds`); `waystation` (`picket-station`). | `shipyard`, `bastion`, `citadel`, `defensePlatform`, `shielding`, `detentionComplex` (`penal-legion`). | `mercenary_company` (`fleet-anchorage`, `fortress-world`, `penal-legion`, `proving-grounds`), `intelligence_agency` (`listening-post`), `labor_combine` (`shipyard-world`, `munitions-depot`) + `ship_crew` / `bounty_hunters` branch. |
| **governance** (`bureau-world`, `treaty-port`, `neutral-ground`, `exiles-seat`, `prison-world`, `quarantine-station`, `vassal-court`) | `trade_hub` (`treaty-port`, `neutral-ground`); `citadel` (`prison-world` orbital pen); `waystation` (`quarantine-station` cordon gate). | `administrativeCenter` (`bureau-world`, `vassal-court`), `civicCore` (`treaty-port`, `neutral-ground`), `detentionComplex` (`prison-world`), `hospital` (`quarantine-station`). | `noble_league` (`bureau-world`, `vassal-court`, `exiles-seat`), `trade_league` (`treaty-port`), `intelligence_agency` (`neutral-ground`), `adventurer_guild` / `bounty_hunters` (`prison-world`), `research_institute` (`quarantine-station` with `hospital`). |
| **faith** (`holy-world`, `pilgrim-destination`, `monastery-retreat`, `schism-site`, `tomb-world`, `oracles-seat`, `mission-frontier`) | `waystation` (`pilgrim-destination`); `habitat` (`monastery-retreat` cloister). | `temple` (`holy-world`), `shrine` (`pilgrim-destination`, `mission-frontier`), `habitatCluster` (cloister), `ruinSite` (`tomb-world`, `schism-site`). | `holy_order` (`holy-world`, `pilgrim-destination`, `monastery-retreat`, `mission-frontier`), `heretical_cult` (`schism-site`, `oracles-seat`), `xeno_order` / `arcane_college` (`tomb-world`). |
| **knowledge** (`university-world`, `research-station`, `data-archive`, `deep-sky-observatory`, `plague-college`, `conservatory`, `navigators-guild`) | `research` (`research-station`, `deep-sky-observatory`, `data-archive`); `waystation` (`navigators-guild`). | `academy` (`university-world`, `conservatory`), `archive` (`data-archive`), `observatory` (`deep-sky-observatory`), `hospital` (`plague-college`), `researchOutpost`. | `research_institute` (`university-world`, `research-station`, `deep-sky-observatory`, `plague-college`), `ai_order` (`data-archive`), `trade_league` / `ship_crew` (`navigators-guild`), `adventurer_guild` / `theater_company` (`conservatory`). |
| **heritage** (`precursor-ruins`, `first-contact-site`, `fallen-capital`, `memorial-field`, `museum-world`, `birthplace-of-a-hero`, `cradle-of-the-folk`, `working-dig`) | `research` (`working-dig`); `habitat` (`ruin` for `fallen-capital` / `precursor-ruins`; `derelict` on belt for `memorial-field`). | `ruinSite` (`precursor-ruins`, `fallen-capital`, `working-dig`), `archive` (`museum-world`), `shrine` (`birthplace-of-a-hero`, `cradle-of-the-folk`, `memorial-field`). | `xeno_order` (`first-contact-site`, `precursor-ruins`), `research_institute` (`working-dig`, `museum-world`), `adventurer_guild` (`fallen-capital`, `memorial-field`), `noble_league` (`birthplace-of-a-hero`, `cradle-of-the-folk`). |
| **society** (`variant-heartland`, `refuge-world`, `utopian-commune`, `nomad-rendezvous`, `diaspora-hub`, `festival-world`, `fashion-capital`, `sporting-circuit`, `broadcast-hub`, `company-town`) | `habitat` (`utopian-commune`, `refuge-world`, `company-town`); `waystation` (`nomad-rendezvous`, `diaspora-hub`); `trade_hub` (`festival-world`, `fashion-capital`). | `habitatCluster`, `drift` (`refuge-world`), `civicCore` (`festival-world`, `sporting-circuit`, `broadcast-hub`), `refinery` (`company-town`). | `megacorp` (`company-town`), `media_network` (`broadcast-hub`, `fashion-capital`, `festival-world`), `adventurer_guild` / `fight_club` (`sporting-circuit`), `trade_league` / `vagabonds` (`nomad-rendezvous`, `diaspora-hub`, `refuge-world`), `ranger_wardens` (`variant-heartland`, `utopian-commune`). |
| **environment** (`garden-world`, `resort-world`, `wild-frontier`, `phenomenon-tourism`, `terraforming-project`, `doomed-world`, `dark-reserve`) | `research` (`dark-reserve`, `terraforming-project` `construction`); `waystation` (`phenomenon-tourism`, `resort-world`). | `agricomplex` (`garden-world`), `observatory` (`phenomenon-tourism`), `habitatCluster` (`construction` for `terraforming-project`), `defensePlatform` (`dark-reserve`). | `colonial_company` (`terraforming-project`), `ranger_wardens` (`wild-frontier`, `garden-world`, `dark-reserve`), `noble_league` (`resort-world`), `research_institute` (`phenomenon-tourism`), `adventurer_guild` / `vagabonds` (`doomed-world`). |
| **shadow** (`pirate-port`, `black-bazaar`, `cult-stronghold`, `secret-prison`, `forbidden-lab`, `mercenary-hall`, `salvage-claim`) | `waystation` on belt (`pirate-port`, `salvage-claim` + `derelict`); `research` (`forbidden-lab`); `citadel` (`secret-prison`). | `drift` (`pirate-port`, `black-bazaar`), `mine` / `shipyard` (`salvage-claim`), `detentionComplex` (`secret-prison`), `researchOutpost` (`forbidden-lab`), `bastion` (`cult-stronghold`, `mercenary-hall`). | `shadow_syndicate` (`pirate-port`, `black-bazaar`, `salvage-claim`), `heretical_cult` (`cult-stronghold`), `intelligence_agency` (`secret-prison`), `ai_collective` / `arcane_college` (`forbidden-lab`), `mercenary_company` (`mercenary-hall`). |

### 4.3 Mapping across the 6 world-tag groups (114 tags)

Tags contribute **additive flavor** on top of the hook: station-bearing tags add or upgrade a station, site tags add a distinct development on a secondary region/body/station, and cultural/political tags add a trope organization.

| Tag group (count) | Representative tags | Structures added (`0–1`) | Developments added (`0–2`) | Organizations added (`0–1`) |
|---|---|---|---|---|
| **economy** (15) | `major-spaceyard`, `trade-hub`, `banking-house`, `heavy-mining`, `heavy-industry`, `gold-rush`, `great-work`, `mercenaries`, `post-scarcity`, `tourist-attraction`, `taboo-treasure` | `shipyard` (`major-spaceyard`), `trade_hub` (`trade-hub`, `banking-house`), `mining` (`heavy-mining`, `gold-rush`), `citadel` (`construction` for `great-work`). | `shipyard`, `spaceport`, `mine`, `refinery`, `civicCore`, `archive` (`banking-house`), `bastion` (`mercenaries`). | `megacorp` / `trade_league` (`banking-house`, `trade-hub`), `labor_combine` (`heavy-industry`, `heavy-mining`), `colonial_company` (`gold-rush`, `outpost-world`), `mercenary_company` (`mercenaries`), `shadow_syndicate` (`taboo-treasure`). |
| **politics** (28) | `battleground`, `civil-war`, `cold-war`, `police-state`, `prison-planet`, `quarantined-world`, `theocracy`, `holy-war`, `megacorps`, `secret-masters`, `hidden-contact`, `revolutionaries`, `warlords`, `regional-hegemon`, `imperial-remnant`, `out-of-contact` | `waystation` (`quarantined-world`), `citadel` (`regional-hegemon`, `imperial-remnant` `ruin`), `habitat` (`prison-planet`). | `detentionComplex` (`prison-planet`, `police-state`), `temple` (`theocracy`), `bastion` (`battleground`, `warlords`), `hospital` (`quarantined-world`), `administrativeCenter` (`mandarinate`, `megacorps`). | `megacorp` (`megacorps`), `intelligence_agency` (`police-state`, `secret-masters`, `hidden-contact`, `cold-war`), `adventurer_guild` / `bounty_hunters` (`prison-planet`), `holy_order` (`theocracy`, `holy-war`), `dread_host` (`warlords`, `battleground`), `noble_league` (`mandarinate`, `regional-hegemon`, `imperial-remnant`). |
| **mystery** (12) | `abandoned-colony`, `alien-ruins`, `cyclical-doom`, `doomed-world`, `tech-wardens`, `knowledge-archive`, `relic-cultists`, `psychic-academy`, `psychic-fear`, `psychic-worship` | `habitat` (`ruin` for `abandoned-colony`), `research` (`tech-wardens`, `psychic-academy`). | `ruinSite` (`alien-ruins`, `abandoned-colony`, `relic-cultists`), `archive` (`knowledge-archive`), `academy` (`psychic-academy`), `observatory` (`cyclical-doom`). | `research_institute` (`knowledge-archive`, `psychic-academy`), `ai_order` (`tech-wardens`), `xeno_order` (`alien-ruins`, `primitive-aliens`), `heretical_cult` (`relic-cultists`, `psychic-worship`), `intelligence_agency` (`psychic-fear`), `colonial_company` (`abandoned-colony`). |
| **society** (41) | `bubble-cities`, `flying-cities`, `seagoing-cities`, `urbanized-surface`, `pilgrimage-site`, `pleasure-world`, `nomads`, `refugees`, `eugenic-cult`, `ritual-combat`, `robots`, `cyborgs`, `artistic`, `fashion`, `beastmasters`, `utopia`, `former-warriors`, `peaceful`, `violent`, … | `habitat` (`bubble-cities`, `urbanized-surface`), `waystation` (`nomads`, `pilgrimage-site`). | `habitatCluster` (`bubble-cities`, `flying-cities`, `seagoing-cities`, `utopia`), `shrine` (`pilgrimage-site`), `drift` (`refugees`, `cheap-life`), `civicCore` (`pleasure-world`, `artistic`, `fashion`), `researchOutpost` (`eugenic-cult`, `cyborgs`, `robots`). | `ai_collective` (`robots`, `cyborgs`), `media_network` (`pleasure-world`, `artistic`, `fashion`), `adventurer_guild` / `fight_club` (`ritual-combat`, `violent`), `trade_league` / `vagabonds` (`nomads`, `refugees`), `research_institute` (`eugenic-cult`), `ranger_wardens` (`beastmasters`), `mercenary_company` (`former-warriors`), `holy_order` (`pilgrimage-site`, `sectarians`). |
| **environment** (12) | `tomb-world`, `badlands-world`, `radioactive-world`, `terraform-failure`, `hostile-space`, `hostile-biosphere`, `oceanic-world`, `desert-world`, `freak-geology`, `night-world`, `seismic-instability` | `waystation` (`hostile-space`), `research` (`hostile-biosphere`, `freak-geology`). | `ruinSite` (`tomb-world`), `drift` (`badlands-world`, `radioactive-world`, `terraform-failure`), `defensePlatform` (`hostile-space`), `mine` (`freak-geology`), `agricomplex` (`oceanic-world`). | `colonial_company` (`terraform-failure`, `badlands-world`), `research_institute` (`tomb-world`, `freak-geology`), `ranger_wardens` (`hostile-biosphere`, `desert-world`), `trade_league` / `ship_crew` (`oceanic-world`, `hostile-space`). |
| **danger** (6) | `feral-world`, `forbidden-tech`, `man-eaters`, `sealed-menace`, `unbound-ai`, `zombies` | `research` (`derelict` for `unbound-ai` / `forbidden-tech`), `citadel` (`sealed-menace` containment). | `defensePlatform` (`sealed-menace`, `zombies`), `researchOutpost` (`forbidden-tech`, `unbound-ai`), `drift` (`feral-world`, `man-eaters`). | `ai_collective` (`unbound-ai`), `heretical_cult` (`forbidden-tech`), `intelligence_agency` / `bounty_hunters` (`sealed-menace`), `dread_host` / `brute_squad` (`feral-world`, `man-eaters`, `zombies`). |

### 4.4 Composition, void-aware anchors, and tier scaling

`composeSystemSeed(systemHook?: string, worldTags?: readonly string[])` runs in order `[hook, tag1, tag2]`:

1. **Structures (cap: 3 stations)**:
   - Hook specs are added first with IDs `hook-struct-1`, `hook-struct-2`.
   - For each tag spec:
     - If a station with the same `(role, status)` already exists from the hook or earlier tag, **upgrade** that existing station's `minTier` by one step (`outpost → station → citadel → arcology`, clamped) rather than spawning a duplicate station.
     - Otherwise add it with ID `tag-struct-${tagId}-1` while count < 3.
   - **Anchors & tiers**:
     - `belt` → `belts[0]` (fallback: outer body high orbit or star orbit `2.5 AU`).
     - `homeworld_low` / `homeworld_high` / `homeworld_lagrange` → `homeworldId` (fallback `bodies[0]`).
     - `outer_body` → `bodies.at(-1)`; `star` → seeded outer-zone orbit `1.5–4.5 AU`.
     - Tier scales up from `minTier` (default `station`) based on system population / core status (`outpost` on fringe outposts unless `minTier` forces `station`; `citadel`/`arcology` on populous core capitals).
2. **Developments (cap: 5 generated entries)**:
   - `adoptLegacyInstallations` runs first (`lock: false, source: "generated"`).
   - Then `[hook, tag1, tag2]` specs are placed in order:
     - Skip if `defId` already exists on the chosen anchor (or duplicates a legacy installation tag on that same anchor).
     - **Anchor spreading & void fallback**: Hook `"region"` specs target `homeworldId` primary populated region; tag `"region"` specs prefer a **secondary populated region** (or secondary habitable body if one exists, falling back to primary region). On non-habitable systems (`habitable === false` or no regions), `"region"` specs fall back to the primary station (`"structure"`) or `{ type: "body", bodyId, zone: "high" }`. `"structure"` specs prefer a hook-seeded station first, then tag-seeded stations, falling back to `body_orbit`. `"belt"` specs fall back to `body_orbit` or `star` if no belt exists.
3. **Organizations (cap: 4 primary organizations + branches)**:
   - `[hook, tag1, tag2]` org specs are merged in order, deduplicating by `archetypeId` (so hook + tag never generate twin organizations of the same archetype).
   - Each spec resolves `resolveOrganizationArchetype(spec.archetypeId, settingId)` and `resolveOrganizationPackage(spec.packageId ?? archetype.startingPackageId, settingId)` and instantiates teams/buildings via `createPackageTeams` / `createPackageBuildings`, automatically picking up setting-pack vocabulary, icons, and patterns!
   - `"station"` anchors prefer a matching/hook-seeded `SystemStructure` node; `"belt"` prefers `belts[0]`; `"cradle"` / `"secondary"` spread across `regionCandidates` and fall back to station/belt/body nodes on void (`habitable === false`) systems.
   - IDs are source-keyed (`sys-org-hook-1`, `sys-org-tag-${tagId}-1`) so locking one tag's org keeps its identity stable across hook or sibling-tag changes.

### 4.5 Persistence, locking, and live regeneration on Reason or Tag change

```text
burg.systemHook + burg.worldTags (sector)
        │
        ▼
extractSystemOriginContext() ──▶ adoptSystem(surface, opts)
                                       │
   ┌───────────────────────────────────┼───────────────────────────────────┐
   ▼                                   ▼                                   ▼
seedSystemStructures()          rebuildModelSociety()               seedSystemDevelopments()
(hook + tags; merges            └─ generateSystemOrganizations()    (legacy + hook + tags;
 lock:true & removed:true)         (hook + tags; merges              merges lock:true &
                                    lock:true & removed:true)        removed:true)
```

- **Tombstones for unlocked deletions**:
  - Add `removed?: boolean` to `BaseStructure` (`system-structures.ts`) and persist `s.lock || s.removed` in `persistedSystemOverrides` (matching `organizations` `o.lock || o.removed`).
  - Persist `d.lock || d.removed` for `developments` in `persistedSystemOverrides`, and mark unlocked generated deletions (`source === "generated"` / `id.startsWith("hook-")` / `id.startsWith("tag-")`) with `removed: true` so deleted generated items do not reappear on reopen.
  - Keep `reset` actions ("Regenerate unlocked structures/developments/organizations") clearing unlocked + tombstoned generated items so the GM can re-seed from the current Reason + Tags at any time.
- **Immediate regeneration when Reason or Tags change**:
  - Whenever `Burgs.setSystemHook`, `Burgs.rollSystemHook`, `Burgs.setWorldTags`, or `Burgs.rollWorldTags` succeeds, call `astralShell.refreshSectorSystemSeeds(burgId)`:
    - Reads the updated `systemHook` and `worldTags` from `pack.burgs[burgId]`.
    - For an **active** system (`state.activeSystemBurgId === burgId`) or a **parked** system in `systemParks`: extracts locked/tombstoned overrides (`persistedSystemOverrides` + `removed` tombstones), updates `originContext.systemHook` / `originContext.worldTags`, re-runs `adoptSystem` + `seedSystemDevelopments`, and emits the rebuilt `SystemModel` (refreshing the 2D chart, 3D orrery, and any open System tabs).
    - If the system is not currently hydrated in memory, clears any stale unlocked cached snapshot so the next `ensureSystemModel` / `enterSystemFromSector` builds directly from the new Reason and Tags.
  - All `lock: true` and `removed: true` overrides remain untouched across every Reason or Tag change.

---

## 5. Phases

| Phase | Scope | Key files | Acceptance | Size |
|---|---|---|---|---|
| **1 — Profiles, composer & context plumbing** ✅ | Added `ChartFactPack` `graph` parameter threading across `chartFacts`, `systemHookFor`, and `worldTagsFor`; added `systemHook?: string` and `worldTags?: string[]` to `SystemOriginContext` (`extractSystemOriginContext`) and `AdoptSystemOptions`. Added the 6 new `DevelopmentDef` entries in `src/data/developments.ts`, `src/data/system-seed-profiles.ts`, `src/data/hook-profiles.ts` (79 hooks), `src/data/tag-profiles.ts` (114 tags), and `composeSystemSeed()` (`src/model/system/system-seed.ts`) + cross-reference & composer tests. | `chart-facts.ts`, `system-hooks.ts`, `world-tags.ts`, `src/types/planetary.ts`, `planetary-polity.ts`, `system-model.ts`, `src/data/developments.ts`, `src/data/system-seed-profiles.ts`, `src/data/hook-profiles.ts`, `src/data/tag-profiles.ts`, `src/model/system/system-seed.ts`, tests | 79/79 hooks and 114/114 tags covered; deduplication & cap unit tests pass (46 test files, 408 tests passed). | M–L |
| **2 — Driven structures** ✅ | Added `seedSystemStructures` + `isGeneratedStructureId` (`src/model/system/system-structures.ts`), `BaseStructure.removed` tombstone field in `system-structures.ts` & `world-persistence.ts`, and `mergeById` + `structureTombstones` round-tripping in `adoptSystem` / `persistedSystemOverrides` / `removeModelStructure` (skipped when no sector hook/tags or `isSolPreset`). | `system-structures.ts`, `system-model.ts`, `world-persistence.ts`, `shell-state.ts`, `system-structures.test.ts`, `system-model.test.ts`, `shell-vessels.test.ts`, `astral-megastructures.test.ts` | `fleet-anchorage` + `major-spaceyard` yields an upgraded shipyard station (no duplicate); `abandoned-colony` adds a derelict habitat; locked/removed stations survive reopen; `Sol` untouched (96 test files, 772 tests passed). | M |
| **3 — Driven developments** ✅ | Extended `seedSystemDevelopments` (`system-developments.ts`) to merge legacy flags (`legacy-dev-*`) + hook + tag placements (`hook-dev-*`, `tag-dev-*`) with secondary-region spreading and void/beltless/station fallbacks; added `isGeneratedDevelopmentId`, `developmentTombstones` + `legacyBurg` plumbing in `adoptSystem` / `persistedSystemOverrides` / `updateModelSociety` (`system-model.ts`) and `buildSystemModelForBurg` (`shell-state.ts`). (The 6 new `DevelopmentDef` entries were added in Phase 1.) | `src/model/system/system-developments.ts`, `system-model.ts`, `shell-state.ts`, `system-developments.test.ts`, `system-model.test.ts` | `holy-world` + `alien-ruins` places both `temple` and `ruinSite` with secondary-region spreading and void fallback; locked/tombstoned developments survive reopen (11 test files, 130 tests passed). | M |
| **4 — Driven organizations** ✅ | Extended `generateSystemOrganizations` (`system-organizations.ts`) to compose hook/tag orgs via `resolveOrganizationArchetype` / `resolveOrganizationPackage` + `createPackageTeams` / `createPackageBuildings` with deterministic source-keyed ids (`sys-org-hook-*`, `sys-org-tag-*`) and void-safe anchor spreading across stations, belts, and regions while preserving legacy standalone/Sol fallback; threaded `systemHook`/`worldTags` through `rebuildModelSociety` & `updateModelOrganizations` (`system-model.ts`) and supported `lock \|\| removed` in `lockedOnly`. | `src/model/system/system-organizations.ts`, `system-model.ts`, `system-organizations.test.ts`, `system-model.test.ts` | `pirate-port` + `relic-cultists` seeds a shadow syndicate and a heretical cult on fitting nodes; setting packs reskin names/packages; `lockedOnly` and sector faction splits merge cleanly (9 test files, 127 tests passed). | M |
| **5 — Live Reason/Tag sync & docs** ✅ | Added `setBurgSeedRefreshHandler` in `burgs-generator.ts` (`setSystemHook`, `rollSystemHook`, `setWorldTags`, `rollWorldTags`), registered `AstralShellController.refreshSectorSystemSeeds(burgId)` in `shell-state.ts` to regenerate unlocked structures/developments/organizations across active, parked, and cached sector systems while preserving locked & tombstoned edits, added `defId`-scoped hook tombstone suppression in `system-developments.ts`, added integration tests (`shell-seed-sync.test.ts`), and updated `Astral-Cartographer.md`. | `burgs-generator.ts`, `shell-state.ts`, `system-developments.ts`, `shell-seed-sync.test.ts`, `Astral-Cartographer.md` | Rolling or picking either Reason or Tags immediately regenerates unlocked structures, developments, and orgs without losing locked or removed user work (12 test files, 115 tests passed). | S–M |

---

## 6. Testing

- **Profile & composer integrity:** Every id in `SYSTEM_HOOK_IDS` (79) and `WORLD_TAG_IDS` (114) has a profile; every `defId` exists in `DEVELOPMENTS_BY_ID` (and its `anchor` is in `allowedAnchors`); every `archetypeId`, `packageId`, and `managerId` resolves in `CORE_ORGANIZATION_ARCHETYPES` / `CORE_ORGANIZATION_PACKAGES` / `PF_MANAGERS_CATALOG` across every setting pack; `composeSystemSeed` enforces caps (≤ 3 structures, ≤ 5 developments, ≤ 4 primary orgs) and deduplicates overlapping hook/tag specs.
- **Structures (`system-structures.test.ts`):** Deterministic per seed + hook + tags; tag upgrade merges cleanly with matching hook station; anchor fallbacks on beltless/void systems; `lock: true` and `removed: true` survive `persistedSystemOverrides` + `adoptSystem` round-trip; `isSolPreset` and standalone systems unaffected.
- **Developments (`system-developments.test.ts`):** `seedSystemDevelopments` merges legacy flags, hook/tag developments, and locked/tombstoned entries; secondary region spreading and void (`habitable: false`) fallbacks; new `DevelopmentDef`s have valid `kingdomStructureId` links in `STRUCTURES_BY_ID`.
- **Organizations (`system-organizations.test.ts`):** Hook + tag combos resolve through `resolveOrganizationArchetype` / `resolveOrganizationPackage`, producing distinct orgs/buildings/managers without duplicate archetypes; anchors resolve to hook/tag stations/belts and fall back on void systems; `lockedOnly` overrides and `reconcileSectorOrgsForSystem` continue to merge cleanly.
- **Live sync (`shell-state` / `astral-system-editor`):** Changing or rolling `burg.systemHook` or `burg.worldTags` immediately refreshes unlocked structures, developments, and organizations on active and parked systems while preserving `lock: true` and `removed: true` edits.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| **Profile catalog drift** if hooks, tags, developments, or organization archetypes are added or renamed. | Phase 1 cross-reference test asserts 100% coverage of `SYSTEM_HOOK_IDS` and `WORLD_TAG_IDS` and validates every foreign key across setting packs. |
| **Overcrowding tiny/void systems** when hook + two tags all want assets on a 1-planet, airless, beltless system. | Hard composition caps (3 stations / 5 developments / 4 orgs), deduplication/tier-upgrade instead of duplication, and void-aware station/belt fallbacks. |
| **Contradictory hook + tag pairs** (e.g. `trade-junction` hook paired with `out-of-contact` tag). | Hook remains the primary anchor; tag entries are purely additive and deduplicated, and world-tag conflicts already forbid contradictory tag pairs. |
| **Deleting an unlocked generated item and seeing it respawn.** | Tombstone (`removed: true`) for unlocked generated structures and developments, persisted in `persistedSystemOverrides` alongside `lock: true` items. |
| **Existing `system-organizations` / `system-developments` tests expecting old defaults.** | Keep the legacy fallback when `systemHook` and `worldTags` are both absent (standalone tests omit them), and test driven behavior explicitly alongside it. |

---

## 8. Out of scope

- Sector-level economy multipliers from hooks or tags (e.g. `forge-world` modifying `burg.product` or sector trade prices).
- Generating `orbital` / `ringworld` / `dyson` megastructures automatically from hooks or tags (stays user-authored).
- Hook/tag-driven standalone character rosters beyond what `generateSystemCharacters` derives from generated organizations (all 24 PF & sci-fi org packages map to hero archetypes and historical roles in `system-characters.ts`).
- Automatically creating sector-level `pack.factions` or PF2e `burg.kingdom` settlement lots from hooks or tags.
