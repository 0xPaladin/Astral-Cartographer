# Astral Cartographer

> **Science fiction star-sector cartography and interstellar worldbuilding for Azgaar's Fantasy Map Generator.**

---

## Overview

**Astral Cartographer** reimagines Azgaar's Fantasy Map Generator as a procedural science-fiction star sector map tool. Rather than replacing FMG's proven generator and editing workflows, Astral Cartographer maps the core domain into interstellar space:

| Fantasy Map Generator | Astral Cartographer |
|---|---|
| Landmass & coastlines | Sector dust, starfields, and void rifts |
| Elevation & mountains | Star density, Gravity Shoals (`dustDensity`), and Nebulae (`lakes`) |
| Rivers & routes | Hyperspace Currents (`rivers`), hyperlanes, trade corridors, and warp gates |
| Burgs | **Star systems** |
| States | Interstellar empires, federations, and syndicates |
| Cultures & religions | Species, civilizations, and philosophical creeds |
| Provinces | Galactic sectors |
| Relief & parchment styles | Star charts, sensor scans, and astrophysics overlays |

## Integrated Content

### Name Bases
38 science-fiction name bases built directly into core data (`src/data/name-bases.ts`):
- **AstralTrek**: `Trek Core`, `Trek Terran`, `Trek Continental`, `Trek Synthetic`, `Trek Logician`, `Trek Star-Kin`, `Trek Honor`, `Trek Directorate`, `Trek Mercantile`, `Trek Dominion`, `Trek Collective`
- **Astral Imperium**: `Imperium Core`, `Imperium Marches`, `Imperium Noble`
- **Grimdark**: `Grimdark Core`, `Grimdark Gothic`, `Grimdark Iron`, `Grimdark Machine`, `Grimdark Void-Elf`, `Grimdark Corsair`, `Grimdark Greenskin`, `Grimdark Swarm`, `Grimdark Ruin`, `Grimdark Caste`
- **Verse**: `Verse Archilect`, `Verse Archon`, `Verse Elysian`, `Verse Solari`, `Verse Accord`, `Verse Hegemony`, `Verse Mi-Go`, `Verse Huijhoh`, `Verse Crysik`, `Verse Echani`, `Verse Syndicate`, `Verse Xothian`, `Verse Frontier`, `Verse The One`

Each base provides rich pools of star system designations, planetary bodies, and polity names.

### Culture Sets
Five dedicated science-fiction culture sets available directly from the Cultures generator dropdown:
- **AstralTrek** (`astralTrek`): Space-opera coalition worlds, alien star-empires, honor-clans, synthetic intelligences, and cybernetic collectives (10 cultures).
- **Astral Imperium** (`astralImperium`): High Imperial core worlds, marchwardens, noble houses, naval castes and client worlds (10 cultures).
- **Grimdark** (`grimdark`): One decaying human gothic imperium alongside void-elves, corsairs, greenskins, tomb dynasties, bio-swarms, warp-sworn hosts, deep-kin, and caste enclaves (9 cultures).
- **Verse** (`verse`): Celestial superpowers, Ancient interstellar civilizations, panhuman independents and thralls (26 cultures).
- **Cosmic Supers** (`cosmicSupers`): A superhero sci-fi galaxy — terran drifters, peacekeeper concords, warrior dominions, sky-god enclaves, ravager clans, hidden offshoots, shapeshifters, gifted enclaves, mystics and synthetics (10 cultures).

Each set generates distinct cultures with habitat scoring callbacks mapped to star-map preferences. All five sets are fully supported by options schema validation and persistent option pinning. See [Culture sets](Culture-sets.md) for the full lists.

### Setting Packs

The Create panel's **Setting** select changes the fiction around the rules:
Astral Trek (the default), Astral Imperium, Verse, Grimdark, **Cosmic Supers**, and the catalog-default
Fantasy, alongside the system-level **Near-Future Colonies** and **Sword & Planet** packs used by
3D star systems. Every pack supplies display vocabulary (skills, ranks, structures, charters, virtues),
goods renames, kingdom commodity overrides, population scaling, and development bands
with custom era ladders. Cosmic Supers reads the galaxy as a superhero sci-fi comic: hero leagues,
peacekeeper corps, doomsday cults and kaiju incursions over a scum-and-villainy Rim. See [Setting packs](Setting-Packs.md) for the complete specification.

### Sector Expansion Model

Sector charts generate their peoples and empires with a sector-specific political model instead of the
fantasy-terrain expansion used by base FMG:

- **Cultures** spread by expansionism over populated cells; their centers are placed by a seeded
  attribute-independent spread with the usual spacing rule, and habitat sort functions, goods bonuses,
  biome and terrain costs do not steer them. Culture `type` remains as metadata for rosters, emblems and
  UI, but does not affect expansion.
- **Empires** expand by expansionism-driven step cost with no biome, river-penalty, type, culture or
  population costs. Deep void can be crossed at a fixed cost for every type, but void cells are never
  claimed as territory.
- **Hyperspace Currents** is an option under **Create → Sector Civilizations**, on by default. When on,
  rivers act as natural hyperspace currents: expansion along river cells is discounted in both directions
  in proportion to river flux (normalized to the 90th percentile of positive river flux, with
  `CURRENT_MIN_FACTOR = 0.5` at or above that reference). When off, expansion is pure expansionism and
  reads no river data; rivers, currents and hyperlanes still exist for travel and visuals. The option
  affects political expansion only.
- Sector premise rules (`oneCulturePerEmpire`, `oneEmpirePerCulture`, `atWar`, `dominantPower`,
  `neutralZone`) compose with this model unchanged.

The model is saved on the map as `options.map.politicalModel` (`"sector"` or `"standard"`) and the
currents choice as `options.map.sectorCurrents`, so Save/Load Sector, `.map` reloads,
`States.regenerate()` and `Cultures.recalculate()` keep the same rules. Planet worlds opened from a
sector are reset to standard base FMG generation for their own surface civilizations. See
[`docs/plans/sector-generation-path.md`](../plans/sector-generation-path.md) for the implementation
plan and tests.

### Sector Premises

The **Premise** fold under **Create → Sector Civilizations** layers a political situation on top of the counts: one culture per empire, one empire per culture, a share of empires at war, a dominant land share, or an unclaimed neutral zone between the largest powers. Presets (**Neutral Zone**, **Besieged Sector**) fill the controls and can be edited into a custom mix. Premises are setting-agnostic — the pack still supplies the peoples and vocabulary — and the ruleset travels in recipes and `.map` envelopes. See [Premises](Premises.md) for every rule and how it blends with the counts.

## The mapping — polities, sectors and star systems

The content is only half the mapping. The other half is what FMG's own words become on a star map, and it is applied **on demand**, not during generation: a world stays a fantasy world until the author asks for it.

### Applying the naming

_Options_ → _Tools_ → **Astral Names** (or the "Apply Astral Naming" command in the omnibar) does three things:

- **the polities get their words** — a state's word comes from the `polities` group of its own culture's base, so a Trek state becomes a "United Federation", a Grimdark one a "Compact", and Verse factions take their respective polity forms. A state whose culture names from a stock base keeps FMG's own word, so a mixed map keeps each people's register.
- **the polities are named by the system that holds them** — a state takes the name of its capital, with no fantasy suffix. "Gant", not "Gantia".
- **the provinces become sectors** — "Gant Sector", "Yaxford Reach", "Aulacurus Belt".

The words are picked by a hash of the name, so a polity keeps its word between regenerations, and applying the naming twice changes nothing the second time.

### The star classes

A burg is a star system: a star with a class, a population, and the installations that make it what it is. The class is not a ladder rung but a **roll**: seeded by the map and the burg, drawn from the standard spectral distribution, so a system keeps its star across opens, edits and save/load.

- **Below the core threshold** the roll is the standard astro distribution — a red-dwarf galaxy, with the comfortable stars behind it and the exotic ones rare:

| Class | Star | Chance |
|---|---|---|
| M | red dwarf — flare-lit, tidal-locked, nobody's idea of a home | 76.6% |
| K | orange dwarf — hardy, long-lived | 12.0% |
| G | yellow dwarf — the Sun-like homeworld, the most habitable there is | 7.6% |
| F | white-yellow star — bright and comfortable | 3.0% |
| A | white star — hot and brilliant | 0.6% |
| B | blue giant — spectacular, and short-lived | 0.13% |

- **At or above the core threshold** the roll narrows to the habitable band, and the busy worlds sit on the comfortable stars: **G 45%, K 30%, F 25%**.

Every reading of a burg — the chart marker, the tooltip, the editor, the generated readout — asks the same seeded question, so they can never disagree. A population edit within a band changes nothing; crossing the threshold rerolls the star. The threshold is **10 population points** on fantasy maps (10,000 people at the default units), and each Astral setting sets its own point threshold: 10 for Astral Trek, 8 for Imperium and Verse, 6 for Grimdark.

### System population

FMG's burg population is a **population point**, not a head count. In Astral, each sci-fi setting maps points to system people with `peopleAtOne × points²`, so outposts stay small while core worlds reach billions:

| Setting | People at 1 point | Median system | 90th percentile | Largest |
| :--- | ---: | ---: | ---: | ---: |
| Astral Trek | 20,000,000 | 387M | 2.36B | 52.5B |
| Astral Imperium | 40,000,000 | 775M | 4.73B | 105B |
| Verse | 100,000,000 | 1.94B | 11.8B | 263B |
| Grimdark | 60,000,000 | 1.16B | 7.09B | 158B |

An average system with a habitable world holds about a billion people in Astral Trek, and a state
capital about ten billion. Systems with no habitable world — 24–29% of systems — keep only **5%** of
their points' people (`VOID_POPULATION_SHARE`), as stations, belts and outposts. Habitability is derived from the same seeded system roll the System Editor opens (core worlds and capitals forced), cached per burg; an optional `burg.habitable` flag overrides it and is journaled as `setHabitable`. Population summaries, economy and the shell's population edits all apply the share and invert it.

Fantasy keeps the map's population units. States and provinces sum the system people of their burgs; with a system scale the rural cells add no separate count, and the change-population dialog scales the systems themselves. The System Editor shows the setting's system people; a fully **Auto** system (Auto regime and Auto core worlds) writes back to the underlying points, while every explicit regime or explicit **One/Several** core choice is calculated from the system's regions, belts and structures. The economy, armies and kingdom sheets keep the fantasy point scale. The Units Editor hides the fantasy **1 population point** row when a setting supplies a system scale. The design is in [system-population.md](../plans/system-population.md).

#### Which population field you edit

A system is **top-down** only when both its **Regime** and **Core Worlds** are **Auto**. Choosing any explicit regime (Near Future, Sword & Planet, Sector Imperial, Remnant) or any explicit One/Several core count makes it **bottom-up**.

- **Auto regime + Auto core worlds — top-down.** The sector burg is the budget. Edit **Population** in the Edit System dialog, then spread it with **% Pop**:
  - **Planets / Moons:** edit each world's **% Pop**.
  - **Belts / Structures:** edit each habitat's **% Pop**.
  - **Regions:** edit each region's **% Pop** inside its world.

  Every head-count column and the sector/system totals are calculated and read-only. Editing one share rebalances the others so worlds, belts and structures always total 100%, and each world's regions total 100%.

- **Any explicit regime or One/Several cores — bottom-up.** Head counts are the authored values. Edit **Population** directly:
  - **Regions** in the World Regions editor or the System Regions editor.
  - **Belts** in the System Belts Editor.
  - **Structures** in the System Structures Editor.

  A world's population is the sum of its regions, the system population is the sum of its worlds, belts and structures, and the sector burg follows that system total when you return to the sector. Population columns everywhere else, the sector total, and every **% Pop** column are calculated and read-only.

The installations become the system's own: every inhabited system has a tiered **spaceport** (outpost for villages and hamlets, station for towns, major for cities and capitals; population bands fill the gaps), a citadel a **bastion**, a plaza a **civic core**, a shanty a **drift**, a temple a **shrine**, walls are **shielding**. The legacy water-port flag remains a military **shipyard** (`shipyard` trait, fleet homeports and chart fact). Inhabited systems seed a `spaceport` development with the derived tier on their homeworld region; the chart tick, Star Systems overview and System Editor installation tooltip show the tier. The rule lives in `src/model/physical/astral-spaceports.ts`; see [`docs/plans/astral-spaceports.md`](../plans/astral-spaceports.md).

**Developments** are the editable layer behind those installations. Open **System Level Editors → Developments**, use the **Developments** chip in the Editors tab, or click the **Developments** count in a region, belt or structure row. A development can be anchored to a region, a belt, an existing structure, a body orbit or a star orbit, and works with or without a kingdom settlement. Region, belt and structure hosts that disappear are marked with a ⚠ orphan warning.

The system dialog shows only installations that actually exist, derived from active developments with the old FMG flags as a fallback. Clicking any visible installation opens the system’s Developments Editor. **Adopt legacy** in that editor converts the old building flags into development records once, so existing maps can be migrated without changing their icons.

Each development also has an optional **Settlement** link. **Link** associates it with an existing kingdom settlement structure; **Create** builds the suggested structure (validating the settlement, free lots, water border and capital-only rules) and links the new instance. The link is descriptive only — the development does not apply the structure's bonuses a second time.

The development catalog now includes a template for every Pathfinder settlement structure except `rubble` (which is a lot state). The new templates carry starting economy-effect profiles for the system ledger work described in [development-economy.md](../plans/development-economy.md). Resolved development effects are registered per system from active, parked, saved and unopened systems and now feed the non-market `SystemEconomy` ledger — productivity and flat capacity, corruption/friction, population/infrastructure/garrison/station/general upkeep, unrest, access and stockpile days. Market worlds stay on the FMG market ledger. The System Capacity dialog and CSV list the per-development contributors, and the Developments Editor shows each row's effect and the system total. Development names follow the active setting pack — pack overrides, then the shared sci-fi core, then the linked settlement structure's name, then the catalog name — while authored custom names are preserved; for example Astral Trek reads smithy/tannery as **Machine Shop** / **Synthetics Plant**, Grimdark as **Manufactorum** / **Corp-Rendering Vat**, and fantasy keeps **Smithy** / **Tannery**.

### Astral Goods, Currency & Trade

The optional **Astral Goods** catalogue swaps the standard fantasy goods table for 32 sci-fi & post-scarcity commodities while running on the stock FMG + Living World economy (`Goods`, `Output`, `Markets`, `Production`, `Trade`, `Accounts`, `Prosperity`, and Public Works) plus sector-level domestic autarky:

- **Sci-Fi & Post-Scarcity Currency**: Entering Astral view switches `options.map.units.money.unit` from `uncia` (`🟡`) to **`credit`** (`⚡`) for standard interstellar maps or **`exajoule`** (`💠`) when the map is predominantly post-scarcity (with `credit`, `energy credit`, `exajoule`, and `quantum` selectable in the Units Editor). Economy tooltips (`EconomyTerms`), Living World news, and UI badges follow the active money unit.
- **32 Calibrated Commodities (`1–24` Scale) & Sector Autarky**: Measured in metric tons (`ton`) on the same `1–24` value scale as stock FMG (`Basic Rations & Organics` `1` up to `Matter Compiler Matrix` / `Exotic Circuitry & AI Cores` / `Immortality Tech` `24`), keeping `MAX_DEPOSIT_VALUE`, `Military.UPKEEP_COST`, `Prosperity`, and Living World project costs in 1:1 mathematical alignment. Carriage is calibrated by bulk and tech tier (`value / carriage < 8` keeps low-tech/bulky staples local or neighboring-system range; compact high-tech goods cross sector-wide). Includes primary output across both terrestrial biomes (`1–12`) and planetary exo-biomes (`13–27`).
- **Sector-Level Domestic Autarky (`sector-autarky.ts`)**: Spacefaring systems do not haul everyday food, common metals, basic tooling, or conventional ammo across light-years unless disrupted:
  - **Consolidated `domestic` Staples**: `Basic Rations & Organics` (`tl0`), `Common Metals & Feedstock` (`tl1`), `Basic Consumer & Tooling` (`tl1`), and `Conventional Munitions` (`tl3`) are stripped from decorative Voronoi rural cells (`stripDomesticRural`), leaving only exotic deposits on the map.
  - **Zero-Carriage Local Self-Supply & Factory Feedstock**: At the start of each economy run (`applySectorAutarky`), each star system covers its baseline `food`, `utilities`, `construction`, and (`TL3+`) `military` survival demand locally. Market polities record that as `DEAL_KINDS.kept` deals; command and post-scarcity polities add it to the system's production so `CommandOrders` remains the only allocation path. Every mode receives a capped, non-sellable `domesticReserve` (`2.5` units/worker) for local workshops.
  - **No Basic Imports for Wants**: When `100%` of needs are met, `spendOnWants` skips `domestic` goods so discretionary spending goes strictly to specialized, advanced, and luxury offworld goods.
  - **Crises, Pillage & Low-TL Deficits**: Food-crisis world tags (`tomb-world`, `hostile-biosphere`, `radioactive-world`, `terraform-failure`, `urbanized-surface`, `bubble-cities`, `quarantined-world`, `refugees`, `doomed-world`) or `pillaged` cells cut food autarky to `0.35×` (`0.2×` floor); conflict/collapse tags (`battleground`, `civil-war`, `feral-world`, `societal-despair`), `shattered` regimes, or `pillaged` cells cut industrial autarky to `0.45×`; and `< TL3` systems cannot self-supply `Conventional Munitions`. Those shortfalls drive real short-haul relief and munitions trade.
- **Tech-Level Gating & Real Deal-Driven Post-Scarcity**: Commodities are gated by `TL1`–`TL5+` development thresholds (`6`, `24`, `34`, `54`, `78`, `90`). Post-scarcity systems (`development >= 90`) use VI/compiler automation in `Production` and manufacture `Matter Compiler Matrix` and `Esoteric Circuitry & VI Cores` to satisfy consumer `Prosperity` and `Military.getEquipped` organically through real `pack.deals` rather than hardcoded overrides.
- **Astral Public Works & Improvements**: All 13 Living World `PROJECTS`, `province.improvement` primary boosts (`Output`), and `forge`/`armory` manufacturing boosts (`Production`) map natively to Astral goods (`Biosilo & Hydroponics Array`, `Hyperlane Relay & Transit Corridor`, `Orbital Starport Berths`, `Planetary Defense & Shield Grid`, `Orbital Fleet Anchorage`, etc.), and post-scarcity fiscal policy (`living-fiscal.ts`) drifts toward low corruption and low poll levies.
- **On-demand & View Mode Toggle**: Entering Astral view switches to the Astral Goods catalogue and currency (and exiting restores the previous fantasy catalogue and unit), and the Goods Editor includes a toggle button to switch catalogues on demand without breaking map serialization.

### Economy modes

Astral maps can read the same goods, markets and routes through three per-polity ledgers. The setting supplies a default and the States editor can override each polity:

- **Market** — credits, prices, taxes and treasuries. Fantasy, Sword & Planet and Near Future stay here; so do neutral lands, anarchies and small frontier polities on every map.
- **Command** — no domestic credits. Each system produces **capacity**, pays its own **local upkeep** and **friction**, and sends its **net** to the polity. The polity spends the pool by budget priority; there is no central allocation back down. A local shortage lowers **access** and raises **unrest**. A **stockpile** holds output; **empire size** raises project/policy costs and lowers cohesion.
- **Post-scarcity** — the same system pool with higher profile access floors, broader wants and a large strategic output stockpile.

Astral Trek and Verse default to `mixed`: post-scarcity cultures run post-scarcity, the rest command. Imperium and Grimdark default to command. A command polity's external trade with market polities uses a separate **hard currency** reserve; partner tariffs and embargoes are boundary friction, never domestic credits. In the state's Economy dialog, top cards show **Economy**, **State size** (log-scaled population plus systems, colonies, and districts), **Population**, **Net pool**, **Upkeep**, **Supply security**, **Prosperity**, **Unrest**, and **Hard currency**, while **Administration** raises the State Size threshold and cuts non-market corruption and **Infrastructure** reduces system reach friction and boosts variety (with an **Access** bar in **Budget priorities**). A non-market system opens a **System Capacity** dialog instead of Burg Economy: top cards cover people, productivity, gross, friction, distributable, local upkeep, net, shortage, stockpile, prosperity and unrest, followed by a **Friction & Upkeep** waterfall with editable custom **Adjustments** and a **Prosperity** panel (color-coded **Comfort**, **Variety**, **Profile**, and indented **Unrest** drivers). **Wealth** reads as a dash (`—`). State Size Profile defaults are editable in **Editors → States → State Size Profiles**. Non-state [Organizations](Factions.md) use unified **Pathfinder 1e Downtime** (`gp` and the 5 Capitals, `Take 10 Day` / `Roll Day`, scale `1×–10000×`, unlimited buildings per site, editable corruption & stability) across both market and non-market states. See the [Economy wiki](Economy.md#economy-modes-astral) and [`astral-system-economy.md`](../plans/astral-system-economy.md).

### Sci-Fi Development Spread & Post-Scarcity Regimes

Entering **Astral** view automatically swaps `options.map.eras` to the 11-tier Tech Level scale (`TL0 Neolithic` at `1` through `TL5 Galactic` at `78`, `TL5+ Post-Scarcity Transhuman` at `90`, and `TL6 Singularity Architect` at `97`) and applies a node-based interstellar development spread (`Development.generateAstral()`). Leaving Astral view restores the previous eras, culture baselines, and development map.

- **Post-Scarcity & Havens (`VRARC`, `VRSOL`, `VRACN`, `VRELY`, `VRCEL`, `TRKSY`, `TRKCO`)**: Celestial and transhuman cultures anchor at `90–100` (`TL5+ / TL6`), uplifting secondary systems and Haven enclaves with a high technological floor (`80–98`) and `2×` seasonal Living World uplift for liberated worlds.
- **Verse Stratified Suppression (`VRHEG`, `VRMIG`, `VRHUI`, `VRGRY`)**: Advanced core systems stand at `TL5` (`78–92`), managed subject hubs at `TL4` (`54–65`), and subject worlds follow the canonical suppression distribution (`20% TL0`, `70% TL1`, `10% TL2`), with rural subject cells capped at `TL2` (`32`) during Living World diffusion.
- **Feral & Unclaimed Space**: Unclaimed systems roll against the Feral Settlement table (`20% TL0`, `50% TL1`, `10% TL2`, `10% TL3`, `8% TL4`, `2% TL4+/TL5`).
- **Standard Interstellar (`astralTrek`, `grimdark`, Independents, converted fantasy maps)**: Development scales by system role (Capital/Core, Shipyard/Conduit, Bastion/Civic Core, or isolated Fringe).

### The Star Systems overview

_Options_ → _Tools_ → **Star Systems** lists every system on the map with its class, its people and its traits; clicking a row zooms to it. In the browser console, `Astral.systems()` returns the same list as data.

### The System Editor

Clicking a star on the chart opens the **System Editor** — the burg read as a system. Rename it,
grow or shrink its population (the class and the star follow), inspect its installations — spaceport,
bastion, shielding, civic core, shrine, drift — make it an empire's capital, move it, or strike it
from the chart. In the Astral view it is the only dialog a system has; the Burg Editor stays where
it belongs, in Standard view. Every write is a burg write, so the world stays one world.

The dialog keeps the star picture and the identifying rows at the top; everything below is a
tabbed view. **Overview** carries the world tags and the generated star/planet readout, and the other
tabs — **Planets**, **Moons**, **Cultures**, **States**, **Routes**, **Portals** — embed the same
tables, filters and toolbar buttons as the standalone system editors (which remain openable
individually from the Editors tab). The editor tables read the system's model, so opening a tab
hydrates it silently — the sector map stays put behind the dialog, and edits made there survive
the next time you enter the system.

#### The world tags

**World tags** are the two brief tropes that say what a system is about, after the world-tag tables of
*Stars Without Number* and its Observatory supplement, rewritten in generic wording so no source
setting leaks through. "Desert World torn by Civil War" is exactly the kind of reading a pair is
meant to produce — and each tag carries its own **Enemies, Friends, Complications, Things and
Places**, the raw material for adventures, formatted in the editor.

**The catalog** (`src/data/world-tags.json`) holds all 114 tags of the two source tables: the Revised
edition's d100 table plus the Observatory's fourteen additions (Artistic, Deceptive, Fashion, Fusion,
Honorable, Liberal, Obsessed, Peaceful, Progressive, Recovering, Taboo, Tourist Attraction, Unusual
Custom and Violent). Every tag carries a stable kebab-case **id** — the only thing a save stores,
never renamed — a display **name**, a **group** (danger, economy, environment, mystery, politics,
society) for the pickers, and five lists of at least two entries each. Renames kept the concept but
dropped the proper nouns: Area 51 → Hidden Contact, Unbraked AI → Unbound AI, Pretech Cultists →
Relic Cultists, Mandate Base → Old Imperial Remnant, Exchange Consulate → Banking House, Perimeter
Agency → Tech Wardens, Preceptor Archive → Knowledge Archive, Psionics * → Psychic *, Misandry and
Misogyny → Gender Hierarchy. A content test fails if any source jargon ("pretech", "the Silence",
"the Mandate"…) survives anywhere in the catalog.

**Conflicts** — twenty-three opposing pairs, stored on both sides — never share a system: Psychic
Fear ↔ Psychic Worship, Xenophiles ↔ Xenophobes, Trade Hub ↔ Out of Contact, Peaceful ↔ Violent,
Anarchists ↔ Tyranny, Post-Scarcity ↔ Feral World, Utopia ↔ Tomb World, and their kin. No roll
produces a conflicted pair, and each picker hides the other slot's tag and its conflicts, so every
pick is a legal pair.

**Requirements** — fifteen tags roll only onto charts that can support them. Each requirement is a
fact read from the system's burg and its cell:

| Fact | Reads |
|---|---|
| `anomaly` | an anomaly marker on the system's cell or within a short hop |
| `border` | a neighboring cell belongs to another empire |
| `capital` | the system is a state or province capital |
| `highTech` | development 78 or higher |
| `junction` | three or more hyperlanes meet here |
| `lowTech` | a 25-point development gap to the next system |
| `outpost` | below the core threshold and no capital |
| `shipyard` | the system has a shipyard |
| `unstable` | the empire is at unrest 2+ or war alert 3+ |

So Major Spaceyard needs a shipyard, Trade Hub a junction, the hegemon trio and Cultural Power a
capital, Civil War, Revolutionaries and Warlords an unstable empire, Post-Scarcity high technology,
Tomb World and Outpost World a small outpost, Shackled World a technology gap, Battleground a border,
and Hostile Space an anomaly in reach. A chart that fits nothing still rolls from the full catalog,
and picking from the pickers is never gated — the requirements shape rolls, not the GM's hand.

**The pair.** A system reads a **seeded pair** derived from
`{mapSeed}/astral/worldtags/{burgId}` — the seed is the storage, like the star class, so the same
system reads the same two tags on every open, save and load, and an old map gains tags the moment it
opens. Nothing is stored until you roll or pick: **Roll** draws two distinct tags from the eligible
pool; picking writes the pair through the `Burgs` model. Either saves two catalog ids on the burg and
rides the edit journal, so a rebuilt world keeps the tags its GM chose.

**The surfaces.** The System Editor shows the pickers — the catalog by group — over the formatted
readout; the Star System Inspector Card captions both names over the same readout behind a roll icon;
the Star Systems overview lists the pair per system, and its search matches tag names. The design
lives in [`docs/plans/world-tags.md`](../plans/world-tags.md).

#### System hooks (Reasons)

Every star system also gets **one hook** — shown in the UI as its **Reason** — answering *why this system is on the chart* (what it produces, holds, teaches, remembers, or hides), distinct from world tags (*what it is like there*).

**The catalog** (`src/data/system-hooks.json`) holds 79 generic hooks across ten groups (`production`, `trade`, `military`, `governance`, `faith`, `knowledge`, `heritage`, `society`, `environment`, `shadow`), with no proper nouns or source jargon.

**Chart facts, anomaly boosts, and quotas.** Rolls read the shared chart facts in `src/model/astral/chart-facts.ts` (including `stateCapital` / `provinceCapital`, `core`, `war`, `independent`, `temple`, `bastion`, `market`, `minority`, `founder`, and `habitable`), multiply roll weight `4×` when a matching anomaly family sits within reach, and enforce institutional caps (`state`, `religion`, `culture`, or `sector` scopes). At least 29 uncapped requirement-free hooks ensure every system resolves a reason.

**Single-pass determinism.** Unset systems roll in a fixed pass (`population` descending, `id` ascending) after all stored GM picks are pre-claimed against quotas. **Stored hooks never shift**; when a GM rolls or picks a capped hook on one system, neighboring derived hooks recompute deterministically around the claimed slot. Rolling or picking writes `burg.systemHook` through `Burgs` and rides the edit journal; GM picks are never gated by requirements or caps.

**The surfaces.** The **Star Systems** overview adds a **Reason** column (icon + name), plain-text search matching hook names, and a CSV column; the **System Editor** adds a **Reason** block above **Tags** with a **Roll** button and grouped selector (with **Major Exporter** dynamically naming the system's leading produced good); the map tooltip includes the hook name after the star class. The design lives in [`docs/plans/system-hooks.md`](../plans/system-hooks.md).

**Driving system interiors.** When entering or hydrating a sector star system (except `Sol` presets and standalone systems), the system's **Reason** and two **World Tags** automatically seed its unlocked orbital **Stations** (`shipyard`, `citadel`, `trade_hub`, `habitat`, `mining`, `research`, `waystation` — up to 3, with tag upgrades merging into matching stations), location-anchored **Developments** (merged alongside legacy installation flags across primary/secondary regions, stations, belts, and void-system fallbacks, using the shared catalog including `agricomplex`, `academy`, `observatory`, `archive`, `detentionComplex`, and `ruinSite` — up to 5), and **Organizations** (resolved through `CORE_ORGANIZATION_ARCHETYPES`, `CORE_ORGANIZATION_PACKAGES`, and the active setting pack — up to 4 primaries plus branches). Picking or rolling either Reason or Tags immediately regenerates unlocked stations, developments, and organizations on active, parked, and cached sector systems while preserving every user-locked edit (`lock: true`) and explicit deletion (`removed: true` tombstone). See [`docs/plans/hooks-drive-systems.md`](../plans/hooks-drive-systems.md).

The Display tab's Sector Layers chips toggle the chart layers (**Population**, **Gravity Shoals**, **Nebulae**, **Currents**, **Systems**, **Megaships**, **States**, **Sectors**, **Borders**, **Zones**, **Hyperlanes**, **Networks**, **Military**, **Factions**, **Characters**, **Anomalies**, **Labels**, **Sensor Grid**, and **Scale Bar**).

The Sector **Editors** panel groups tools into four sections:
- **States**: **Star Systems**, **States**, **State Size Profiles**, **Galactic Sectors**, **Diplomacy**, and **Fleets & Armies**.
- **Infrastructure & Anomalies**: **Hyperlanes**, **FTL Networks**, **Megastructures**, **Production Chains**, **Anomalies**, and **Zones**.
- **Peoples**: **Species & Cultures**, **Namebase Editor**, **Creeds**, **Organizations**, **Characters**, and **Emblems**.
- **Presentation**: **Units & Scale**, **Labels**, **Rulers**, and **Data Charts**.

#### What the dialog shows

Below the form, the world tags describe the system and two tables present its generated astronomy.

**Star** — one row per star: the primary first, then any companions, each with its spectral class
and luminosity class (`G V` reads as a main-sequence yellow dwarf; companions, which the source
never rolls a class for, show `—`), mass in solar masses, luminosity in solar luminosities and —
companions only — the binary separation in AU and the orbital period in years. A colour dot beside
each class matches the chart's marker colour, and a companion's tooltip carries its mass ratio.
Under the table one line sums the system up: the total mass, the **snow line** — the radius beyond
which water condenses as ice, $2.7 \cdot \sqrt{L}$ AU, the divide between the rocky inner worlds and the gas
giants — the planet count, and a "Habitable candidate" tag when a lone F/G/K main-sequence star
earns it.

**Planets** — one row per planet, named by Roman numeral ("Kessel I"), with its type, orbit,
radius, surface gravity, temperature band, atmosphere, water cover, habitability and moon count.
The tooltips carry the units and the details: the orbital period in days, the temperature in °C,
the habitability index (`HI 1` earthlike … `HI 5` inimical) and the moons' names ("Kessel I a",
"Kessel I b", …). The table scrolls inside the dialog, and a system with no planets is a valid
reading — one "No planets detected" row, while the star table above still renders. Every row ends
with a globe button that materializes that world and opens its surface as the active FMG map; gas
giants, which have no surface to map, are refused with a tip.

#### How the readout is generated

The readout is computed when the dialog opens — never during map generation, never at draw time —
by the astro port in `src/model/physical/astral-system/`. It is a pure function of four inputs: the map
seed, the burg id, the burg's name and its population class.

- **The seed is the storage.** A system's bodies derive from
  `${map seed}/astral/system/${burg id}`, so the same system always reads the same — on every
  open, after every save and load — while nothing at all is persisted: no burg field, no `.map`
  record, no cache. Close the dialog and the generated bodies are garbage-collected with it.
- **The chart's class wins.** The primary's spectral class is the class already rolled for the
  burg, forced onto the generated star and pinned to a main-sequence `V`, so the marker, the
  class line and the star table can never disagree. The astro tables' own spectral weights still
  shape the companions, whose masses, separations (Kepler's third law) and periods roll off the
  star stream.
- **The orbits ride a Titius–Bode ladder** scaled to the system's total mass, capped at ten
  planets. The smalls take the inner slots and the giants the outer ones, with the occasional hot
  giant tucked in close; each world's coarse type — rocky, super-Earth/sub-Neptune, Neptune-like
  or gas giant — comes from its radius.
- **Each world rolls its own detail off its own seed stream** — planet `${seed}/${i}`, moon
  `${seed}/${i}/${j}` — so radius, density, atmosphere, hydrographics and habitability (rough
  black-body physics) never shift because a neighbour was added or changed. The coarse rocky/giant
  split drives each world's physical roll; the generator's own finer pre-classification is what the
  table shows as its type.

Renaming the system relabels its planets without moving a single orbit. A population edit within
the same class changes nothing; crossing a class threshold changes the primary's class and rerolls
the system — exactly as it already recolours and resizes the marker. The full design, port map and
test list are in [`docs/plans/astral-system-details.md`](../plans/astral-system-details.md).

#### Opening worlds

The readout is not just a table. The dialog footer carries a **3D System** button, and every planet
row carries a smaller globe button of its own — both roll the generated system into a place you
can map.

- **The 3D System button** opens the whole system in a Three.js orrery: the star tinted by its
  spectral class, every planet on its Kepler orbit line with sprite labels carrying archetype
  badges and controlling-state colours, and rings on the gas giants. A click focuses a body and
  opens an inspector — classification, gravity, temperature, atmosphere, hydrographics,
  habitability, and for a settled world its population, settlements, spaceports and states.
  A double-click generates that world and lands on its surface.
- **A planet's own globe button** materializes just that world — the full generation pipeline runs
  off the planet's seed with its archetype's climate — and leaves its surface as the active FMG
  map, ready to edit, label and save like any other. Gas giants are refused with a tip, having no
  surface to map.

Both buttons roll the registry from the same seed as the readout (`${map
seed}/astral/system/${burg id}`, the burg's spectral class forced onto the primary), so the table
and the worlds agree one to one. Re-rolling the same system keeps every already materialized
world.

#### Moving between views

The studio boots directly into a three-level scale hierarchy navigated from the top-of-drawer **`Sector ▸ System ▸ World`** scale bar and the floating bottom breadcrumb:

1. **Sector View (Default)** — the 2D Astral star chart styled with `Astral` (`astral.json`) and `AstralTrek` default cultures. Configure `Sector Seed`, one of seven Sector Topologies (`Core Cluster` / `lowIsland`, `Supercluster Sheet` / `pangea`, `Stellar Filament` / `isthmus`, `Twin Arms` / `oldWorld`, `Shattered Drift` / `fractious`, `Its Full of Stars` / `verdant`, `Galaxy Silhouette` / `galaxy`), map pixel size, and `ly / px` scale, or click **Focus on 1 World** to jump directly to a standalone Orogen V2 planet. Sectors default by shape: `Galaxy Silhouette` uses a `1200 × 1200` canvas at `83 ly / px` (about a whole galaxy), while the other shapes fit the screen at `2 ly / px`; both remain editable. `Its Full of Stars` and `Galaxy Silhouette` force every land cell onto the **Temperate deciduous forest** biome before cultures, population and states are generated; `options.generation.biome` can name any other biome for a custom generation.
2. **System View** — entry lands in the **2D System Chart**, with a **`3D Orrery | 2D Chart`** toggle. The chart is the system's political map: claim and culture rings split around every world, moons on leader lines, orbits, the habitable zone and the snow line on the same log scale as the orrery, and a hover tooltip of who holds what. Single-click a star on the chart to open its **Star System Inspector Card** (50/50 **Enter System** + **System Editor** row above a collapsible **Tags** accordion with a roll icon), or double-click a star to enter. In System view, adjust **Force Habitable (HI 1)**, **Planet Count (`Auto` or `0–12`)**, **Orbit Spacing**, and per-planet **Orbit (`AU`)**, then reroll or open any rocky world.
3. **World View (`Planet / Moon`)** — switch **Planet Type** between `Earth-like (Orogen V2)` and five procedural skins (`Martian`, `Lunar`, `Icy Moon`, `Titan`, `Volcanic`), toggle `3D Globe | 2D Map`, and edit civilizations bound from the host star system's `SystemOriginContext`.

In `?legacy=1` mode, FMG's classic top bar exposes **Astral** / **Standard**, **Back to Sector**, **Back to System**, and `FMG.SolarSystem.returnToOrigin()`.

#### The colonized solar system

The System Editor's readout describes the system; the colonized solar system makes it a set of
places. Each rocky planet and moon can be materialized as a full FMG world — a pure fantasy map
in every byte — and the whole system can be toured in the orrery. `SolarSystem` (also on the
console as `FMG.SolarSystem`) is the registry that holds it all: one body per world with its
designation name, surface archetype, Kepler orbit readouts and a snapshot once materialized.

**Archetypes & climate.** Every rocky body resolves to a surface archetype from its
astrophysics — `HI 1` is terran; hot or corrosive worlds are volcanic; cold, wet and toxic worlds
are titan; cold worlds are icy moons; airless rock is lunar; everything else is martian. The
archetype rides on `options.map.geography`, and its absence means terran, so every existing map
and `.map` file behaves exactly as before. Materializing a body syncs the climate to it:
full-globe coordinates, pole-to-equator temperatures that spread narrow under a thick atmosphere
and wide under a trace one, and precipitation scaled from hydrographics. Rivers form everywhere
except the airless, icy and volcanic worlds; enclosed lakes default to lava on volcanic worlds
and to ice under icy moon shells.

**Exo-biomes.** When the archetype is not terran, generation appends fifteen planetary biomes at
`pack.biomes` 13..27 — Basalt Mare, Anorthosite Highlands, Crater Ejecta Ridge, Shadowed Polar
Ice Crater, Ferric Regolith Plains, Oxide Dune Sea, Tharsis Basalt Shield, Polar CO₂/Water Ice
Cap, Smooth Ice Shell, Chaos Ice Matrix, Thermal Lineae Rift, Hydrocarbon Dune Band,
Cryo-Bedrock Plains, Basalt Flood Plain, Sulfur Fumarole/Caldera — classified per cell by
height, moisture, temperature and latitude. Wet, warm martian basins fall through to the
terrestrial matrix, so terraformed coasts grow green inside the red. Biomes 0..12 stay untouched,
and the tables round-trip through vanilla save and load byte for byte.

**Planetary heightmaps & full-globe geometry.** Six templates materialize the archetypes: `globeWorld`
(terran), `lunarWorld` (cratered regolith over dry maria), `martianWorld` (southern highlands, a
Valles Marineris-style rift and Tharsis shields), `icyMoon` (lineae rifts over a smooth shell),
`titanWorld` (dune bands and polar hydrocarbon lakes) and `volcanicWorld` (flood basalts and
calderas). All six templates carry whole-world chance 1 in `WHOLE_WORLD_CHANCE`, and materializing
a body enforces a 2:1 full globe (`mapSize = 100`, `latT = 180`, `lonT = 360`, `lat = 50`, `lon = 50`,
`extents = "whole"`). A `Crater` template tool composes a raised ejecta rim, an excavated bowl and
a central rebound peak, while `smoothSeam` blends the map edges so dry globes stay continuous across
the antimeridian.

**Astronomical radius scaling.** Each celestial body's radius is normalized to kilometers, and its
map distance scale (`options.map.units.distance.scale`) is computed from the physical meridian
($\text{scale} = \frac{\pi R_{\text{km}}}{\text{kmPerUnit} \cdot \text{graph.height}}$). Distances in
miles or kilometers across the globe match the true physical dimensions of the planet or moon.

**Sector polity, culture & religion binding.** When entering a star system from the 2D sector chart, `SystemOriginContext` (burg, primary and minority cultures, state, province, and religion) seeds the system's cradle and colonial hierarchies:
- **Cultures**: The sector burg's primary culture seeds `pack.cultures[1]`—preserving its linguistic name base, shield, ancestry, alignment, and values—while off-world colonies synthesize derived branches linked via `parentCultureId` / `origins`.
- **States & Provinces**: Planetary state limits scale by habitability and regime (`0` on barren/ruined bodies, `1` on outposts/moons, chartered factions on colonies, or multi-state dynastic houses in `swordAndPlanet`), with **100% province coverage** on colonial administrations.
- **Religion**: On colonial worlds (`colony_multi`, `charter`, `outpost`), the sector star system's religion binds as the dominant planetary faith.

**System-level culture synthesis & regimes (`SystemSociety`).** Adopting any star system computes a deterministic multi-body `SystemSociety` (`src/model/system/system-society.ts`) across all landable worlds in `< 5 ms`, controlled live in **Create → System Culture & Society** (`Culture Regime`, `Core Worlds`, `Habitability Uplift`, `Reroll Society`) and previewed on every world's `#astral-inspector` card:
- **Regimes**: `auto` (derives `nearFuture` standalone/Sol, `sectorColony` from sectors, or `swordAndPlanet` / `shattered` on `grimdark` fringe worlds), `nearFuture`, `swordAndPlanet`, `sectorColony`, and `shattered`.
- **Synthesized off-world cultures**: Off-world colonies and native branches synthesize distinct names, traits (`alignment` / `values`), lineages (`parentCultureId`, with `coParentCultureId` when two roots blended), and `development` levels (honoring `belowFloor` low-tech overrides) rather than cloning one parent culture verbatim across every rock.
- **Owned land**: every polity carries `originBodyId` — the world whose nation owns the holding — and `share`, the share of the world's land it claims (the rest stays unclaimed). Colony charters are drawn weighted by each power's share of its own world, so a bloc holding 40% of its home world holds proportionally more colonies. The **Core Worlds** control (`One / Several / Auto`) decides how many worlds host major polities: `Auto` seats natives on every habitable world once there are two or more (a lone `sectorColony` cradle or the Sol preset stays one-core), a lone colonial power rules its colony outright as a `possession`, and any core may hold a contested foreign charter. `SystemSociety.cores` lists the major worlds, and the setting persists across `.map` envelopes and `.sector.gz` exports beside the regime.
- **Cradle & core order**: `cradle` is the most habitable surface world (a habitable homeworld keeps it), and the remaining cores follow in habitability order. When **Several** cores are chosen, every core gets a synthesized native root if the Culture Set did not seat one, so each core always has its own `nation` (or `house` in `swordAndPlanet`) rather than a foreign charter.
- **World population & claims**: population follows the system's direction. A fully **Auto** system (Auto regime + Auto core worlds) is top-down: the sector burg is the budget, and **% Pop** in the Planets/Moons, Belts, Structures and Regions editors distributes it; head counts are calculated. Any explicit regime or One/Several core choice is bottom-up: edit head counts on regions, belts and structures, and worlds, the system and the sector burg are calculated sums; all **% Pop** columns are read-only. A world's `share` then gives each polity and culture its people and km²; the remainder is the unclaimed frontier.
- **[Regional Map](Regional-Map.md)**: every landable world carries a lightweight region map — regions with terrain and suitability, burgs, cultures, states, routes and population — generated from its habitability, type and detail level. **Regions** in the world inspector opens a flat Voronoi preview with Terrain, Culture and State tints and read-only region/burg cards. Sector worlds stay read-only until they are authored.
- **Sector policy**: in `sectorColony` and `shattered` systems, the parent sector's form, taxes, budget, corruption, tariffs, treasury and development seed the generated worlds. Stability shows a visible **Sector policy** line for the imperial garrison, subsidy or court. `nearFuture` and `swordAndPlanet` worlds skip this seeding and remain bottom-up.
- **Stat sources**: the Systems and States editors, Economy Overview and Stability Overview read the effective profile and name where it came from — sector target, world run, system aggregate or estimate. Top-down systems show the sector target → local realization and the deviation; bottom-up systems show the measured world aggregate.
- **Habitability uplift & persistence**: `swordAndPlanet` (or toggling **Habitability Uplift**) warms inner/mid rocky worlds to habitable `HI 1–2` while leaving dry Mars-like bodies in the `martian` archetype; `cultureRegime`, `habitabilityBoost`, and `societySeed` persist across `.map` envelopes and `.sector.gz` exports so reopened pinned and unpinned worlds keep the exact society shown in the orrery.

**What the orrery draws.** The star, the planets, their orbit lines and rings; moons stay in the
readout table and out of the 3D scene, keeping the system view readable at compressed orbital
scales. The scene is presentation-only — the one mutation is the switch you asked for.

The full design is in [`docs/plans/solar-system-colonization.md`](../plans/solar-system-colonization.md).

### The anomalies

Markers become **anomalies** on the chart: a volcano is read as **nova remnants**, an inn as a
**way station**, a dungeon as a **derelict**, a sea monster as a **void kraken**. Every reading is
either a phenomenon of space or of a scale that matters to multi-system polities — the Anomalies
layer shows what an empire would mark, claim, garrison or fear, never a planetary micro-feature.

The reading is a view: in the Astral view the pins take their anomaly icons, the tooltips name
the reading, and the note box tells the anomaly's own legend instead of the fantasy prose; leaving
restores the map exactly, and the marker keeps its type. A renamed kind gets a new icon — a bridge
is a **lane span** 🏗️, a lighthouse a **beacon relay** 📡 — while a kind that keeps its word keeps
its icon. A marker with a hand-picked icon keeps it in both views.

_Options_ → _Tools_ → **Astral Anomalies** (`AstralMarkers.apply`) and `applyAstralMarkers()` on legacy Astral entry handle migrating existing fantasy `.map` markers cleanly: rewriting legends in the active setting's register (keeping original text below an `<hr>` divider), updating icons in state, preserving authored names, and staying idempotent. For newly generated maps under any sci-fi `SettingPack`, `SettingPack.markers` drives marker generation natively—per-setting multipliers, readings, icons, names, and legends across all archetypes plus six sci-fi-gated types (`listening-array`, `sleeper-ark`, `quarantine-buoy`, `dyson-fragment`, `warp-storm`, `conduit-anchor`) with no fantasy sub-recipes or divider split.

### The networks

**Networks** are the chart's other layer of infrastructure: wormhole mouths, hyperspace lanes and
communication relays. They are not generated with the world — you place them: _Options_ → _Tools_ →
**Network** opens the Networks tool.

- Pick a **kind** (Wormhole, Hyperspace lane, Communication relay), a **name**, and a **placement**:
  anywhere, land only, star systems only, or the cells of a chosen culture or state.
- Ask for a **node count**. The tool spreads that many nodes evenly with Poisson-disc spacing over the
  chosen region, so a network is never a random scatter.
- **Connect with direct routes** builds a mesh between the nodes and adds every link to the Routes store.
  A network's links are locked and drawn on the **Networks** layer, apart from ordinary hyperlanes.
- **Trade** is per network: turn its links out of the economy, or set a **friction** multiplier on their
  travel cost — a wormhole at `0.2` is a shortcut, a relay at `2` is a backwater.

A node or link on the map opens the network editor; the manager lists every network with its kind,
placement, node count and link count, and can locate, edit, regenerate or remove one. Removing a network
removes its links from the Routes store too. Networks are saved in the `.map` settings block and the
Networks button on the Layers tab toggles the whole overlay.

### Megastructures & Mobile Megaships

Astral Cartographer tracks both stationary system megastructures and sector-scale mobile megaships in one place (`Menu > Sector > Editors > Megastructures`, or `Editors > Megastructures` in the studio drawer):

- **Stationary Megastructures (`station`, `orbital`, `ringworld`, `dyson`)**: Authored inside any star system (star-anchored, planet/moon-anchored, or belt-anchored) via the System Structures Editor. Each structure renders a dedicated vector glyph in the 2D System Chart, a 3D mesh in the Orrery (orbital torus, ringworld band, Dyson cage, or station octahedron), an inspector card with polity claims, and offworld trade/gravity-well bonuses in wildland economies.
- **Mobile Megaships (`worldship`, `ark`, `foundry`, `fleet_carrier`, `dreadnought`, `survey_cruiser`)**: Self-contained sector-scale capital vessels stored once in `SectorFile.vessels` with class, subclass, operational status (`active`, `construction`, `derelict`, `ruin`), governance (`autonomous_ai`, `council`, `command_crew`, `collective`, `corporate`, `imperial`), dimensions, hangar bays, FTL speed (`ly/d`), population, and capabilities (`habitat`, `shipyard`, `foundry`, `trade_hub`, `research`, `military`, `diplomatic`).
  - **Three Location Modes**: **Docked** inside a star system (`system`, anchored to a star, body, or belt), cruising in **Deep Space** (`sector` coordinates), or in interstellar **Transit** (`fromBurgId → toBurgId` with progress `0–1`).
  - **2D Sector Map & Interactive Course Plotting**: Toggle the **Vessels** (`vessels`) layer to display directional megaship markers, docking tethers, and dashed transit vectors with hover tooltips and click-to-edit. Use **Plot** in the Sector Megastructures Editor and click the map to place a ship in deep space, click a star to dock it, or `Shift+click` a destination star to plot an interstellar transit.
  - **Docked System Projection**: When a megaship is docked in a star system, it projects automatically into that system's `SystemModel`, renders a sleek chevron glyph on the 2D System Chart and an elongated hull mesh in the 3D Orrery, opens a vessel Inspector card with a shortcut to the Sector Megastructures Editor, and grants orbital port / gravity-well bonuses when equipped with active `shipyard`, `trade_hub`, or `foundry` capabilities—without duplicating records into `SectorSystem.options.structures`. See [`docs/plans/system-non-planetoids.md`](../plans/system-non-planetoids.md) and [`docs/plans/mobile-megastructures.md`](../plans/mobile-megastructures.md).

## Astral Military Forces

Entering Astral view swaps `options.map.military.units`, polity tactical rosters, and generated regiments to a fleet-centric sci-fi military model (and restores the previous fantasy units, rosters, and regiments on exit). Generation builds a **strategic order of battle** rather than a regiment per province:

- **Theaters and numbered formations** — each state is partitioned into 2–4 sector commands by hyperlane distance. Every command gets a numbered fleet and a field army, plus a capital reserve (15–30% by war alert) at the capital. No task forces, divisions, garrisons or per-branch squadrons are generated: each fleet/army holds its totals by type directly, and its totals are editable in the Formation Inspector.
- **Seventeen Force Branches** — Eight ground/support branches (`militia`, `marines`, `garrison`, `armor`, `artillery`, `aviation`, `logistics`, `special_operations`) and nine void branches (`strike_wings`, `corvette_squadrons`, `frigate_squadrons`, `destroyer_squadrons`, `cruiser_squadrons`, `carrier_groups`, `capital_ships`, `void_fleets`, `survey`). Generation spends fleet hulls on the branches by share and regime doctrine, then aggregates the totals on the fleet; ground platoons aggregate by branch on the army.
- **Placement** — fleets homeport at a theater shipyard and station on the frontier axis or command hub; armies station likewise. The map and globe draw one token per fleet/army; component battle units stay in `state.military` for battle and are managed through the Formation Inspector.
- **Fleet support** — fleets are sized in standard hulls of 42 fleet power (a destroyer 0.86, a cruiser 1.14, a dreadnought 2.86). A polity's systems base 115 standard hulls per root-billion of people (√(people ÷ 1 billion), after systems with no habitable world keep only a 5% void share); the war alert sets the footing of that establishment (√(alert ÷ 4), clamped to half and double), and the fleet is never larger than what the military priority keeps at 4 capacity a standard hull a day, surge premium included. The capital and shipyards share the hulls by population and spend them on the branches their development allows, by branch share, state type and regime doctrine at class weight. Map tokens, the Armed Forces overview, the Formation Inspector and the state Forces card count ships for fleets, and setting the alert moves fleets by the footing ratio. See [`docs/plans/astral-fleet-support.md`](../plans/astral-fleet-support.md).
- **Formation Inspector & Armed Forces** — clicking a fleet/army token opens its echelon, role, posture, supply, theater, homeport, station, readiness, ships (fleets) or troops (armies) and power. **Forces/Ships by type** has an editable count for every branch; the **Characters** table above the group table lets you generate a general for the state, attach an existing character, or remove one from the formation (the character record is kept) — and, under a powers pack, the **Hero teams** section turns 3–7 living characters into a strike team fielded as champion blocks (see [Characters](Characters.md#hero-teams)); **Groups** lets you create and edit **Strike Groups** (ships, fleets) or **Combined Arms Groups** (ground forces, armies) by choosing the type and number of ships/forces to include, without changing the formation's totals. Battle sim uses these groups (and the formation's unassigned forces) as its battle units in place of per-branch regiments; losses return to the formation/group totals. **Engage** lists enemy formations and fights with those units; **Editors ▸ Fleets & Armies** (or the `Armed Forces` command) lists every top-level formation and exports CSV. Change **Homeport** or **Station** from the overview (or the top-level inspector) to move the formation and its components; a formation stationed at home follows a changed homeport, and moving station updates its posture and forward deployment. Older Astral unit tables without ship/ground class metadata are upgraded on entry.
- **Living World posture** — every season, formations lose readiness while deployed or engaged and recover at home. Supply runs from the homeport along hyperlanes; foreign or unreachable stations run leaner. A formation rotates home after six seasons (or below 45% readiness), refits for two seasons and redeploys to its forward station; reserves stay home. Readiness and battle upkeep scale the formation's power in the battle preview, the auto-resolver and the watched tactical battle; Astral auto-resolve uses the space-role matchup, while the tactical battle adds shields, salvo, heat and point defence.
- **Tech-Gated Capability** — Pre-space systems (TL0–TL2) field ground forces only. TL3 unlocks `strike_wings`, `armor` and `artillery`; TL4 unlocks `cruiser_squadrons`, `void_fleets`, `survey`, `aviation` and `special_operations`; TL5 unlocks full access across any star system regardless of ocean coastlines.
- **Six Sci-Fi & Verse Rosters** — Polities adopt culture-matched tactical rosters (`scifiFederationBase`, `scifiImperialBase`, `verseCelestialBase`, `verseHegemonyBase`, `verseTechnocratBase`, `verseXothianBase`) featuring starfighter wings, corvettes, cruisers, dreadnoughts, dropships and walkers.
- **Regime Doctrine** — Unit shares follow the polity's tech regime: post-scarcity leans on capital ships and automated hulls, stratified polities on subject legions and legacy capitals, and alien despotisms on marine/aviation swarms with little logistics or survey. The ship shares are wide enough to matter: for 5,000 standard hulls post-scarcity fields about 3,700 ships, standard 6,500 and alien despotism 9,100. `getTroopsPower()` scales by technology (`0.6x`–`2.0x`) and reads each block's config-branch origin.

The order of battle lives in optional `state.theaters` and `state.formations`; `state.military` stays the tactical list. The design and phase history are in [`docs/plans/astral-military.md`](../plans/astral-military.md) and [`docs/plans/astral-fleet-support.md`](../plans/astral-fleet-support.md).

## The Astral view

_Options_ → _Layers_ → **View mode** → **Astral** turns the map into a star chart of one chosen
sector. The fantasy layer buttons are replaced by the Astral list — Population (`starDensity`),
Gravity Shoals (`dustDensity`), Nebulae (`lakes`), Hyperspace Currents (`rivers`), Systems, Megaships, States,
Sectors, Borders, Zones, Hyperlanes, Networks, Military, Factions, Characters, Anomalies, Labels, Sensor Grid and
Scale Bar — and the map takes the Astral style: the void becomes deep space, the land becomes a
starry dust sheet, Gravity Shoals highlight mass-shadow ridges, Nebulae glow in interior basins,
Hyperspace Currents trace natural slipstreams, and every burg is drawn as a class-coloured star.
There is no galactic core or spiral arm. Leaving the mode restores the previous layers and style.

The full design is in [`docs/plans/astral-ui-overhaul.md`](../plans/astral-ui-overhaul.md).

## In-Tree Roadmap

As detailed in [`docs/plans/mod-merge-plan.md`](../plans/mod-merge-plan.md):
- **Phase A (Shipped)**: Core name bases, culture sets, and schema validation.
- **Phase D (Shipped)**: The mapping — polity and sector naming, the star classes and traits, and the Star Systems overview.
- **Shipped (Phase 1)**: The Astral view button, the mode-aware layer list and presets, the
  `options.map.astral` mode flag, and the three Astral layer slots.
- **Shipped (Phase 2)**: The `astral` style preset, the sector-dust and void starfields, and the
  nebula/density/system style sections.
- **Shipped (Phase 3)**: The nebula renderer (seeded cloud clusters) and the stellar-density
  heatmap (a population-weighted kernel over the burgs, banded on the cell graph).
- **Shipped (Phase 4)**: The star systems drawn as class-coloured markers on the chart, with the
  tooltip, click-to-edit, reveal and highlight seams, capital rings and port orbit ticks.
- **Shipped (Phase 5)**: Polish and docs — the e2e coverage, the one-per-session "apply Astral
  naming" hint, the second `astralSchematic` blueprint preset, and the wiki and merge
  checklist. The design is in [`docs/plans/astral-ui-overhaul.md`](../plans/astral-ui-overhaul.md).
- **Shipped (terrain layers)**: the terrain reads — Gravity Shoals (`dustDensity`), Nebulae (`lakes`),
  and Hyperspace Currents (`rivers` restyled as luminous slipstream flows in `astral.json` and
  `astralSchematic.json`, exposed in `ASTRAL_LAYER_TOGGLES` and `Systems and lanes`).
  See [`docs/plans/sector-focus-redesign.md`](../plans/sector-focus-redesign.md) and
  [`docs/plans/astral-terrain-layers.md`](../plans/astral-terrain-layers.md).
- **Shipped (system dialog)**: clicking a star opens the System Editor — the burg read as a system,
  edited in the astral vocabulary, every write a burg write. The design is in
  [`docs/plans/astral-system-dialog.md`](../plans/astral-system-dialog.md).
- **Shipped (system readout)**: the System Editor shows the generated stars and planets — a lazy,
  stateless astro port seeded by the map and the burg. The design is in
  [`docs/plans/astral-system-details.md`](../plans/astral-system-details.md).
- **Shipped (anomalies)**: the markers read as anomalies — space phenomena and interstellar-scale
  concerns — with anomaly icons and a conversion action that rewrites legends and icons in state,
  keeping the original text. The design is in
  [`docs/plans/astral-anomalies.md`](../plans/astral-anomalies.md).
- **Shipped (setting-driven markers)**: `SettingPack.markers` drives native top-level anomaly
  generation per sci-fi setting (multipliers, icons, readings, templated names, and family
  legends across all archetypes plus six sci-fi-gated types: `listening-array`, `sleeper-ark`,
  `quarantine-buoy`, `dyson-fragment`, `warp-storm`, and `conduit-anchor`), leaving
  `applyAstralMarkers()` / **Astral Anomalies** dedicated to migrating legacy fantasy `.map` files.
  The design is in [`docs/plans/setting-markers.md`](../plans/setting-markers.md).
- **Shipped (networks)**: the Networks tool places wormhole, hyperspace-lane and relay networks by
  Poisson-disc spacing over land, systems, cultures or states, with optional direct routes in the
  Routes store, per-network trade friction, and its own chart layer. The design is in
  [`docs/plans/astral-networks.md`](../plans/astral-networks.md).
- **Shipped (colonized solar system)**: the Crater primitive and the five planetary heightmap
  templates, the planetary archetypes with climate sync and the 13..27 exo-biomes, the
  `SolarSystem` multi-body registry with `switchBody` and the Sol preset, and the 3D orrery —
  opened from the System Editor, with per-planet FMG access and a pure-FMG compatibility
  guarantee on every world. The design is in
  [`docs/plans/solar-system-colonization.md`](../plans/solar-system-colonization.md).
- **Shipped (view hierarchy)**: the Astral view is a three-level hierarchy — Sector (star chart,
  always over the origin map) → System (orrery) → Planet (standard editable flat map) — with
  Back to Sector / Back to System buttons under the layers panel, the Astral button hiding while
  the chart is on, and every planet view landing in the standard editable map. The design is in
  [`docs/plans/solar-system-colonization.md`](../plans/solar-system-colonization.md).
- **Shipped (planetary polity & physical globe binding)**: materialized worlds inherit sector Culture,
  State, Province, and Religion context via `SystemOriginContext`. States are limited to colonial
  administrations with 100% province coverage as the primary surface layer. Worlds generate full 2:1
  globes (`mapSize = 100`, `latT = 180`, `lonT = 360`, `extents = "whole"`), planetary templates carry
  whole-world chance 1, and distance scales reflect normalized astronomical radii ($\pi R_{\text{km}}$).
- **Shipped (fleet-centric astral military)**: entering Astral view switches military units to the
  13-branch fleet-first hierarchy (8 ground/support and 5 void, including `armor`, `artillery`,
  `aviation`, `logistics`, `special_operations` and `survey`), assigns the 6 Sci-Fi & Verse tactical
  rosters, gates branches by TL, forms fleets at shipyard/capital systems, applies regime doctrine to
  branch shares, scales power by technology (`0.6x`–`2.0x`) and post-scarcity logistics, and restores
  fantasy forces on exit. Generation now forms theaters, numbered fleets, armies, task forces/divisions,
  garrisons and a capital reserve; the map draws one token per fleet/army, with the Formation Inspector
  and Armed Forces overview shipped, and Living World rotates formations with readiness and supply.
- **Shipped (sector-first studio redesign)**: Astral Cartographer boots onto the 2D Star Sector
  Chart (`astral` preset, `AstralTrek` default cultures) with a top-of-drawer `Sector ▸ System ▸ World`
  scale bar, 7 Sector Shapes (`Core Cluster`, `Supercluster Sheet`, `Stellar Filament`, `Twin Arms`,
  `Shattered Drift`, `Its Full of Stars` and `Galaxy Silhouette` with their forced temperate-forest biome), single-click Star System Inspector Card,
  double-click 3D System entry,
  `Force Habitable` / `Planet Count` / `Orbit Spacing` / per-planet `Orbit (AU)` controls,
  **Planet Type** switcher (`terran` Orogen V2 + 5 procedural skins), **Focus on 1 World**, and
  context-sensitive `Create`, `Display`, and `Editors` drawer panels. The design is in
  [`docs/plans/sector-focus-redesign.md`](../plans/sector-focus-redesign.md).
- **Shipped (system-level culture & polity generation)**: `SystemSociety` (`nearFuture`,
  `swordAndPlanet`, `sectorColony`, `shattered`), `NEAR_FUTURE_PACK` and `SWORD_AND_PLANET_PACK` in
  [Setting packs](Setting-Packs.md), Barsoomian habitability uplift preserving `martian` worlds,
  off-world culture synthesis with `belowFloor` tech preservation, live **System Culture & Society**
  Create controls, planet inspector Society cards, and `.map` / `.sector.gz` persistence.
- **Shipped (world tags)**: the system dossier is replaced by two SWN-style world tags per
  system — a generic 114-tag catalog with conflict pairs, seeded until rolled or picked, shown in the
  System Editor, the inspector card and the Star Systems overview. The design is in
  [`docs/plans/world-tags.md`](../plans/world-tags.md).
- **Shipped (system hooks — Phases 1–4, 6)**: every star system gets one **Reason** from a generic
  79-hook catalog (`src/data/system-hooks.json`), rolled in a deterministic quota- and boost-aware
  pass over extended chart facts (`burg.systemHook` on the edit journal), with dynamic `{good}`
  interpolation for `major-exporter`, and shown in the Star Systems overview (Reason column, search,
  CSV), System Editor (Reason block), and map tooltip. The design is in
  [`docs/plans/system-hooks.md`](../plans/system-hooks.md).
- **Shipped (hooks & tags drive system interiors — Phases 1–5)**: all 79 system hooks and 114
  world tags map to typed profiles (`hook-profiles.ts`, `tag-profiles.ts`, `composeSystemSeed`) that
  seed unlocked orbital stations, developments (including `agricomplex`, `academy`, `observatory`,
  `archive`, `detentionComplex`, and `ruinSite`), and setting-resolved organizations across regions,
  stations, belts, and void fallbacks, live-refreshing active and parked systems on Reason or Tag
  changes while preserving locked edits and tombstoned deletions. The design is in
  [`docs/plans/hooks-drive-systems.md`](../plans/hooks-drive-systems.md).
- **Shipped (system chart)**: the **`3D Orrery | 2D Chart`** toggle at system scale and the layered
  2D System Chart (`system-chart-layout.ts` + `system-chart-stage.ts`) — claim and culture rings
  split by each polity's share of a world's land, moons in smaller sub-rows with unclaimed ones
  collapsed into a count, and real-map claims the moment a world is open or pinned. **Phase 4**
  adds dashed patronage ties from
  each patron's own arc to the holding, dotted lineage ties from every parent culture (two for a
  blended colony), delta-V lanes with Δv, transit and launch-window readouts that highlight around
  the selected world, and a legend of the major powers with their seats and holdings. **Phase 5**
  rolls asteroid belts — grey cells in orbit order — with belt
  syndicates claiming slices, listed in the legend; Sol's Main Belt is split around
  Ceres. **Phase 6** adds hand-placed **portals**: an `Add portal` button
  starts a two-click placement, each portal draws as a straight amber chord with gate diamonds above
  the lanes, its inspector row renames or removes it, and portals persist in `.map` envelopes and
  `.sector.gz` exports (orphans drop when a reroll removes their worlds). The chart's layout is a
  **voronoi treemap that fills the viewport**: one cell per world or belt, worlds ordered into
  cells by orbit rank (nearest the sun first), claimed moons subdividing their planet's cell, and
  a choropleth tint per controlling power. Clicking a cell opens its editor rather than an inspector:
  a settled world opens its region sheet, a gas giant its banded body sheet, a belt the System Belts
  Editor, and a structure the System Structures Editor. The design is
  in [`docs/plans/system-chart.md`](../plans/system-chart.md).
- **Shipped (non-planetoid megastructures)**: stationary `station`, `orbital`, `ringworld`, and
  `dyson` structures with 2D System Chart glyphs, 3D Orrery meshes, System Inspector cards,
  wildland offworld trade & gravity-well bonuses, and the Sector Megastructures Editor
  (`Menu > Sector > Editors > Megastructures`). The design is in
  [`docs/plans/system-non-planetoids.md`](../plans/system-non-planetoids.md).
- **Shipped (mobile megaships)**: sector-scale capital vessels (`worldship`, `ark`, `foundry`,
  `fleet_carrier`, `dreadnought`, `survey_cruiser`) persisted in `SectorFile.vessels`, managed
  alongside stationary structures in the unified Sector Megastructures Editor, rendered on the 2D
  Sector Map (`vessels` layer with interactive click/Shift+click course plotting), and projected at
  runtime into docked star systems across `SystemModel`, the 2D System Chart, 3D Orrery, Inspector
  cards, and offworld trade gateways. The design is in
  [`docs/plans/mobile-megastructures.md`](../plans/mobile-megastructures.md).

---
*For upstream merge tracking, see [MERGING.md](../../MERGING.md).*
