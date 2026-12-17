# Plan — Cosmic Supers: A Superhero Sci-Fi Setting Pack

Updated: 2026-12-16. **Status: shipped — P1–P4 complete (pack, culture set, name bases, calibration).** Inputs:
[Astral-Cartographer.md](../wiki/Astral-Cartographer.md),
[setting-content.md](setting-content.md),
[setting-markers.md](setting-markers.md),
[src/data/settings/](../../src/data/settings/),
[src/data/culture-sets.ts](../../src/data/culture-sets.ts).

---

## 1. Goal

A sector-level setting pack — **Cosmic Supers** — that reads the generated galaxy the way a
cosmic-superhero comic does: *Guardians of the Galaxy* scum-and-villainy Rim, *Infinity War*-scale
cosmic stakes, and exceptional individuals and teams mattering as much as states and fleets.

The pack is the Phase 1 deliverable and stays inside the existing `SettingPack` mechanism: pure
content (vocabulary, cultures, name bases, eras, organizations, population and development
envelopes). The rules engine, ids in saves, and the generation pipeline are untouched. Power
tiers, artifacts and hero-team formations are explicitly out of scope for this plan (see §8).

Register rule (same as every pack): original words in the genre's register. The source works are
tone anchors, never proper nouns.

## 2. Locked decisions

1. Pack id `cosmicSupers`, label **"Cosmic Supers"**, sector-level — registered in
   `SETTING_PACKS`, so it appears in the sector setting list beside Astral Trek and Grimdark.
2. `systemPopulation`: `peopleAtOne: 20_000_000, exponent: 2, corePoints: 4` — a few dense
   "everyone knows this world" hubs (Nova-Corps-style core, Asgard-like enclaves) over a thin,
   scattered Rim, fewer core worlds than Trek's 10.
3. Tone: **middle of the road** — earnest cosmic dread (world-devourers, doomsday cults, snapped
   worlds) and rogues'-gallery humor (freebooters, bounty guilds, ravager clans) in the same
   vocabulary.
4. Own culture set `cosmicSupers` (10 cultures) and own name bases — a shared **cosmic-core** root
   plus ten species bases, all registered as astral bases.
5. Economy: `mixed` (a treaty-bound core with market Rims reads right for the genre).

## 3. Tropes → where they land

| Comic trope | Where it lives after Phase 1 |
|---|---|
| Hero teams (Guardians, Leagues) | Faction layer: `adventuring` category orgs, team name patterns |
| Cosmic churches & doomsday cults | `religious` factions, cult org packages |
| Peacekeeper corps | `martial` category, warden org packages |
| Megacorps & shadow bureaus | `commercial` / `political` factions |
| World-devourers, conquerors | `dread_host` / hostile faction archetypes |
| Power origins | `heroArchetypes` renames (Paragon, Mystic, Gadgeteer…) |
| Kaiju rampages, crises | `events` vocabulary + markers profile (readings, legends, gated sector-scale types) |
| Hero citadels, watchtowers, relic bazaars | `structures` / `rooms` renames |
| Snapped worlds, dead homeworlds | Culture development spread + feral band (survivor Rim worlds) |

## 4. The pack

`src/data/settings/cosmic-supers.ts`, `sciFi: true`, `cultureSet: "cosmicSupers"`, name bases by
legacy id (§6).

### 4.1 Vocabulary highlights (full tables live in the pack file)

- **roles** — ruler → *Prime*, general → *Warlord*, prophet → *Oracle*, rebel → *Renegade*,
  adventurer → *Freebooter*, agent → *Operative*, magister → *Cosmic Advisor*, warden →
  *Warden* (watchtowers are literal here), counselor → *Consul*, emissary → *Emissary*.
- **heroArchetypes** (power origins) — warden → *Paragon*, ranger → *Star Ranger*, scholar →
  *Savant*, priest → *Luminary*, shadow → *Vigilante*, factor → *Fixer*, envoy → *Emissary*,
  alchemist → *Gadgeteer*, warlock → *Mystic*, freeblade → *Freebooter*.
- **factionCategories** — adventuring → *Heroic*, martial → *Peacekeeping*, underworld →
  *Underworld*, religious → *Cosmic Creed*, commercial → *Corporate*, political → *Political*.
- **factionArchetypes** — adventurer_guild → *Hero League*, ranger_wardens → *Peacekeeper
  Corps*, holy_order → *Cosmic Church*, heretical_cult → *Doomsday Cult*, shadow_syndicate →
  *Galactic Underworld*, mercenary_company → *Bounty Guild*, dread_host → *World-Devourer's
  Horde*, intelligence_agency → *Shadow Bureau*, arcane_college → *Academy of Powers*,
  xeno_order → *Watchers' Circle*, megacorp → *Megacorporation*, noble_league → *Celestial
  Court*.
- **events** — goblinBacklash → *Rim Backlash*, monsterActivity → *Kaiju Incursion*,
  monsterHunt → *Bounty Hunt*, undeadUprising → *Necro-Swarm Uprising*.
- **virtues** — chaste → *selfless*, temperate → *measured*, zealous → *driven*.
- **teams** — mage → *Adept*, priest → *Counselor*, sailors → *Deck Crew* stays, robbers →
  *Raiders* → *Pirates*? (keep *Raiders*; cut where the core word already reads right).
- **structures** — castle → *Hero Citadel*, watchtower → *Watchtower*, militaryAcademy →
  *Academy of Powers*, magicShop → *Relic Bazaar*, thievesGuild → *Crime Syndicate*,
  monument → *Heroes' Memorial*, tavernDive → *Rim Cantina*, gladiatorialArena → *Grand Arena*.
- **skills** — magic → *Power Mastery*; **capitals** — magic → *Cosmic Power*; the rest keep the
  sci-fi core (Piloting, Survival, Psionics-adjacent renames stay).
- **cultureTypes** — Hunting → *Rimworld*, Nomadic → *Starfarers*, Naval → *Orbital*.
- **governments** — despotism → *Conqueror's Dominion*, oligarchy → *Elder Council*,
  thaumocracy → *Gifted Theocracy*, yeomanry → *Homesteader Clans*.

Everything not listed inherits `CORE_VOCABULARY`. Goods: start with the generic Astral Goods
catalogue (`goods: {}`, `commodityFor: {}`) and add one or two flavored renames during
implementation only if a catalogue name clashes with the register.

### 4.2 Development and eras

Band: `min: 30, max: 100, baseline: 64, spread: 14`, `feral: { min: 3, max: 28 }` — a street-level
to post-scarcity spread, wider and lower than Trek's 44–100, because the Rim is meant to be
lawless and half-feral.

`COSMIC_SUPERS_ERAS` (new ladder in `src/data/development.ts`, read via
`pack.development.eras`):

| Level | Era |
|---:|---|
| 1 | Feral Tribes (TL0) |
| 10 | Industrial Underworld (TL2) |
| 24 | Atomic Age of Capes (TL3) |
| 34 | Orbital Watch (TL3+) |
| 44 | Interstellar Age (TL4) |
| 54 | Galactic Community (TL4+) |
| 66 | Cosmic Concord (TL5) |
| 78 | Post-Scarcity Transcendents (TL5+) |
| 90 | Celestial Ascendant (TL6) |

### 4.3 Organizations

Packages and name patterns for the archetypes above; the patterns carry the tone:

- Hero League: `["The {name}", "{name} League", "Guardians of {name}"]`
- Peacekeeper Corps: `["{name} Corps", "{name} Peacekeepers"]`
- Bounty Guild: `["{name} Bounty Guild", "Guild of {name}"]`
- Doomsday Cult: `["Church of {name}", "Order of the {name}"]`
- Shadow Bureau: `["{name} Bureau", "The {name} Directive"]`
- Watchers' Circle: `["Circle of {name}", "Watchers of {name}"]`
- Hero League package: "League HQ"; Peacekeeper Corps: "Corps Citadel"; Watchers' Circle:
  "Watchstation".

### 4.4 Markers profile

The pack ships a `markers` config from day one (schema per [setting-markers.md](setting-markers.md)):
per-type readings, icon overrides, title templates and legend pools over the 40 classic types plus
the six setting-gated sector-scale types.

- **Gated types retuned for supers** — `listening-array` → *Watch Beacon* ("Sentinel Network of
  {state}"), `sleeper-ark` → *Ark of the Vanished* ("Last Fleet of {culture}"), `quarantine-buoy`
  → *Containment Cordon*, `dyson-fragment` → *Celestial Forge Shard*, `warp-storm` → *Dimensional
  Rift*, `conduit-anchor` → *Jump Nexus* ("Nexus of {burg}").
- **Classic types reread as comics** — dungeons → *Supervillain Lair*, monsterActivity → *Kaiju
  Incursion* (multiplier 1.5), bandits → *Sky Raiders*, ruins → *Dead World Relics*, battlefields
  → *Crisis Sites*, portals → *Dimensional Breach*, mirage → *Holographic Decoy*, lighthouses →
  *Sentinel Buoy*.
- **Family legend pools** carry the tone: `phenomena` leads read as dimensional shear and cosmic
  radiation with codas about watch teams and hero quarantines; `relics` as precursor engines and
  celestials' works; `encounters` as hero/villain activity and bounty flashcasts. ~3 leads and
  2–3 codas per family, mirroring the other packs' pool sizes.
- **Density** — anomaly-reading types slightly upweighted vs Trek (the genre wants a crisis per
  subsector), Rim-lawlessness types (bandits, pirates) at 1.5x; `hill-monsters` and other
  fantasy-only flavor suppressed with `multiplier: 0`.

## 5. Culture set — `cosmicSupers`

`CULTURE_SETS` entry (`max: 100, probability: 5`, matching the sibling astral sets) and a
`getDefaultSet` block with ten original cultures, one name base each:

| Culture | Ancestry register | Base | Dev | Odd | Habitat |
|---|---|---|---:|---:|---|
| Terran Drift (Human) | baseline humans, everywhere | cosmic-terran | 70 | 1.0 | any land |
| Velor Concord (Peacekeeper) | treaty-bound core administrators | cosmic-concord | 84 | 0.85 | hub cells |
| Ashari Dominion (Warrior) | honor-conqueror empire | cosmic-dominion | 82 | 0.9 | harsh worlds |
| Vanir Aeslings (Sky-God) | long-lived godling enclaves | cosmic-skysong | 88 | 0.6 | dramatic terrain |
| Free Ravager Clans (Clan) | nomadic salvage fleets | cosmic-ravager | 55 | 0.9 | any, nomadic |
| Primevane (Hidden) | seeded offshoot, avoids everyone | cosmic-prime | 92 | 0.5 | remote cells |
| Morphics (Shifter) | shapeshifter diaspora | cosmic-morphic | 78 | 0.8 | cosmopolitan |
| Gifted Enclaves (Mutant) | feared power-born minority | cosmic-gifted | 74 | 0.85 | mixed cells |
| Mystic Circle (Sorcerer) | astral-order adepts | cosmic-mystic | 72 | 0.7 | ley/relay cells |
| Synthetics (Machine) | emancipated machine minds | cosmic-synthetic | 90 | 0.7 | any |

Add `cosmicSupers` to `ASTRAL_CULTURE_SETS` so astral renaming, the astral development regime
and `isAstralMap` recognize it. Schema, Create/Options selects and the per-set scenario suite
come free from the registry.

## 6. Name bases — shipped

Eleven modules in `src/data/name-bases/`, mirroring the trek/verse family shape: **cosmic-core**
is the standalone root carrying the shared star-register vocabulary (100+ generic concepts, shared
people), and the ten species bases `extend` it with their own places, lexicons, people, patterns
and polities. Each is self-sufficient for semantic naming — the core fills gaps.

Registration: `IDS` + `NAMES` + `BASE_ID_ALIASES` in `src/data/name-bases/index.ts`, legacy
entries at `i: 81..91` in `getDefaultNameBases()` (RPG bases renumbered to `92..102`), and the
ids in `ASTRAL_BASE_IDS`:

| Base | Legacy id | Register |
|---|---|---|
| cosmic-core | `SUPCC` | shared star-register root |
| cosmic-terran | `SUPTE` | frontier drift humans |
| cosmic-concord | `SUPCO` | Latinate peacekeeper administrators |
| cosmic-dominion | `SUPAS` | guttural honor-conquerors |
| cosmic-skysong | `SUPGE` | rolling sky-god epithets |
| cosmic-ravager | `SUPRV` | rowdy salvage-creole ports |
| cosmic-prime | `SUPPR` | serene ancient offshoot |
| cosmic-morphic | `SUPMP` | liquid shapeshifter diaspora |
| cosmic-gifted | `SUPMU` | urban-coined mutant quarters |
| cosmic-mystic | `SUPMY` | arcane veils and sanctums |
| cosmic-synthetic | `SUPSY` | lettered machine designations |

## 7. Delivery phases

- **P1** — this plan, reviewed. ✅
- **P2** — name bases + `cosmicSupers` culture set + registry entries; tests
  (`name-bases.test.ts` content rules, `cultures-generator` set tests, semantic set scenarios). ✅
- **P3** — the pack file (vocabulary + `markers` profile), `COSMIC_SUPERS_ERAS`, organizations
  config, `SETTING_PACKS` registration, `settings.test.ts`/`vocabulary.test.ts` additions, wiki
  section. ✅
- **P4** — calibration pass on a generated sector. ✅
  `cosmic-supers.scenarios.test.ts` generates a sector on the pack and pins: habitable-system
  share above half with mean habitable population 0.4–2B and mean capital 2–20B (a mid-weight
  galaxy — modest hubs, no monster capitals); living cultures inside the 30–100 band with spread
  ≥ 15; and patterned factions named in the comic register.

## 8. Calibration touch-up shipped with P4

Sector faction naming ignored pack patterns (`generateFactionName` never read
`organizations.namePatterns`; its archetype argument was unused). It now consults the active
pack's patterns for the faction archetype first — `Guardians of {name}`, `{name} League`,
`{name} Corps`, `Church of {name}`, `{name} Bounty Guild`, `The {name} Syndicate`,
`Horde of {name}` — and falls back to the category naming when a pack defines none. Packs that
ship patterns (Trek, Grimdark) gain their own register on the sector map; fantasy is unchanged.
- **P4** — calibration pass on a generated sector (population bands, development spread, faction
  mix) and any vocabulary touch-ups.

## 8. Out of scope (candidate follow-ups, not this plan)

1. **Power tiers** — a street-to-abstract axis on characters, where one cosmic-tier being can
   outweigh a formation. Needs hero-sheet model work; the vocabulary only gestures at it.
2. **Artifacts as map objects** — Infinity-Stone-like McGuffins the history generator scatters
   and factions hunt. Factions have `relics`; a visible, movable McGuffin layer is new model work.
3. **Hero teams as formations** — 3–7 named individuals as a battle unit; depends on character
   and faction machinery beyond this pack.
