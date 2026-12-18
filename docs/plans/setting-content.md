# Plan — Setting Content: Packs, Vocabulary, Commodities and Dossiers

Updated: 2026-12-04. **Status: Phases A1–A2, B1–B2, C and D shipped (packs and setting option; vocabulary
core with render helpers; generic Astral Goods catalogue and the tag-driven commodity map; seeded
system dossiers; three setting packs with their own cultures, name bases, vocabulary, goods and
dossiers). Inputs:
[Astral-Cartographer.md](../wiki/Astral-Cartographer.md),
[kingdom-sheet.md](../architecture/kingdom-sheet.md),
[pathfinder-downtime.md](../architecture/pathfinder-downtime.md),
[astral-goods.md](astral-goods.md),
[astral-anomalies.md](astral-anomalies.md),
[src/data/](../../src/data/).

---

## 1. Goal

Let a GM pick a setting when creating a sector and have everything that reads as fiction follow it:
what the rules call things (skills, commodities, structures, organizations), what systems produce,
and what each star system is about. The rules engine does not change: Pathfinder kingdom and
organization sheets stay as they are, FATE stays the alternative, and ids in saves stay stable.

Three deliverables, in order:

1. a **setting-pack mechanism** with a shared sci-fi **vocabulary core**, shipped first for
   `astralTrek`;
2. a reviewed **generic Astral Goods catalogue** and a **commodity map**, so kingdom sheets work on
   a chart;
3. a **system dossier** generator, then three more setting packs.

---

## 2. Locked decisions

1. New sectors default to the `astralTrek` pack.
2. Kingdom commodities read Food / Components / Structurals / Metals / Luxuries.
3. The Stellaris-like pack is a **profile of Verse**. No proper names from any published setting:
   packs, cultures, species and name bases use original words in the register, as `AstralTrek` does
   for its source.
4. The dossier stores its text in `burg.note`; no new burg field.
5. The vocabulary also covers **culture types** and **virtues**.
6. Vocabulary tables are English-only; UI chrome stays translated.
7. Assistant-written dossiers come later.

---

## 3. Current state (verified)

- **Rules vocabulary is hard-coded and read directly.** `kingdom-sheet.ts` reads 42 catalog names,
  `settlement-editor.ts` 19, `burg-organizations-editor.ts` 28. Skills and commodities come from
  `SKILL_LABELS` / `COMMODITY_LABELS`; charters, governments, structures, teams, rooms and buildings
  through `def.name`. Charters carry Golarion text ("vs. Pitax", "ally of Restov").
- **Kingdom deposits are keyed by fantasy good names.** `kingdom-seed.ts:90` looks up
  `RAW_GOOD_COMMODITY[goodName.toLowerCase()]`: 14 fantasy names (wood, iron, coal…). The Astral
  catalogue has 36 other names, so an empire on a chart has no deposits and no Work Sites.
- **Astral Goods is one catalogue with mixed registers.** `src/data/astral-goods.ts` holds 36 goods
  condensed from *Stars Without Number: Suns of Gold* (see [astral-goods.md](astral-goods.md)).
  Most names are generic, but several belong to that source or to Verse:
  `Metawheat`, `Livestock, Gengineered`, the `Pretech` / `Postech` tiers, `Pretech Junk`,
  `Ghoul Immortality Tech`, `Matter Compiler Matrix`, `Esoteric Circuitry & VI Cores`.
  `isAstralGoodsCatalogue()` detects the catalogue by the `astronautic` / `postech` / `pretech`
  tags or the name `Metawheat`. The catalogue lives in each map's settings (`options.map.goods`),
  so a saved map always carries the names it was made with. The 8 world types and trade tables of
  the goods plan are **not implemented**.
- **Existing settings.** `astralTrek` (8 cultures, 4 name bases), `grimdark` (8, 4), `verse`
  (22, 16). `options-schema.ts` holds a `cultureSetId` enum, so a new set is a schema change.
- **Seeded prose already exists.** `astral-markers.ts` builds an anomaly legend from two hashed
  picks (a lead and a coda) and writes it into `marker.note` above an `<hr>` divider, keeping the
  original text below.
- **Virtues and values are generic.** `VIRTUES` / `VICES` are lowercase adjectives ("honest",
  "brave") and `CULTURAL_VALUES` generic nouns; the strings are stored on cultures and drive hero
  weighting, so they cannot change without moving the world. Culture type ids
  (`Generic`, `Hunting`, `Highland`, `River`, `Lake`, `Naval`, `Nomadic`) also feed generation;
  only their labels are safe to relabel.

---

## 4. Architecture

```mermaid
flowchart LR
    OPT["options.generation.setting"] --> PACK["SettingPack registry<br/>src/data/settings/"]
    CORE["core-sci-fi.ts<br/>shared vocabulary"] --> TERMS["resolveTerms(pack)"]
    PACK --> TERMS
    TERMS --> KS["Kingdom / Settlement editors"]
    TERMS --> ORG["Organizations editor"]
    TERMS --> WORLD["Culture types, virtues"]
    PACK --> GOODS["goods: catalogue renames"]
    TAGS["good tags<br/>food / mineral / structural / component / luxury"] --> COMM["commodity map"]
    PACK --> COMM
    COMM --> SEED["kingdom-seed.ts"]
```

- A setting is a string id in `options.generation.setting`, default `"fantasy"` so existing maps
  load unchanged. The shell sets `"astralTrek"` for a new sector. Recipes capture `generation`, so
  a rebuilt world keeps its setting.
- Every lookup is by **stable id** and falls back to the catalog's own name, so a missing term never
  blanks a row and no save changes shape.
- Mechanics (costs, checks, effects, ids) are never touched. Only display text moves.

```ts
interface SettingPack {
  id: string;                 // "fantasy" | "astralTrek" | "grimdark" | "verse" | …
  label: string;
  sciFi: boolean;             // only "fantasy" opts out of the shared core
  cultureSet?: string;        // what a new sector starts from; absent keeps the app default
  nameBases: string[];        // name-base ids
  vocabulary: VocabularyOverrides;          // overrides on the core, per group
  goods: Record<string, string>;            // catalogue name → this setting's name (Phase B)
  commodityFor: Record<string, Commodity>;  // lowercase good name → kingdom commodity (Phase B)
  // dossier tables join in Phase C
}
```

Shipped in A1: the registry and `resolveTerms()` in `src/data/settings/`, `options.generation.setting`
(default `"fantasy"`, the shell starts sectors on `"astralTrek"`), the Setting select in the Create
panel, and the `civSetting` threading through shell state, the world envelope and `CivOptions`.
`resolveTerms()` returns catalog defaults for `fantasy` and the core-plus-pack words for every
sci-fi setting; Grimdark already overrides the magic skill and capital to Warp.

Setting packs also carry `organizations?: SettingOrganizationConfig` for organization archetype
visibility, defaults, name patterns and starting-package overrides. The shared catalog lives in
`src/data/organizations.ts` and resolution helpers live in `src/data/settings/index.ts`; all shipped
packs provide their labels, additions and defaults, Fantasy hides the sci-fi-only archetypes, and
Sector/System creation seeds the selected archetype package. Overview tables, add forms, category
filters and Manage Organization resolve their labels/icons through the same helpers, with setting
notes and fallback labels for hidden existing archetypes. Starting packages are calibrated against
the Pathfinder 1e downtime engine (`organization-packages.test.ts`): every shipped setting's
archetype packages stay within the legacy 2.5–9.0 Take-10 gp-per-scale band, so reskins never need
global rule changes. See [organization-settings.md](organization-settings.md).

---

## 5. Phase A — Mechanism, vocabulary core, `astralTrek`

### A1. Mechanism (small) — **shipped**

- `src/data/settings/`: `types.ts`, `core-sci-fi.ts`, `fantasy.ts`, `astral-trek.ts`,
  `grimdark.ts`, `verse.ts`, `index.ts` (the registry, `getSettingPack()`, `resolveTerms()`).
- `options.generation.setting` in the options schema and defaults.
- A **Setting** select in the Sector `Create` panel beside Culture Set; choosing one sets the
  culture set and name bases.
- Recipes: nothing new to store; `generation` already carries the field.

### A2. Vocabulary core (medium, mostly table content) — **shipped**

The core ships only the **tone-specific renames**; generic names (Academy, Barracks, Guards…) keep
the catalog's word, and every helper falls back to it. Renamed in the core:

| Group | Renamed in the core |
| :--- | :--- |
| Kingdom commodities | all 5: Food, Components, Luxuries, Metals, Structurals |
| Kingdom skills | all 16 (agriculture → Agroponics, boating → Piloting, folklore → Xenolore, magic → Psionics, wilderness → Survival…) |
| Structures | all 76 (castle → Citadel, tavernDive → Cantina, temple → Sanctuary, palace → Governor's Complex, sewerSystem → Life Support, granary → Hydroponic Silo…) |
| Activities | 3 of 41 (prognostication → Forecasting, supernaturalSolution → Psionic Solution, hireAdventurers → Hire Specialists) |
| Events | 4 of 45 (undeadUprising → Servitor Uprising, goblinBacklash → Feral Backlash, monsterActivity/Hunt → Creature …) |
| Downtime capitals | all 5 (gp → Credits; magic → Psionics) |
| Teams | 2 of 22 (mage → Psion, priest → Chaplain) |
| Rooms | 1 of 52 (scriptorium → Data Archive) |
| Governments | 1 of 6 (thaumocracy → Technocracy) |
| Leadership roles | 1 of 8 (magister → Psionic Advisor) |
| Culture types | 3 of 7 (Generic → Cosmopolitan, Hunting → Frontier, Naval → Orbital) |
| Virtues | 3 display words (chaste → disciplined, temperate → measured, zealous → driven) |

- The magic capital and skill are the clearest pack delta: Psionics in the core and the Trek-like
  pack, Biotics in the Mass Effect-like pack, a Warp term in Grimdark.
- Virtues are relabelled at display time only. Adding new value words would change generation and
  waits for an engine-versioned slice.
- `src/data/settings/terms.ts` exposes the helpers (`term()`, `skillName()`, `commodityLabel()`,
  `structureName()`, `activityName()`, `eventName()`, `teamName()`, `roomName()`, `buildingName()`,
  `organizationName()`, `managerName()`, `roleName()`, `charterName()`, `governmentName()`,
  `heartlandName()`, `capitalLabel()`, `cultureTypeLabel()`, `virtueLabel()`), reading
  `options.generation.setting` with a per-setting cache.
- Wired render sites: the kingdom sheet (skills, commodities, charters, governments, heartlands,
  roles, activities, events), the settlement editor (structure options and info card), the
  organizations editor (capitals, org/team/room/building/manager templates and rows, upgrades),
  the cultures editor (type select, values display), the states editor and goods editor (culture
  types).
- Charter and government flavor text is not rendered anywhere, so the Golarion lines stay in the
  data unused; names are what the UI shows.
- Precedence: pack, then core, then the catalog name.
- Settlement structures are fully covered: all 76 ids have a core display name, and packs override
  only their own register. `src/data/settings/structure-display.ts` formats item-bonus targets such
  as `Quell Unrest (Magic)` at display time; `targetsActivity()` keeps reading the canonical string.
  Structure `effects` text is written as setting-neutral mechanics rather than naming fantasy
  structures or traditions.
- **Tests:** precedence; schema default and old-map load; a recipe carries `setting`; each editor
  renders the setting's word for astralTrek and the catalog word for fantasy; all 76 structure ids
  resolve; the info card resolves structure, skill, commodity and bonus-target names.
- **Acceptance:** pick a setting in Create, open an empire sheet and a system's organizations, and
  every label reads in that setting with the same numbers.

---

## 6. Phase B — Astral Goods review and the commodity map

### B1. Generic catalogue (small) — **shipped**

Make the catalogue setting-neutral and mark it so detection no longer depends on a source's words.

- Rename the setting-specific entries, keeping value, tags, distributions and icons. **Shipped
  names** (recipes and Living World project costs updated to match):

| Current | Shipped |
| :--- | :--- |
| Metawheat | Grain, Engineered |
| Livestock, Gengineered | Livestock, Engineered |
| Slaves | Indentured Labor |
| Pretech Junk | Relic Tech, Salvage |
| Housewares, Postech / Pretech | Housewares, Advanced / Cutting-Edge |
| Medical Supplies, Postech / Pretech | Medical Supplies, Advanced / Cutting-Edge |
| Parts, Pretech Industry | Parts, Advanced Industry |
| Small Arms, Pretech | Small Arms, Advanced |
| Postech Building Material | Composite Building Material |
| Ghoul Immortality Tech | Immortality Tech |
| Esoteric Circuitry & VI Cores | Exotic Circuitry & AI Cores |

- Tier tags `postech` / `pretech` became `advanced` / `cutting-edge`; `tl0`–`tl5` stay. Every good
  now carries an `astral` marker tag and detection reads it first (legacy tag and name checks remain
  for maps saved before this change). The `goods-slaves` icon name stays: it is the only people
  glyph in the goods set.
- Added semantic tags the commodity map reads: `structural` (Composite Building Material, Colonial
  Materials and Supplies), `component` (the five Parts and Tools goods). `luxury`, `agricultural`,
  `livestock`, `mineral`, `cultural` already existed.
- A pack may restore its own register through `goods` renames (Verse puts its immortality and VI
  names back through its pack's `goods` map, applied by `Goods.switchToAstralGoods()`) and may add
  goods in a later slice.
- Existing maps are unaffected: they carry their own catalogue, and a recipe's `settings` snapshot
  restores the goods it was built with.
- **Review point:** resolved — `Slaves` shipped as Indentured Labor.

### B2. Commodity map (small) — **shipped**

- `kingdom-seed.ts` (`commodityForGood`) resolves a deposit's commodity: the active pack's
  `commodityFor` name overrides first, then the fantasy name table (`RAW_GOOD_COMMODITY`, so fantasy
  maps resolve exactly as before), then the good's tags in `GOOD_TAG_COMMODITY` priority order
  (luxury/cultural → Luxuries, livestock/agricultural → Food, mineral → Metals, structural →
  Structurals, component → Components; commodity names work as tags). Goods matching nothing feed no
  Work Site, as today.
- **Tests:** `commodityForGood` resolves astral goods by tags and fantasy goods by name; a new
  kingdom-seed test feeds Grain/Livestock/Metals/Structurals/Components deposits through
  `Kingdom.suggest` (Work Sites and Farmland seed as before).
- **Acceptance:** found an empire on a chart and its Territory tab shows deposits and income.

---

## 7. Phase C — System dossier (medium) — **superseded**

> **Superseded 2026-12-08** by [world-tags.md](world-tags.md): the seeded dossier prose was replaced by
> two world tags per system. The dossier tables (`src/data/settings/dossier.ts`), `SettingPack.dossier`,
> `resolveDossier` and the per-pack overrides are gone; the chart-fact helpers moved to
> `src/model/story/world-tags.ts`. Kept dossiers already in `burg.note` are untouched.

One click on a star gives the GM a short readout: a paragraph, three facts and one hook that agree
with the chart.

- **Pure and seeded.** `src/model/story/dossier.ts` builds from
  `${mapSeed}/astral/dossier/${burgId}/${slot}/${salt}` with the same hashed pick as the anomaly
  legends. The in-memory reroll salt is not persisted; nothing is stored until the GM keeps it.
- **Facts, all already on the chart:** star class, population and tech band, facilities, empire,
  capital or border, species and its values, creed, anomalies in reach, deposits, lane count. A light
  **world type** (capital, trade, agrarian, industrial, mining, frontier, subject, advanced, wild)
  derived from these facts gives the prose a spine and can later back the trade tables.
- **Slots:** place, people, power, pressure, hook. `src/data/settings/dossier.ts` holds the shared
  `CORE_DOSSIER`; `resolveDossier(id)` overlays a pack's overrides, and each pack carries an empty
  `dossier: {}` until Phase D gives it words of its own.
- **Hook families from facts, not dice:** rich deposits with low stability; anomaly in reach;
  independent system beside an empire; creed at odds with the empire; low tech beside a high-tech
  neighbour; shipyard without a bastion; junction; dead-end lane; newly claimed province; border
  system; and a fallback. Specific facts win over the border, so a border system with a fleet industry
  reads as the shipyard hook rather than repeating "border".
- **Storage in `burg.note`**, following the anomaly convention: the kept dossier sits above an
  `<hr>` behind a visible Dossier heading, the GM's own note stays below, and a reroll replaces only
  the part above the divider (a kept dossier is rewritten in place; an unkept one only changes the
  draft). Notes already ride `captureAuthored`, so the dossier persists in recipes, the fingerprint
  and the chart snapshot, and the Notes editor can edit it like any note.
- **Surfaces shipped:** the inspector card (Dossier block with Reroll / Keep), the System Editor's
  Dossier section, and a hook badge in the Star Systems list. The sector briefing export remains a
  later slice.
- **Tests:** determinism; salt variation; each hook family against a fixture; keep and reroll preserve
  the note below the divider; nothing is stored before Keep; the settings registry resolves the core
  and the inspector surfaces the draft.
- **Acceptance:** click ten stars in a row and each readout names that system's own empire,
  species and pressure, with no two hooks alike in a row unless the facts say so.

---

## 8. Phase D — Three more setting packs — **shipped**

All original names. Labels were reviewed and kept.

| Pack id | Label | Source register | Culture set | Name bases | Distinct vocabulary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `verse` profile | Verse | Baroque science-fantasy (local Verse corpus) | reuses Verse's 26 | reuses Verse's 14 | Havens, the Accord, esoteric roles, faction registers |
| `astralImperium` | Astral Imperium | Traveller-like | new, 10 | `Imperium Core`, `Imperium Marches`, `Imperium Noble` | noble ranks, subsector words, warrant/charter wording |
| `astralRelay` | Astral Relay | Mass Effect-like | new, 8 | `Relay Core`, `Relay Species`, `Relay Frontier` | Biotics for the magic capital and skill, relay and citadel terms |

- Every set has a `CULTURE_SETS` entry, a culture definition block with its own habitat
  callbacks, and a place in `ASTRAL_CULTURE_SETS`, so the schema enum, the Create and Options selects,
  `isAstralMap`, the astral development regime and the Astral view all recognise it without another
  hardcoded list.
- The Verse profile follows the local `AstrumAurumPub/worldbuilding/Verse` corpus: the Celestials
  (Archilects, Archons, Elysians, Solari, Guardians, Celestial Accord), the seven Ancients, the
  independents (including Ikaryans and Shadowsteel Clans) and the thralls (Cthyre, Shoggoth) make 26
  cultures on the same 14 name bases. Its vocabulary speaks of Havens, the Accord, esoteric circuitry
  and Wardens; its goods register is immortality, VI and fabricator renames; its dossier uses
  "throne world", "garden world", "managed world", "feral world" and precursor/frontier hooks.
- Astral Imperium has 10 cultures across `IMPCO`, `IMPMR` and `IMPNB`: High Imperial, Marchwarden,
  Noble House, Naval Caste, Client World, Chartered Company, Void Born, Synthetic Retainer, Psionic
  Order and Frontier Settler. Its name-base `provinces` groups speak in subsectors, domains, marches
  and duchies; its vocabulary supplies noble ranks, warrants, charters and courtly virtues; its goods
  carry regenerative, crystal-circuitry and fabricator renames.
- Astral Relay has 8 cultures across `RLYCO`, `RLYSP` and `RLYFR`: Citadel Assembly, Relay Wardens,
  Biotic Adepts, Sentinel Legions, Luminous Communion, Ashborn Clans, Drift Fleet and Synthetic
  Consensus. Its vocabulary makes the magic capital and skill **Biotics**, and reads structures as a
  citadel, relay lighting and a conduit network; its dossier adds relay anomalies and junctions.
- `applySettingGoods` now reads each pack's own `goods` map; the packs also carry their
  `commodityFor` overrides and dossier overrides, so no setting-specific branch remains in the
  registry (Verse's old `SETTING_GOODS` table is gone).
- The six new name bases are stable five-letter ids appended after the Verse bases (`IMPCO`,
  `IMPMR`, `IMPNB`, `RLYCO`, `RLYSP`, `RLYFR`). Existing ids are untouched; the RPG Fantasy bases
  keep their ids and move to indices 71–81, which are UI references only.
- **Tests:** the name-base content rules cover all 28 bases; the culture-set tests cover the new
  set counts, allowed bases, shields and habitat callbacks; the settings tests cover each pack's
  vocabulary, goods renames and dossier words; the options schema accepts every new set id.

---

## 9. Order and sizing

| Slice | Size | Depends on |
| :--- | :--- | :--- |
| A1 mechanism | S | — |
| A2 vocabulary core + `astralTrek` | M | A1 |
| B1 generic catalogue | S | A1 |
| B2 commodity map | S | A1, B1 |
| C dossier | M | A1, B2 |
| D Verse profile | S | A2, C |
| D Astral Imperium | L | A2, C |
| D Astral Relay | L | A2, C |

---

## 10. Risks

- **Determinism.** Labels and renames do not touch generation. Anything that does (new virtues,
  new goods, culture changes) bumps `MAP_ENGINE_VERSION` in its own slice.
- **Render-site regressions.** The helper swap touches three editors; each keeps its existing tests
  and gains one label assertion per setting.
- **Strings.** New UI labels go through `t()`; vocabulary tables are content and stay English.
- **Detection drift.** The `astral` tag is the future marker; the tag and name checks stay only to
  read older maps.
- **Names.** A review pass over each pack's words for proper nouns before it merges.

---

## 11. Out of scope for now

Assistant-written dossiers; the sector briefing export; new virtue words; the world-type trade
tables; per-setting goods beyond renames.

---

## 12. Settlement structure reskin completion (2026-12-11)

- `CORE_VOCABULARY.structures` now covers all 76 Pathfinder 2e settlement structure ids. Each
  sci-fi pack adds only its own register overrides; generic names map to themselves so a new
  structure id cannot silently fall back to a fantasy name.
- `StructureDef.effects` no longer names fantasy structures, commodities or traditions. The info
  card now describes neutral mechanics, and cross-references use “this structure” or “faith
  structure” rather than Castle, Temple or Shrine.
- `src/data/settings/structure-display.ts` resolves activity and parenthetical skill names in
  item-bonus targets without changing the catalog strings that `targetsActivity()` parses.
- The settlement editor uses `structureName`, `skillName`, `commodityLabel` and the target
  formatter for options, cost, construction, item bonuses and upgrades. Kingdom results and turn
  logs record the active setting's structure name.
- Tests cover all 76 ids, invalid pack keys, banned fantasy vocabulary in Astral structure names
  and effects, formatter output, and the Astral info card.

**Development names (2026-12-17):** `Vocabulary.developments` and `developmentName()` reskin
system development templates through pack override → shared core → linked PF2e structure
(`structureName`) → catalog fallback. The core table holds only semantic mismatches such as
Spaceport, Refinery, Research Outpost and Habitat Cluster; generic names inherit the linked
structure's pack-reskinned word (Astral Trek Machine Shop / Synthetics Plant, Grimdark
Manufactorum / Corp-Rendering Vat). Authored `SystemDevelopment.name` values stay authoritative,
and the names flow through the Developments Editor, installation summaries, region/belt/structure
counts and effect contributor previews.
