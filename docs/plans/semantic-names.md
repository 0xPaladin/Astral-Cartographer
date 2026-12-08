# Plan — Semantic names and JSON name bases (FMG 1.160)

Updated: 2026-12-07. Status: **Phases 0-9 shipped.**

Source of truth: upstream `v1.160.0` (`ee4c4aeb`, 2026-11-30). The semantic-names
work is `f124e03c` (`Semantic names (#2039)`); the global naming option is
`ee4c4aeb`. This branch, `semantic-names`, is cut from `origin/main` at
`1fbc5819` (PR #12 merged).

This plan ports the whole of FMG 1.160's semantic names system and its JSON name
bases into Astral Cartographer. It supersedes [namebase-ids.md](namebase-ids.md)
and adopts upstream's slug identity; the fork's five-letter ids become
migration-only aliases.

## Why

The fork still uses the pre-1.160 model:

- one 1,930-line `src/data/name-bases.ts` with 82 bases (`id`, `name`, `i`, `min`,
  `max`, `d`, `m`, `b`, optional `groups`);
- a Markov generator in `src/model/society/names-generator.ts` that only makes
  sounds, not meanings;
- hardcoded state suffixes (`getState`) keyed by base id;
- bases saved positionally in `.map` slot 31 as `id|name|min|max|d|m|names`;
- `.txt` download/upload, edited in one flat dialog.

Upstream 1.160 replaces all of that:

- a name has a **meaning** (`birch` + `town`) and a name base **renders** it
  (`Birkton`, `Berezin`);
- bases carry `places`, `waters`, `people`, `rules`, `grammar`, `lexicon`,
  `patterns`, and are shipped one file per base under `src/data/name-bases/`;
- bases are downloaded/uploaded as `.json`; old `.txt` files still load;
- bases, names and UI are edited in a Name Editor, a Namesbases Overview and a
  four-tab Namesbase Editor;
- edited and custom bases live in `options.map.nameBases`, shipped ones are
  loaded on demand;
- burgs, states, provinces, rivers, lakes and islands store `meaning` beside
  `name`.

This is a large feature (upstream: ~77k lines changed, 62k of it base data), so
it is split into independent phases with a green gate after each one.

## Scope

**In scope**

- `src/types/names.ts`, `src/data/name-concepts.ts`, `name-patterns.ts`,
  `name-rules.ts`, and the 80 shipped upstream bases.
- `src/model/society/names/**`: notation, sound rules, corpora, catalogue,
  lexicon, meanings, appropriation, sites, toponyms, names.
- Generation wiring for burgs, states, provinces, rivers, lakes, islands, seas
  and the map name.
- Name Editor, Namesbases Overview, Namesbase Editor, Cultures/Burgs/States/
  Provinces/Rivers/Lakes/Features editor hooks.
- JSON name-base import/export, legacy `.txt` import, on-demand loading.
- `options.map.nameBases` and `options.map.names.mode`.
- `.map` migration, `meaning` persistence, JSON export.
- Docs, tests, merge notes.

**Out of scope**

- Upstream 1.161+ changes (keep the port pinned to `v1.160.0`).
- Rewriting every Astral or RPG base into a full lexicon. They start as classic
  bases with `groups`; the Verse pilot covers its roots and first children, and
  the remaining voices are Phase 9 follow-up.
- Route, marker, religion and label names with meanings: upstream 1.160 leaves
  them as proper names, and so do we.
- Renaming anything already on an old map. Loading never coins meanings.

## Current state

| Area | Fork now | Upstream 1.160 |
| --- | --- | --- |
| Bases | 82 in one TS file | 80 in `src/data/name-bases/*.ts` |
| Identity | `^[A-Z]{5}$` in `culture.base` | slug file id in `culture.base` |
| Generator | Markov only | semantic rendering, with Markov fallback |
| Base fields | `min/max/d/m/b/groups` | `length/places/waters/people/rules/grammar/lexicon/patterns/settled/caps` |
| Edited bases | `.map` slot 31 | `options.map.nameBases` |
| File format | `.txt` rows | `.json`, legacy `.txt` accepted |
| Meanings | none | `meaning` on burg/state/province/river/lake/island |
| Editors | one flat dialog | overview + four-tab editor + Name Editor |

This plan adopts the upstream column, including slug identity. The fork's extra
39 bases are 28 Astral and 11 RPG Fantasy; they become slug bases with no
lexicon and a fork-only `groups` extension.

## Decisions

### D1 — Adopt upstream slug ids

`culture.base` becomes the upstream slug (`german`, `trek-core`,
`verse-archilect`), matching 1.160. The fork's five-letter ids (`GERMA`,
`TRKCO`, ...) survive only in `LEGACY_BASE_IDS`, a one-time migration map. No
new code reads a five-letter id after Phase 7.

Consequences:

- `ASTRAL_BASE_IDS`, `POST_SCARCITY_BASES`, `ANCIENT_BIMODAL_BASES`,
  `ASTRAL_NAME_BASES`, the RPG id list and `development-generator.ts` move to
  slugs.
- `FANTASY_BASE_IDS` disappears with `getState`.
- Culture sets, tests and fixtures reference slugs.
- Old maps are migrated on load: numeric position -> parsed base -> slug;
  five-letter id -> `LEGACY_BASE_IDS`; unknown -> first base.

This deliberately reverses [namebase-ids.md](namebase-ids.md). The fork has no
released maps to protect, and the alias table below is the migration contract.

### D2 — One module per base, file name = slug

`src/data/name-bases/german.ts` exports `german`, etc., exactly as upstream.
`readNameBase(id)` uses `import.meta.glob("./*.ts")` with `./${id}.ts`.
Upstream modules are copied unchanged; fork-only bases get their slug as the
file name. `groups` stays a fork extension. No header rewrite is needed, which
keeps future upstream merges mechanical.

### D3 — Persistence follows upstream

- Edited and custom bases live in `options.map.nameBases`; a shipped base left
  untouched is stored as `{ id }` (the slug) and reloaded from its module.
- Slot 31 is read for legacy maps and written empty from now on.
- `options.map.names.mode` is `semantic | chain | pick`, default `semantic`.
- `meaning` is stored on the entity, not in a side table.
- No new `.map` slot; settings already travel as JSON.

### D4 — Content

- The 80 upstream bases replace the 43 stock ones under their upstream ids:
  `welsh`, `sindarin`, `dovahzul` and `orc` replace `CELTI`, `ELVEN`, `DRACO`
  and `ORCIS`.
- The 28 Astral bases and the 7 fork-only RPG bases are added to the 80
  upstream bases. Halfling, Infernal, Celestial and Robotic use the upstream
  `halfling`, `infernal`, `celestial` and `robotic`; Gnome is new as `gnome`;
  the fork-only RPG slugs are `fey`, `grave`, `merfolk`, `beastfolk`,
  `elemental`, `eldritch`, `tribal`.
- Stock culture sets are replaced with the 1.160 lists (new cultures, Slovan ->
  Rucian) and all sets reference slugs. Astral and RPG branches are kept.
- The Astral and RPG bases start **classic** (corpus + rules). Phase 9 adds
  semantic roots and children to the Verse first; semantic mode still works
  through coined forms for the rest.

### D5 — Engine seam

Keep `Names` as the public facade. New code lives in
`src/model/society/names/**`; `Names` delegates to `NameBases` and `Toponyms` so
the ~100 existing call sites can be migrated in small batches. The old
`Names.nameBases` array, `reindex`, `clearChains` and `updateChain` become
deprecated shims and are removed in Phase 7, once nothing writes slot 31.

### D6 — Naming order

Follow upstream's order:

1. rivers and lakes;
2. capital burgs (states are named after them);
3. states, after expansion;
4. other burgs, after their group is known (`Burgs.specify`);
5. provinces and colonies;
6. islands and seas with features;
7. the map name.

The fork's `Burgs.generate` names every burg early today; that block moves to
`specify`, and the capital-only pass is added.

## Target architecture

| Module | Responsibility |
| --- | --- |
| `src/types/names.ts` | `NameBase`, `WrittenNameBase`, `Meaning`, `Named`, `Corpus`, `SoundRule`, `Grammar`, `Template`, `Pattern`, `Token` |
| `src/data/name-concepts.ts` | 400-concept vocabulary, fit tags, weights |
| `src/data/name-patterns.ts` | ten patterns, slots, gloss, default templates |
| `src/data/name-rules.ts` | shared sound rules, nearest letters, shared lexicon |
| `src/data/name-bases/<slug>.ts` | one shipped base each |
| `src/data/name-bases/index.ts` | id list, `NAME_BASES`, `readNameBase` |
| `src/model/society/names/name-base-schema.ts` | zod schema for a JSON base |
| `src/model/society/names/notation.ts` | written form <-> data |
| `src/model/society/names/sound-rules.ts` | rule selection and application |
| `src/model/society/names/corpora.ts` | chains, cuts, familiarity |
| `src/model/society/names/name-bases.ts` | catalogue, load, inherit, edit, save |
| `src/model/society/names/lexicon.ts` | forms and templates |
| `src/model/society/names/meanings.ts` | render, gloss, read/write |
| `src/model/society/names/appropriation.ts` | respell foreign roots |
| `src/model/society/names/sites.ts` | read the map into site tags |
| `src/model/society/names/toponyms-generator.ts` | pick and coin meanings |
| `src/model/society/names/names-generator.ts` | proper names off corpora |
| `src/controllers/society/namesbase-file.ts` | JSON file format/parse/merge |
| `src/controllers/society/namesbases-overview.ts` | list, add, download, upload, restore |
| `src/controllers/society/namesbase-editor.ts` | four-tab editor |
| `src/controllers/society/name-editor.ts` | name + meaning + base preview |
| `src/controllers/society/named-places.ts` | the model map for every named place |

The fork already has `zod`, Vite `import.meta.glob`, `safeParseJSON`,
`capitalize`, `ra`, `seeded`, `log`, `t`, and the map fields the engine reads
(`cells.s`, `cells.good`, `cells.conf`, `burg.group`, `burg.port`,
`burg.citadel`, `burg.walls`, `burg.temple`, `culture.type`).

## Migration: fork id -> upstream slug

`LEGACY_BASE_IDS` is the one-time map from the old five-letter ids to the
upstream slugs. Stock and fantasy bases take their upstream file id; fork-only
bases take the slug below. It lives in `src/data/name-bases/index.ts` and is read
only by the legacy loader.

### Stock and fantasy bases (43)

| Fork id | Slug | Name |
| --- | --- | --- |
| `GERMA` | `german` | German |
| `ENGLI` | `english` | English |
| `FRENC` | `french` | French |
| `ITALI` | `italian` | Italian |
| `CASTI` | `castillian` | Castillian |
| `RUTHE` | `ruthenian` | Ruthenian |
| `NORDI` | `nordic` | Nordic |
| `GREEK` | `greek` | Greek |
| `ROMAN` | `roman` | Roman |
| `FINNI` | `finnic` | Finnic |
| `KOREA` | `korean` | Korean |
| `CHINE` | `chinese` | Chinese |
| `JAPAN` | `japanese` | Japanese |
| `PORTU` | `portuguese` | Portuguese |
| `NAHUA` | `nahuatl` | Nahuatl |
| `HUNGA` | `hungarian` | Hungarian |
| `TURKI` | `turkish` | Turkish |
| `AMAZI` | `amazigh` | Amazigh |
| `ARABI` | `arabic` | Arabic |
| `INUIT` | `inuit` | Inuit |
| `BASQU` | `basque` | Basque |
| `NIGER` | `nigerian` | Nigerian |
| `CELTI` | `welsh` | Welsh |
| `MESOP` | `mesopotamian` | Mesopotamian |
| `IRANI` | `iranian` | Iranian |
| `HAWAI` | `hawaiian` | Hawaiian |
| `KARNA` | `karnataka` | Karnataka |
| `QUECH` | `quechua` | Quechua |
| `SWAHI` | `swahili` | Swahili |
| `VIETN` | `vietnamese` | Vietnamese |
| `CANTO` | `cantonese` | Cantonese |
| `MONGO` | `mongolian` | Mongolian |
| `HUMAN` | `human-generic` | Human Generic |
| `ELVEN` | `sindarin` | Sindarin |
| `DARKE` | `dark-elven` | Dark Elven |
| `DWARV` | `dwarven` | Dwarven |
| `GOBLI` | `goblin` | Goblin |
| `ORCIS` | `orc` | Orc |
| `GIANT` | `giant` | Giant |
| `DRACO` | `dovahzul` | Dovahzul |
| `ARACH` | `arachnid` | Arachnid |
| `SERPE` | `serpents` | Serpents |
| `LEVAN` | `levantine` | Levantine |

### Astral bases (28)

| Fork id | Slug | Name |
| --- | --- | --- |
| `TRKCO` | `trek-core` | Trek Core |
| `TRKTE` | `trek-terran` | Trek Terran |
| `TRKCN` | `trek-continental` | Trek Continental |
| `TRKSY` | `trek-synthetic` | Trek Synthetic |
| `GRMCO` | `grimdark-core` | Grimdark Core |
| `GRMGO` | `grimdark-gothic` | Grimdark Gothic |
| `GRMIR` | `grimdark-iron` | Grimdark Iron |
| `GRMCH` | `grimdark-machine` | Grimdark Machine |
| `VRARC` | `verse-archilect` | Verse Archilect |
| `VRACN` | `verse-archon` | Verse Archon |
| `VRELY` | `verse-elysian` | Verse Elysian |
| `VRSOL` | `verse-solari` | Verse Solari |
| `VRCEL` | `verse-accord` | Verse Accord |
| `VRHEG` | `verse-hegemony` | Verse Hegemony |
| `VRMIG` | `verse-mi-go` | Verse Mi-Go |
| `VRHUI` | `verse-huijhoh` | Verse Huijhoh |
| `VRCRY` | `verse-crysik` | Verse Crysik |
| `VRECH` | `verse-echani` | Verse Echani |
| `VRGRY` | `verse-syndicate` | Verse Syndicate |
| `VRXOT` | `verse-xothian` | Verse Xothian |
| `VRFRN` | `verse-frontier` | Verse Frontier |
| `VRONE` | `verse-the-one` | Verse The One |
| `IMPCO` | `imperium-core` | Imperium Core |
| `IMPMR` | `imperium-marches` | Imperium Marches |
| `IMPNB` | `imperium-noble` | Imperium Noble |
| `RLYCO` | `relay-core` | Relay Core |
| `RLYSP` | `relay-species` | Relay Species |
| `RLYFR` | `relay-frontier` | Relay Frontier |

### RPG bases (11)

| Fork id | Slug | Name |
| --- | --- | --- |
| `HALFL` | `halfling` | Halfling |
| `FEYFO` | `fey` | Fey |
| `INFER` | `infernal` | Infernal |
| `CELES` | `celestial` | Celestial |
| `GRAVE` | `grave` | Grave |
| `MERFO` | `merfolk` | Merfolk |
| `BEAST` | `beastfolk` | Beastfolk |
| `ELEME` | `elemental` | Elemental |
| `CONST` | `robotic` | Robotic |
| `ELDRI` | `eldritch` | Eldritch |
| `TRIBA` | `tribal` | Tribal |

All other upstream bases are new and keep their file id (`armenian`, `dothraki`,
...). User bases with a derived five-letter id are migrated by
`NameBases.uniqueId(name, taken)`.

## Phases

### Phase 0 — Baseline, decisions, spike (S)

- Pin `v1.160.0`/`f124e03c`; record the ported file list in this plan.
- Snapshot a current map per culture set (names and `Names` call sites).
- Confirm D1-D6 (resolved: slugs, full content, lexicons later); record the
  migration table above.
- Spike only: load one upstream base module and render `new, town` in English
  and Ruthenian, without touching the live generator.

Gate: `npx tsc --noEmit`, existing battle/name tests green, spike output
matches upstream.

### Phase 1 — Vocabulary, patterns, rules, types (M)

Phase 0 already ported this slice for the spike; this phase adds the upstream
tests and closes any gaps.

- Port `types/names.ts`, `data/name-concepts.ts`, `data/name-patterns.ts`,
  `data/name-rules.ts`.
- Port `name-base-schema.ts`, `notation.ts`, `sound-rules.ts`, `corpora.ts`
  with their tests.
- Adapt imports to the fork (`capitalize`, `ra`, `seeded`, `safeParseJSON`).

Gate: notation, sound-rule and corpora tests pass; one upstream `.json` parses.

### Phase 2 — Catalogue and JSON (M)

- Port `name-bases.ts`: `NAME_BASES`, `entry`, `find`, `resolve`, `load`,
  `loadUsed`, `loadAll`, `rulesOf`, `peopleOf`, `watersOf`, `capitalize`,
  `uniqueId`, `compose`, `isChanged`, `asShipped`, `sea`.
- Port `namesbase-file.ts`: `format`, `parse`, `merge`, `withoutShipped`; JSON
  first, legacy `.txt` accepted.
- Add `readNameBase` with the slug file convention; add `LEGACY_BASE_IDS`.
- Convert the 82 fork bases to classic modules with a one-time script; delete
  the script. `b` becomes `places.names`, `d` becomes a doubles sound rule,
  `min/max` become `length`, `groups` is kept, `m` is dropped, and each base
  takes its slug from the migration table.
- Add the `Names` facade shims.

Gate: all shipped bases load; JSON round-trip; legacy `.txt` upload; tests.

### Phase 3 — Meanings, lexicon and rendering (L)

Phase 0 already ported `meanings`, `lexicon`, `appropriation` and the names
generator for the spike; this phase adds sites, toponyms and the wiring.

- Port `meanings.ts`, `lexicon.ts`, `appropriation.ts`, `sites.ts`,
  `toponyms-generator.ts`, `names-generator.ts`.
- Add `Meaning`/`Named` to the `Burg`, `State`, `Province`, `River` and
  `Feature` types.
- Adapt `Sites` to the fork's `Goods.get`, `cells.conf`, `burg.group`,
  `culture.type` and `options.map.graph`.
- Implement `Toponyms` for burg, river, lake, island, sea, state, province and
  map.

Gate: unit and scenario tests; "birch town" renders in English/Ruthenian;
headless generation has no DOM dependency.

### Phase 4 — Generation wiring (L)

- Burgs: capitals named in `generate`; the rest in `specify` after grouping;
  add `setName`, `regenerateName`, `regenerateNames`.
- States: named after expansion with `Toponyms.land`; delete the `getState`
  suffix table and its id checks.
- Provinces: burg-named or land; colonies `new` + root.
- Rivers, lakes and islands named before burgs; seas named in Human Generic.
- Labels, overviews, assistant and CSV read the stored name instead of
  regenerating it.
- Deprecate `Names.reindex`, `clearChains`, `updateChain` and the old array;
  remove them in Phase 7 once nothing writes slot 31.

Gate: generate every culture set; unique names; no lost `meaning`; performance
recorded against the pre-port baseline.

### Phase 5 — Name Editor and base editors (L)

- Port `name-editor.ts` and `named-places.ts`.
- Port `namesbases-overview.ts` and rewrite `namesbase-editor.ts` with the
  Names, Lexicon, Patterns and Rules tabs and live examples.
- Wire the pencils in the burg, state, province, river, lake and feature
  editors and overviews.
- Add the state/province full-name dialog.
- Replace `NameBase.i` sorting with `NameBases.sorted` in the Cultures editor
  and remove the derived index.
- Add Options -> Names mode.
- Add the CSV `Meaning` column and the assistant `setMeaning`.

Gate: editor tests; one targeted Playwright run when requested.

### Phase 6 — Content and culture sets (L)

- Copy the 80 upstream base modules unchanged; their file ids are the slugs.
- Merge upstream Halfling/Infernal/Celestial/Robotic into `halfling`,
  `infernal`, `celestial` and `robotic`; add Gnome as `gnome`; keep the other
  fork-only RPG bases under their slugs.
- Add all 28 Astral bases under their slugs; keep `groups`.
- Replace stock culture-set branches with 1.160 (new cultures, Slovan ->
  Rucian) and reference slugs; keep the Astral/RPG branches.
- Update `name-bases.test.ts` expectations (base count, slugs, no derived
  index) while keeping the "all Astral bases ship" and "groups complete" rules.

Gate: every `culture.base` exists, every base loads, every set generates, Astral
and RPG naming still work.

### Phase 7 — Persistence and migration (M)

- Add `options.map.nameBases` and `options.map.names.mode` to the schema,
  defaults and legacy normalisation.
- Save: changed/custom bases only; slot 31 empty.
- Load: parse slot 31 into classic bases, merge into options, normalise culture
  bases, `await NameBases.loadUsed()`.
- Auto-update: a version gate for maps with slot 31 and no
  `options.map.nameBases`; map five-letter ids to slugs through
  `LEGACY_BASE_IDS`; convert `.txt` imports.
- Remove the old monolith `src/data/name-bases.ts`, `BASE_ID_PATTERN` and
  `deriveBaseId` once the alias map and the new loader are in place.
- Export JSON: `NameBases.loaded()`.

Gate: fixtures from 1.154, 1.155, 1.158 and 1.160 load; save/load round-trips
custom bases and meanings; no culture loses its corpus.

### Phase 8 — Docs, merge hygiene, rollout (S/M)

- Adapt `docs/domain/semantic-names.md` and `docs/wiki/Names.md`.
- Add the fork update note with the 1.160 behaviour and old-map guarantees.
- Update `data-model.md` (`meaning`, `nameBases`, `names.mode`),
  `namebase-ids.md` (mark superseded; `.txt` deprecated), `MERGING.md`,
  `README.md`, `docs/wiki/Changelog.md`.
- Rollout switch is `options.map.names.mode`; old maps keep their names and can
  choose Generated. No separate build flag.
- Full verification.

Gate: `tsc`, lint, build, semantic-name tests, save/load fixtures; Playwright
only on request.

### Phase 9 - Astral and RPG lexicons (L)

Verse first, because it has the strongest internal structure:

- **Celestial root** `verse-accord`: the Havens, Accord and Guardians share a
  lexicon; `verse-archilect`, `verse-archon`, `verse-elysian` and
  `verse-solari` extend it and override their own vocabulary. The Archilect is
  a machine leaf, never the Celestial parent.
- **Ancient root** `verse-ancient`: the seven cold dominions share vault,
  assize, mandate and fleshwork words; `verse-hegemony`, `verse-syndicate`,
  `verse-echani`, `verse-crysik`, `verse-mi-go`, `verse-huijhoh` and
  `verse-the-one` extend it.
- **Primal root** `verse-xothian`: the broods, their lairs and plagues. Aspect
  children (Tiamat, Gruumsh, Apocrys, Maglubiyet, Orcus, Dagon, Wendigo,
  Nurgle) come later if their cultures are added.
- **Thrall root** `verse-thrall`: the servitor peoples, their warrens and
  hidden holds; Cthyre and Shoggoth name from it.
- Each root writes at least two-thirds of the place concepts so the engine
  treats it as fluent; children override 20-50 forms and inherit the rest
  through `extends`. Keep every base's existing corpus and `groups`.
- RPG and the remaining Astral voices (Trek, Grimdark, Imperium, Relay, RPG
  Fantasy) follow once the Verse pattern is settled, or stay classic if their
  corpora read better that way.

Until a base has a lexicon, semantic mode coins forms from its corpus, which is
valid but not meaningful.

## Migration matrix

| Input | Behaviour |
| --- | --- |
| Slot 31 absent | shipped bases by slug |
| 6-column `.txt`/slot row | classic base, slug from the default at that position or `NameBases.uniqueId(name, taken)` |
| 7-column row with five-letter id | classic base, id mapped through `LEGACY_BASE_IDS` |
| Numeric `culture.base` | position -> parsed list -> slug |
| Five-letter `culture.base` | `LEGACY_BASE_IDS`, else first base |
| Slug `culture.base` | kept |
| Unknown slug | first base, warning |
| Custom base with no `places` | dropped with a warning, as upstream |
| Duplicate import id | re-derived via `uniqueId`, never overwritten |
| Edited shipped base | stored in full in `options.map.nameBases` |
| Unedited shipped base | stored as `{ id }` slug |
| Old map with no `meaning` | a `proper` meaning of its culture's base on first edit |
| Renamed base | slug unchanged, references intact |
| Upstream `.json` import | slug kept, `extends` kept, `groups` kept |

## Fork-specific integration

- **Astral/RPG `groups`**: keep `groups?: { polities?: string[]; provinces?: string[] }`
  on `NameBase` and in the JSON schema. `polity-naming.ts` and
  `astral-naming.ts` keep reading it. This is the only fork-only base field.
- **Hardcoded ids**: `ASTRAL_BASE_IDS`, `POST_SCARCITY_BASES`,
  `ANCIENT_BIMODAL_BASES`, `ASTRAL_NAME_BASES`, the RPG id list and
  `development-generator.ts` move to slugs (`trek-core`, `verse-archilect`,
  ...). `FANTASY_BASE_IDS` disappears with `getState`. Add a test that every
  slug in those sets exists.
- **Economy/Living World**: names are already stored; the new `meaning` field
  must survive `Burgs.specify`, regeneration, capture and living-world ticks.
  Add it to any clone/repair path that copies a burg or state.
- **Labels**: labels keep using the stored name. The old `Names.getState` path
  for province labels is replaced by the province's name.
- **Battle**: no change. Battlefield markers already use `Names.getCulture`;
  the new `Names.getCulture` keeps its signature.
- **Assistant/CSV**: the `Meaning` column is optional; a name with no meaning
  is `proper`, so existing CSV flows change only when they opt in.

## Tests

Port, adapting fixtures to the fork:

- `notation.test.ts`, `sound-rules.test.ts`, `corpora.test.ts`,
  `meanings.test.ts`, `appropriation.test.ts`, `names-generator.test.ts`,
  `toponyms-generator.test.ts`, `toponyms-generator.scenarios.test.ts`,
  `namesbase-editor.test.ts`, `namesbase-file.test.ts`.

Add:

- `semantic-names.migration.test.ts`: slot 31, five-letter -> slug,
  `.txt` import, custom bases, duplicate ids.
- `semantic-names.astral.test.ts`: all 28 Astral bases load, `groups` survive,
  polity/sector naming works.
- `semantic-names.culture-sets.test.ts`: every `culture.base` in every set
  exists; every base renders a sample burg and land.
- `semantic-names.persistence.test.ts`: save/load round-trip of a shipped
  `{ id }`, an edited base and a meaning.

Update:

- `name-bases.test.ts` (counts, slugs, no derived index).
- `names-generator.test.ts` (new API and facade).
- `name-bases-format.test.ts` (legacy only).
- `cultures-generator.test.ts`, `burgs-generator.test.ts`,
  `states/provinces` tests that assert names or bases.
- Save/load and export tests.

## Risks

| Risk | Mitigation |
| --- | --- |
| 62k lines of base data and a 77k-line upstream diff | Pin to `v1.160.0`, copy data unchanged, review only the headers and `extends` |
| Id migration breaks saved maps | `LEGACY_BASE_IDS` maps every five-letter id; fixtures from every fork version; unknown ids fall back |
| Two id systems in one codebase | Slugs are the only stored id after Phase 7; `LEGACY_BASE_IDS` is read only by the legacy loader and tested |
| Meaning and name overwrite each other | Store them apart, never re-render silently; tests for rename/regenerate/CSV |
| Astral/RPG bases have no lexicon | Coined-form fallback; the Verse pilot gives the roots and first children lexicons; document the rest |
| Base files inflate the initial bundle | `import.meta.glob` lazy chunks; `loadUsed` only loads what the map uses |
| Generation order changes old maps | Loading never renames; old names stay; only new names use the new order |
| The fork's economy/living clones drop `meaning` | Add it to every clone/repair path and test a living tick |
| Upstream 1.161+ drift | Keep `MERGING.md` touch points and re-pin deliberately |

## Docs

- New `docs/domain/semantic-names.md` (adapted from upstream).
- New `docs/wiki/Names.md` (adapted from upstream).
- New update note under `docs/updates/<version>/` for the fork release.
- `docs/architecture/data-model.md`: `meaning`, `nameBases`, `names.mode`.
- `docs/plans/namebase-ids.md`: new ids, JSON replaces `.txt`.
- `MERGING.md`: base modules, catalog, editors, generation wiring.
- `docs/wiki/Culture-sets.md`: the 1.160 culture lists and renames.
- `README.md` and `docs/wiki/Changelog.md`: semantic names, JSON bases, Name
  Editor.
- `docs/wiki/Advanced-options.md`: Names mode if it stays in Options.

## Order of work

1. Phase 0-2: the engine and data model, behind the facade. Small reviewable
   commits.
2. Phase 3-4: meanings and generation. The behaviour change; keep the old
   generator available through the `chain` mode.
3. Phase 5-6: UI and content. Large but mostly mechanical.
4. Phase 7-8: persistence, migration and docs.
5. Phase 9 in follow-ups: the rest of the Verse children, Xothian aspects and
   then the other Astral/RPG voices.

Sizes: 0 S, 1 M, 2 M, 3 L, 4 L, 5 L, 6 L, 7 M, 8 M, 9 L.

## Resolved

- **Identity**: adopt upstream slugs; migrate five-letter ids through
  `LEGACY_BASE_IDS`. The fork has no released maps, so there is no user impact.
- **Content**: import the full 1.160 base and culture-set content.
- **Lexicons**: later (Phase 9 optional); Astral/RPG stay classic for now.

---

## Phase 0 completion record (shipped)

Pinned source: `v1.160.0` (`ee4c4aeb`), semantic commit `f124e03c`. The full port
is pinned to these upstream paths:

- docs: `docs/domain/semantic-names.md`, `docs/prd/semantic-names.md`,
  `docs/wiki/Names.md`, `docs/updates/v1.160.0/`.
- data: `src/types/names.ts`, `src/data/name-concepts.ts`,
  `src/data/name-patterns.ts`, `src/data/name-rules.ts`,
  `src/data/name-bases/*.ts` (80).
- engine: `src/model/society/names/{notation,sound-rules,corpora,lexicon,meanings,appropriation,name-bases,names-generator,toponyms-generator,sites,name-base-schema}.ts`.
- UI: `src/controllers/society/{name-editor,namesbase-editor,namesbase-file,namesbases-overview,named-places}.ts`.

The Phase 0 spike ported the engine slice needed to render a meaning, without
wiring it to the live generator:

- `src/types/names.ts`, `src/data/name-concepts.ts`, `name-patterns.ts`,
  `name-rules.ts`.
- `src/model/society/names/{notation,sound-rules,corpora,lexicon,meanings,appropriation,name-bases,names-generator}.ts`.
- `src/data/name-bases/english.ts`, `ruthenian.ts`, and a minimal
  `src/data/name-bases/index.ts` (English and Ruthenian only).
- `compileRegex` in `string-utils`; `seededRandom`, `seeded` and
  `pickWeighted` in `probability-utils`.

The old `src/data/name-bases.ts` is untouched. The new catalogue imports
`@/data/name-bases/index` explicitly, so the monolith and the new directory
coexist until Phase 2. No production module imports the new engine; only the
spike test does.

Baseline recorded before the port:

- 82 bases in one file: 43 stock/fantasy, 28 Astral, 11 RPG.
- 12,501 corpus names.
- 178 `Names.*` call sites across 41 files; 41 direct `Names.nameBases`
  references.
- 14 culture sets.

Spike: `src/model/society/names/semantic-spike.test.ts` loads both bases through
`NameBases.loadAll()` and `NameNotation.read`, then renders
`modifier-generic: new, town`:

- salt 0 gives English `Newley` and Ruthenian `Novograd`;
- salt 1 gives English `Newton`, salt 3 Ruthenian `Novogorod`, the release
  note's illustrative examples;
- the same meaning and base render the same name on every call.

Verification: `npx tsc --noEmit` and `npm run lint` clean; the name and battle
suites ran **31 files, 534 tests passed**.

A generated-map snapshot per culture set is deferred to Phase 4: it needs the
browser generator harness, and Phase 0 kept the live path untouched.

---

## Phase 1 completion record (shipped)

- Ported `src/model/society/names/name-base-schema.ts` (zod) and added the
  fork-only `groups` field to both `NameBase` and the schema.
- Ported `notation.test.ts`, `sound-rules.test.ts` and `corpora.test.ts`; added
  `name-base-schema.test.ts`, which parses a minimal base, two upstream bases
  round-tripped through JSON, and rejects a non-slug id or a base with no
  places.
- The fork utilities the engine needs (`capitalize`, `ra`, `seeded`,
  `compileRegex`) are in place; `safeParseJSON` is reserved for the file loader
  in Phase 2.

Gate: `npx vitest run src/model/society/names` — **6 files, 35 tests passed**;
`npx tsc --noEmit` and `npm run lint` clean; build green.

---

## Phase 2 completion record (shipped)

- The catalogue now lists and loads **82 shipped bases**: 80 classic modules
  generated from the pre-1.160 fork data plus the upstream English and
  Ruthenian modules already ported in Phase 0.
- Each classic module keeps the old corpus as `places.names`, the old
  `min`/`max` as `length`, the old doubled-letter set as a `SoundRules`
  doubles rule, and the old `groups` unchanged. `m` is dropped.
- `src/data/name-bases/index.ts` holds the slug list, display names,
  `BASE_ID_ALIASES` for all 82 five-letter ids, `slugForLegacyId`, and the
  `import.meta.glob` loader.
- Ported `src/controllers/society/namesbase-file.ts`: JSON first, legacy
  `name|min|max|doubled|m|names` lines accepted, `merge` and `withoutShipped`
  included. It uses `NameBases.stored()` rather than reading options directly.
- The new `Names` class gained the deprecated facade shims (`nameBases`,
  `getNameBase`, `reindex`, `clearChains`, `updateChain`).
- `NameBases` still stores edited/custom bases in `options.map.nameBases`
  through a local cast; Phase 7 adds the real options schema field.

Gate: `npx vitest run src/model/society/names src/controllers/society/namesbase-file.test.ts`
— **9 files, 47 tests passed**; the wider name + battle set — **38 files,
572 tests passed**; `npx tsc --noEmit`, `npm run lint` and `npm run build`
clean.

---

## Phase 3 completion record (shipped)

- Ported `src/model/society/names/sites.ts` and
  `src/model/society/names/toponyms-generator.ts`.
- Added `meaning?: Meaning` to `Burg`, `State`, `Province`, `River` and
  `Feature`.
- Added `States.getLandSize` (the duchy-to-empire tier) and made `plainMode`
  default to semantic when `options.map.names` is absent.
- Ported the upstream `toponyms-generator.test.ts` (6 tests) and added a
  focused real-map scenario test: `Sites.read` on a generated burg,
  `Toponyms.burg` with a rendered meaning, and `Toponyms.state` /
  `Toponyms.river` names. The full upstream scenario suite is deferred to
  Phase 4, when the generators call `Toponyms`.
- "Birch town" gate: English `Birkton`, Ruthenian `Berezov`; both render
  headlessly with no DOM.

Gate: names + file format — **10 files, 54 tests passed**; wider name + battle
set — **39 files, 579 tests passed**; scenario test — **3 tests passed**;
`npx tsc --noEmit`, `npm run lint` and `npm run build` clean.

---

## Phase 4 completion record (shipped)

- **Burgs**: capitals named in `generate`, the rest in `specify` after their
  groups; `add` names immediately; `setName`, `regenerateName` and
  `regenerateNames` set the meaning too.
- **States**: created with an empty name, named after expansion by
  `nameStates` at their land size; `add` and `rename`/`setName` carry meanings;
  the old `getState` suffix table is gone.
- **Provinces**: named after their burg or as a land, colonies use
  `Toponyms.colonyOf`; `regenerateNames`/`setName` set meanings; the editor's
  regenerate action uses it.
- **Rivers**: named when created and in `specify`; `rename`/`setName` carry
  meanings; the old `getName` is now a small culture-name helper.
- **Features**: `defineNames` uses `Toponyms.feature` for lakes, islands and
  seas; `rename`/`setName` carry meanings.
- **Religions**: `Toponyms.nameOf` names a burg on demand, before `specify`.
- **Labels and overviews** read the stored name; the Burgs overview regenerates
  through `Burgs.regenerateName`; the States/Provinces editors regenerate
  through `Toponyms.land`.
- `NameBases` resolves the old five-letter ids through `slugForLegacyId` until
  Phase 6 migrates the content, and falls back to a small base for partial
  test packs. `boot()` loads all shipped bases.
- The river and lake editors' random-name buttons still use the old Markov
  helper; Phase 5's Name Editor replaces them.

Gate: all **14 culture sets** generated at 1000 points — **19 scenario tests
passed**, every burg/state/river has a name and meaning, and no burg name
repeats. Wider name + battle set — **80 files, 1161 tests passed**;
`npx tsc --noEmit`, `npm run lint` and `npm run build` clean. The 14-set
scenario run took **10.7 s wall / 5.1 s test time**, about 0.35 s a map; no
pre-port baseline was recorded, so this is the reference for later phases.

---

## Phase 5 completion record (shipped)

- Ported `name-editor.ts` and `named-places.ts`; `NAMED_MODELS` routes
  burg/state/province/river/feature renames through the models' `setName`.
- Ported `namesbases-overview.ts`, `namesbase-editor.ts`,
  `namesbase-analysis.ts` and the `PATTERN_LABELS` table. The editor has the
  Names, Lexicon, Patterns and Rules tabs; the overview adds, downloads,
  uploads, restores and removes bases.
- Wired the Name Editor pencil into the Burg, State, Province, River and Lake
  editors. The Burg editor shows the meaning under the name, offers the new
  name after a group change, and offers appropriation/regeneration after a
  culture change. The old State/Province form and full-name controls remain.
- Tools → Namesbase, the shortcut and the Cultures editor button open the
  overview; the overview opens the four-tab editor.
- The Cultures editor uses `NameBases.sorted` and no longer sorts by the
  removed `NameBase.i`; its name regeneration calls `Burgs.regenerateName`.
- Added Options → **Names** (`semantic`, `generated`, `picked`), with
  `options.map.names` and `options.map.nameBases` added to the schema and
  defaults.
- `CsvUpload` gained `row.named`, which applies a changed name and its
  `Meaning` cell through `Meanings`/`Toponyms`; the Provinces, States, Burgs,
  Rivers and Features CSVs all export and import it.
- The assistant now registers `Toponyms.setMeaning` as a
  `propose_change` operation; its context docs were regenerated.

Gate: `namesbase-editor`/`namesbase-file` suites - **13 tests passed**; the
wider editor, name, assistant and battle set - **109 files, 1670 tests
passed**; the 14-set scenario suite - **19 tests passed**; `npx tsc --noEmit`,
`npm run lint` and `npm run build` clean. Playwright was not run; no request
was made for it.

---

## Phase 6 completion record (shipped)

- Copied the 80 upstream base modules unchanged; their file names are the
  slugs. The four overlapping RPG bases use the upstream `halfling`,
  `infernal`, `celestial` and `robotic`; `gnome` is new. The 28 Astral and 7
  fork-only RPG bases remain, with their `groups`.
- The catalogue now lists **115 bases**: 80 upstream + 28 Astral + 7
  fork-only RPG. `BASE_ID_ALIASES` keeps the 82 old five-letter ids for
  loading old maps and tests.
- Replaced the stock culture-set branches with the 1.160 lists (new cultures,
  Slovan -> Rucian, new bases) and kept the Astral/RPG branches. All 115 base
  references used by the sets resolve to a shipped base.
- `CULTURE_SETS` maxima follow 1.160 (`european`, `oriental` and
  `highFantasy` at 21).
- The old Markov `Names` now maps slugs back to its five-letter list, so
  non-semantic callers and the Astral polity naming keep working while the
  semantic engine reads the upstream data.

Gate: every `culture.base` resolves; all 115 bases load; all 14 sets generate
with meanings and unique burg names. Wider editor/name/assistant/battle set -
**110 files, 1898 tests passed**; 14-set scenario suite - **19 tests passed**;
`npx tsc --noEmit`, `npm run lint` and `npm run build` clean.

---

## Phase 7 completion record (shipped)

- `options.map.names` and `options.map.nameBases` are in the schema and
  defaults; settings carry the edited/custom bases, and `.map` slot 31 is
  written empty.
- `load.ts` runs the auto-update migration and then `NameBases.loadUsed()`.
- `migrateLegacyNameBases` reads six- and seven-column slot 31 rows, keeps
  shipped bases by alias, adds edited/custom bases under slugs, and maps
  numeric, five-letter and slug culture bases to slugs. It runs for maps older
  than 1.159 or any map that still has a slot 31 record.
- `export-json.ts` exports `NameBases.loaded()`.
- Migration tests cover legacy rows, custom bases, edited shipped bases,
  six-column positions, numeric/alias/slug cultures and settings round-trip.

Gate: migration tests - **3 passed**; wider name/editor/assistant/battle set -
**128 files, 2148 tests passed**; 14-set scenario suite - **19 tests passed**;
`npx tsc --noEmit`, `npm run lint` and `npm run build` clean.

**Deferred cleanup**: `src/data/name-bases.ts` remains as the Markov corpus
list for the non-semantic `Names` callers (markers, history, living world,
some editors). It no longer backs save, load or export. Removing it means
moving those callers to the semantic `Names`/`Toponyms` API; that is tracked
for the cleanup pass.

---

## Phase 8 completion record (shipped)

- Added `docs/domain/semantic-names.md`, `docs/wiki/Names.md` and
  `docs/prd/semantic-names.md` from the 1.160 source, with a fork note on the
  115 bases, Astral/RPG classic corpora and JSON settings persistence.
- `docs/architecture/data-model.md`: `culture.base` is a slug; burg, state,
  province, river and feature carry optional `meaning`; the name-base section
  describes `options.map.nameBases`, JSON/legacy formats and
  `options.map.names.mode`; added a Name meanings section.
- `docs/plans/namebase-ids.md` is marked superseded.
- `MERGING.md` has a semantic-names touch-point section and updated RPG base
  paths/slugs; `README.md` gained the feature; `docs/wiki/Culture-sets.md`
  has the 1.160 counts and Rucian; `docs/wiki/Changelog.md` lists the new
  naming behavior.
- Added `docs/updates/v1.158.0/v1.158.0 - Semantic names.md` with a
  Namesbase Editor screenshot.
- Rollout switch is `options.map.names.mode`; old maps keep their names and
  can choose Generated. No separate build flag.

Gate: `npx tsc --noEmit`, `npm run lint` and `npm run build` clean; the
wider editor/name/assistant/battle set passed **128 files, 2148 tests**; the
14-set scenario suite passed **19 tests**. Playwright was not rerun; no
request was made for it.

**Deferred cleanup**: the Markov compatibility list (`src/data/name-bases.ts`)
and the old `src/model/society/names-generator.ts` remain only for
non-semantic callers; neither backs save, load, export or generation of new
semantic names.
---

## Phase 9 completion record (shipped)

- The catalogue is now **125 bases**: 80 upstream, 38 Astral and 7 RPG-only.
  Every Astral and RPG-only base writes a semantic lexicon.
- **Verse (16)**: `verse-accord` is the Celestial root; `verse-ancient`,
  `verse-thrall` and `verse-xothian` are the three Ancient roots. `verse-archilect`,
  `verse-archon`, `verse-elysian` and `verse-solari` extend Accord;
  `verse-hegemony`, `verse-syndicate`, `verse-echani`, `verse-crysik`,
  `verse-mi-go`, `verse-huijhoh` and `verse-the-one` extend Ancient.
  `verse-frontier` is standalone for the TL4 independents.
- **Xothian aspects (8)**: `tiamat`, `gruumsh`, `apocrys`, `maglubiyet`,
  `orcus`, `dagon`, `wendigo` and `nurgle` extend `verse-xothian`. The verse
  set still has 26 cultures; the aspect bases are ready for optional cultures.
- **Trek (4)**: `trek-core` is the root; `trek-terran`,
  `trek-continental` and `trek-synthetic` override.
- **Grimdark (4)**: `grimdark-core` is the root; `grimdark-gothic`,
  `grimdark-iron` and `grimdark-machine` override.
- **Imperium (3)**: `imperium-core` is the root; `imperium-marches` and
  `imperium-noble` override.
- **Relay (3)**: `relay-core` is the root; `relay-species` and
  `relay-frontier` override.
- **RPG (7)**: `fey`, `grave`, `merfolk`, `beastfolk`, `elemental`,
  `eldritch` and `tribal` are standalone roots.
- Every root writes at least 74 of the 111 place concepts, so each is fluent.
  Children override 20-50 forms and inherit the rest through `extends`. Each
  base keeps its corpus, `rules`, `groups` and length.
- `verse-lexicons.test.ts` now covers all 45 new semantic bases: known
  concepts, every pattern rendering without leaked marks, determinism, root
  fluency and every `extends` link. The catalogue and facade tests expect 125.

Gate: lexicon suite - **109 passed**; name suite - **386 passed**; wider
editor/name/assistant/battle set - **129 files, 2257 tests passed**; 14-set
scenario suite - **19 passed**; `npx tsc --noEmit`, `npm run lint` and
`npm run build` clean. Playwright was not rerun; no request was made for it.

**Follow-up**: add optional cultures for the Xothian aspect bases; add
`waters` corpora to the Astral roots; and keep the remaining old Markov
callers on the compatibility list until the cleanup pass.
