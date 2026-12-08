# Plan — World Tags: the system readout becomes tag-based

Updated: 2026-12-08. **Status: Phases 1–4 shipped (the 114-tag catalog with conflicts; the seeded
read, roll and storage on the burg; the tags shown in the System Editor, the inspector card and the
Star Systems overview, with the dossier removed; fact-aware rolls).** Inputs: the
SWN Revised *World Tags* chapter and "The Observatory" expanded world-creation rules (uploaded sources),
[setting-content.md](setting-content.md) (the dossier this replaces), `src/model/story/dossier.ts`,
`src/data/settings/dossier.ts`, `src/bridge/edit-journal.ts`.

---

## 1. Goal

Every star system gets **two world tags** — brief conceptual tropes that set it apart from systems of similar
population and characteristics. The tags replace the seeded dossier prose: instead of generated paragraphs, the
GM reads two tags with their Enemies, Friends, Complications, Things and Places, formatted in the System Editor
and the Star System Inspector Card.

The catalog is generic: the source tables carry SWN setting flavor (the Silence, pretech, the Mandate), so every
name and line is rewritten in original, setting-neutral wording.

## 2. Locked decisions

1. **Storage:** a new optional `burg.worldTags?: string[]` holds two tag ids. The JSON catalog carries all text;
   a save stores pointers only. Burgs serialize whole, so the field rides `.map` and `.sector.gz` unchanged.
2. **Rolled until touched, then stored.** A system without a stored pair reads a seeded pair derived from
   `${mapSeed}/astral/worldtags/${burgId}` — the seed is the storage, like the star class. Roll or pick writes
   the ids through the `Burgs` model.
3. **Pick or roll, saved immediately.** The dossier's draft / Reroll / Keep model goes away; nothing is held in
   memory, so a reroll the GM liked cannot be lost on reload.
4. **Kept dossiers already in `burg.note` are left alone.** After Phase 3 nothing reads the marker; the text is
   simply part of the GM's note.
5. **All 114 tags ship** (the Revised d100 table of 100 plus the Observatory's 14 additions) at uniform weight —
   the Revised table's own rule is to roll twice.
6. **`conflicts` ship with the catalog** and shape every pick: a rolled or picked second tag never conflicts with
   the first. Pairs are stored on both sides and tested symmetric.
7. **Generic wording:** no proper nouns, no source jargon. Names are renamed where the name itself leaks flavor;
   ids are stable and follow the generic names.
8. **Setting packs lose their dossier words in Phase 3.** Per-pack tag renames (as `goods` does) are a later slice.

## 3. Current state (verified)

- **The dossier** is `src/model/story/dossier.ts` (seeded prose from chart facts; Keep writes HTML into
  `burg.note` above an `<hr>`), the tables in `src/data/settings/dossier.ts` overlaid per pack through
  `SettingPack.dossier` (Verse, Astral Imperium and Astral Relay carry content; the other five packs carry `{}`),
  and two surfaces: the System Editor's Dossier block and the inspector card's Dossier accordion. The "hook badge
  in the Star Systems list" was never wired (`hookLabelFor` is unused). Tests: `dossier.test.ts`,
  `shell-mount.test.ts`, `settings.test.ts`.
- **The sources.** The Revised chapter has a uniform d100 table and full write-ups for 100 tags. The Observatory
  re-weights the table and adds 14 tags of its own (Artistic, Deceptive, Fashion, Fusion, Honorable, Liberal,
  Obsessed, Peaceful, Progressive, Recovering, Taboo, Tourist Attraction, Unusual Custom, Violent) with write-ups.
  Where the two spell a shared tag differently (Major Spaceyard / Shipyard, Oceanic World / Oceanic), the Revised
  name is canonical.
- **`burg.tags` is taken.** It is the free-text tag list: the Burg Editor, the Burgs overview and CSV upload
  rewrite it through `Tags.set`, which lowercases and re-parses. World tags need their own field.
- **Persistence.** Burgs save whole (`JSON.stringify(pack.burgs)`). The edit journal replays validated setters
  with primitive arguments (`JOURNAL_METHODS` in `src/bridge/edit-journal.ts`, entries capped at 8 primitive
  args), so `setWorldTags(burgId, first, second)` can ride a recipe rebuild once it joins the allowlist.

## 4. Design

### 4.1 The catalog — `src/data/world-tags.json`

Imported with `with { type: "json" }` like the rosters; `src/data/world-tags.ts` gives it types, lookup and
conflict resolution.

```json
"trade-hub": {
  "name": "Trade Hub",
  "group": "economy",
  "requires": ["junction"],
  "description": "…",
  "enemies": ["…"], "friends": ["…"], "complications": ["…"],
  "things": ["…"], "places": ["…"],
  "conflicts": ["out-of-contact", "minimal-contact"]
}
```

- **The key is the pointer.** Stable kebab-case, never renamed; `name` and text change freely.
- **`group`** (danger, economy, environment, mystery, politics, society) drives the picker's optgroups.
- **`conflicts`** are optional, stored on both sides of each pair.
- **`requires`** (Phase 4) lists the chart facts that must hold before the tag *rolls*; a GM pick is
  never gated. The facts: anomaly, border, capital, highTech, junction, lowTech, outpost, shipyard,
  unstable.

### 4.2 The generic pass

Rewrite in original wording; no proper nouns, no source jargon.

| Source flavor | Generic wording |
|---|---|
| the Silence | the Collapse |
| pretech / postech | ancient tech / modern tech |
| maltech, psitech, xenotech | forbidden, psychic, alien tech |
| the Terran Mandate | the old empire |
| the Exchange of Light, the Perimeter, the Preceptors | the great banking house, the tech wardens, the Archivists |
| spike drive, jump gate | starship drive, gate network |
| unbraked / braked AI | unbound / shackled AI |
| TL4 | interstellar-age technology |
| psionics | psychic (a pack may rename it later) |
| Area 51, Gulag, Soviet-style, Dear Leader | plain wording |

Renames where the name leaks flavor: Area 51 → **Hidden Contact**, Unbraked AI → **Unbound AI**, Pretech
Cultists → **Relic Cultists**, Mandate Base → **Old Imperial Remnant** (`imperial-remnant`), Exchange Consulate →
**Banking House**, Perimeter Agency → **Tech Wardens**, Preceptor Archive → **Knowledge Archive**, Psionics
Academy / Fear / Worship → **Psychic …**, Misandry/Misogyny → **Gender Hierarchy**.

"Generic" is a test: the catalog test fails if any name or line matches the flavor list.

### 4.3 The model — `src/model/story/world-tags.ts` (replaces `dossier.ts`)

- `worldTagsFor(burg)` → two tags: the stored pair when valid, else the seeded pair (same hashed pick as the
  anomaly legends), two distinct ids that do not conflict.
- `worldTagsHtml(tags)` — the one formatter both surfaces render.
- `Burg.worldTags?: string[]` on the burg type.
- `Burgs.setWorldTags(burgId, first, second)` — validates and throws through the editor's `tryEdit` tip; joins
  `JOURNAL_METHODS.Burgs`.
- `Burgs.rollWorldTags(burgId)` — the next seeded pair that differs from the current one, written through
  `setWorldTags`.
- Unknown stored ids fall back to the seeded pair, never throw on load.
- The dossier's fact helpers (`laneCount`, `anomaliesNear`, `isLowTech`, `worldTypeFor`) move here; Phase 4
  reuses them.

### 4.4 Surfaces

- **System Editor:** the Dossier block becomes a **Tags** block — heading and Roll button, two selects grouped by
  `group` (the other slot's tag and its conflicts excluded), each tag rendered as name, description and the five
  labeled lists.
- **Inspector card:** the Dossier accordion becomes a **Tags** accordion; the caption reads both names, a roll
  icon replaces reroll/lock, the body is `worldTagsHtml`. The styles become a shared `.astral-tag*` component in
  `src/shell/styles/tag.css`.
- **Star Systems overview:** a Tags column and a CSV column; tag names join the search aliases.

## 5. Phases

### Phase 1 — Catalog (L, content) — **shipped**

- `src/data/world-tags.json`: 114 tags in the Revised table order, then the Observatory's 14, each rewritten in
  generic wording, with groups and conflict pairs.
- `src/data/world-tags.ts`: `WorldTag`, `WORLD_TAGS`, `WORLD_TAG_IDS`, `worldTag()`, `conflictsOf()` (resolves
  both directions of a pair).
- `src/data/world-tags.test.ts`: the 114 required ids exist; keys are kebab-case; names unique; every tag has a
  description and at least two entries in each of the five lists; groups valid; conflicts reference known ids and
  are symmetric; the flavor guard.

### Phase 2 — Model (S–M) — **shipped**

`src/model/story/world-tags.ts` holds the seeded read (`worldTagsFor`, `nextWorldTags`), the shared
formatter (`worldTagsHtml`) and the chart-fact helpers moved out of the dossier (`worldTypeFor`,
`isLowTech`, `laneCount`, `anomaliesNear`), which the dossier now imports until Phase 3 deletes it.
`Burg.worldTags` stores the pair; `Burgs.setWorldTags` validates — known, distinct, conflict-free
ids — through the editor's `tryEdit` tip and rides the edit journal
(`JOURNAL_METHODS.Burgs`); `Burgs.rollWorldTags` writes the next seeded pair that differs from the
current one, so a roll is persisted like every other burg write. Stored pairs that no longer resolve
fall back to the seeded roll; a pair the catalog later marks conflicting still displays. Tests:
determinism, rolls, storage, fallback, validation, removal, the journal round-trip and the
formatter's escaping.

### Phase 3 — Swap surfaces, remove the dossier (M) — **shipped**

- **System Editor:** the Dossier block is a **Tags** block — a Roll button and two pickers grouped by
  `group`, each excluding the other slot's tag and its conflicts, so every pick is a legal pair;
  a refused pick reverts through `tryEdit`'s error tip.
- **Inspector card:** the caption reads both tag names, a single roll icon replaces reroll/lock, the
  body renders `worldTagsHtml`; rolling writes the pair and reopens the accordion.
- **Shared styles:** the readout is a `.astral-tag*` component in `src/shell/styles/tag.css`; the
  inspector's fold is `.astral-inspector__tags*`.
- **Star Systems overview:** a Tags column and CSV column; tag names join the search aliases, so
  "civil war" finds its systems. `StarSystem` carries the two names, computed in `toSystem`.
- **Removed:** `src/model/story/dossier.ts` (+test), `src/data/settings/dossier.ts`, `resolveDossier`,
  `SettingPack.dossier` and all eight packs' `dossier` blocks, `hookLabelFor`, the inspector's
  dossier styles. `settings.test.ts` and `shell-mount.test.ts` updated; kept dossiers already in
  `burg.note` are untouched.
- **Docs:** the Astral-Cartographer wiki (§The world tags, roadmap), Setting-Packs wiki, and the
  setting-content plan (Phase C marked superseded, dossier node out of its diagram).

### Phase 4 — Fact-aware rolls (M, optional) — **shipped**

`ChartFacts` computes nine chart facts per system — anomaly in reach, border, capital, high tech
(development 78+), lane junction, low-tech gap, outpost, shipyard and an unstable empire — and
`eligibleWorldTags(burgId)` is the pool a roll draws from. Fifteen tags carry `requires`: Major
Spaceyard a shipyard, Trade Hub a junction, the hegemon trio and Cultural Power a capital, Civil War,
Revolutionaries and Warlords an unstable empire, Post-Scarcity high tech, Tomb World and Outpost
World an outpost, Shackled World a low-tech gap, Battleground a border and Hostile Space an anomaly.
A chart that fits nothing rolls from the full catalog; the roll keeps its conflict filter; picks are
never gated; stored pairs never shift and are replaced only by a roll. The dossier's `worldTypeFor`,
consumed by nothing since Phase 3, was dropped. Tests: the rich and fringe charts (which tags are
eligible), rolls staying inside the pool, and the requirements vocabulary.

### Phase 5 — Pack flavor (S, optional)

`SettingPack.worldTags.names` renames and a `{psychic}`-style token; a fantasy tag set.

## 6. Testing

- **Catalog:** the content tests above.
- **Model:** determinism; a rolled pair differs; pairs are distinct and conflict-free; the stored pair wins;
  unknown ids fall back; the setter rejects unknown, duplicate or conflicting ids.
- **Journal:** `setWorldTags` is recorded and replays.
- **Shell:** the card names both tags, the accordion toggles, Roll writes the field.
- **Standard guard:** the burg specs pass unchanged (no tags UI in Standard view).

## 7. Risks

- **Content volume.** 114 write-ups rewritten by hand; Phase 1 is the long pole.
- **License.** Both sources carry their own terms (the Observatory draws on the Traveller OGL). The rewrite
  follows the Astral Goods precedent (original wording, no proper nouns); verify the licenses before shipping
  source text verbatim.
- **Derived tags shift** when the catalog or Phase 4's rules change, for systems the GM has not touched; stored
  pairs never shift.
- **Per-pack register is lost** with the dossier overrides; Phase 5's renames are the way back.

## 8. Out of scope

Writing tags into notes, the sector briefing export, a tooltip line, physical tags from the generated planets,
and anything on the fantasy side of the map.
