# Setting Packs

Setting packs define the fiction, terminology, technology envelope, and star-system scaling around FMG's rules without breaking `.map` save compatibility. Every pack implements the `SettingPack` interface (`src/data/settings/types.ts`) and resolves via `getSettingPack(id)` in `src/data/settings/index.ts`.

## What a Setting Pack Controls

- **Identity & Culture Pool**: `id`, `label`, `sciFi` flag, default `cultureSet`, and `nameBases` used when seeding a new sector or planetary map.
- **Vocabulary (`src/data/settings/core-sci-fi.ts`)**: Shared sci-fi defaults merged with pack-specific overrides for skills (`magic` → e.g. *Warp*, *Biotics*, *Cybernetics*, *Psychic Art*), capital attributes, charters, government forms, court/officer roles, burg structures, terrain heartlands, and culture types.
- **Goods (`goods`, `commodityFor`)**: Catalogue item renames and kingdom commodity mappings. System
  world tags live outside the packs, in `src/data/world-tags.json`.
- **System Population (`systemPopulation`)**: Scales FMG burg population points to star-system populations using `peopleAtOne × points^exponent` and sets the `corePoints` threshold for habitable stars (F/G/K).
- **Development Envelope (`development`)**:
  - `min`, `max`, `baseline`, `spread`, and `feral: { min, max }` clamp generated cultures and settled cells to the setting's technology band while keeping unclaimed or primitive worlds in the feral band.
  - `eras`: optional custom era ladder (`Era[]`) installed onto `options.map.eras`.
  - **Intentional low-tech override (`belowFloor`)**: any culture whose seeded `development < band.min` bypasses the setting floor (`min = 1`) in `Development.generate()`, preserving primitive or regressed enclave worlds inside high-tech settings.

---

## Sector Setting Packs (`SETTING_PACKS`)

These packs appear in the **Setting** selector at Sector and Planet scales:

| Pack | `id` | `sciFi` | Culture Set | Name Bases | Pop (`peopleAtOne`, `corePoints`) | Dev Band (`min–max`, `base ± spread`) | Feral Band |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **Fantasy** | `fantasy` | No | Stock default | — | Fantasy points | 1–100 (stock medieval) | — |
| **Astral Trek** | `astralTrek` | Yes | `astralTrek` | 10 `TRK*` bases (`TRKCO`, `TRKTE`, `TRKSY`…) | 20,000,000 · `core 10` | 44–100 (`72 ± 12`) | 3–30 |
| **Astral Imperium** | `astralImperium` | Yes | `astralImperium` | `IMPCO`, `IMPMR`, `IMPNB` | 40,000,000 · `core 8` | 34–96 (`72 ± 12`) | 3–24 |
| **Grimdark** | `grimdark` | Yes | `grimdark` | 10 `GRM*` bases (`GRMCO`, `GRMGO`, `GRMIR`…) | 60,000,000 · `core 6` | 24–90 (`48 ± 14`) | 3–20 |
| **Verse** | `verse` | Yes | `verse` | 14 `VR*` bases (`VRARC`…`VRONE`) | 100,000,000 · `core 8` | 54–100 (`86 ± 10`) | 3–34 |
| **Cosmic Supers** | `cosmicSupers` | Yes | `cosmicSupers` | 11 `SUP*` bases (`SUPCC`…`SUPSY`) | 20,000,000 · `core 4` | 30–100 (`64 ± 14`) | 3–28 |

### Cosmic Supers (`COSMIC_SUPERS_PACK`)
Reads the sector as a superhero sci-fi comic, midway between earnest cosmic stakes and rogues'-gallery humor:
- **Vocabulary**: hero leagues, peacekeeper corps, bounty guilds, doomsday cults and watch-circles for factions; power origins for hero archetypes (*Paragon*, *Star Ranger*, *Savant*, *Vigilante*, *Gadgeteer*, *Mystic*, *Freebooter*); *Cosmic Power* / *Power Mastery* for the psionics slot; kaiju incursions, bounty hunts and necro-swarms for events; hero citadels, relic bazaars and grand arenas for structures.
- **Development**: 30–100 (`64 ± 14`), feral 3–28 — a street-level to post-scarcity spread with a deliberately lawless Rim.
- **Era ladder (`COSMIC_SUPERS_ERAS`)**: `1` Feral Tribes (TL0) · `10` Industrial Underworld (TL2) · `24` Atomic Age of Capes (TL3) · `34` Orbital Watch (TL3+) · `44` Interstellar Age (TL4) · `54` Galactic Community (TL4+) · `66` Cosmic Concord (TL5) · `78` Post-Scarcity Transcendents (TL5+) · `90` Celestial Ascendant (TL6).
- **Markers**: crisis-dense anomaly profile — *Watch Beacon*, *Ark of the Vanished*, *Containment Cordon*, *Celestial Forge Shard*, *Dimensional Rift*, *Jump Nexus*, plus *Supervillain Lair*, *Kaiju Incursion* density and *Sky Raiders* on the Rim; fantasy-only `hill-monsters` suppressed.
- **Power tiers**: the only pack with a `powers` axis — rarity weights `[55, 25, 12, 5, 2, 0.9, 0.1]` over the shared 0–6 ladder (Enhanced → Abstract, see [Characters](Characters.md#power-tiers)). Attached characters add their tier's battle power to a formation's side multiplier (clamped ×3); mastermind villains roll one band higher.

---

## System Setting Packs (`SYSTEM_SETTING_PACKS`)

Two additional packs are scoped to **System-Level Culture & Polity Generation** (`src/model/system/system-society.ts`). Keeping them in `SYSTEM_SETTING_PACKS` resolves them transparently through `getSettingPack(id)` and `getSettingDevelopment(id)` without adding off-genre entries to the Sector dropdown.

| Pack | `id` | Culture Set | Pop (`peopleAtOne`, `corePoints`) | Dev Band (`min–max`, `base ± spread`) | Feral Band | Era Ladder |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Near-Future Colonies** | `nearFuture` | `world` | 20,000,000 · `core 8` | 38–78 (`56 ± 10`) | 15–35 | `NEAR_FUTURE_ERAS` (1 *Pre-Industrial* → 82 *Transhuman Core*) |
| **Sword & Planet** | `swordAndPlanet` | `antique` | 8,000,000 · `core 5` | 14–38 (`24 ± 8`) | 3–12 | `SWORD_AND_PLANET_ERAS` (1 *Wasteland Tribes* → 65 *Starfarer Relics*) |

### Near-Future Colonies (`NEAR_FUTURE_PACK`)
Models realistic solar colonization: a cradle world with multiple terrestrial blocs (e.g. *North Atlantic*, *Pan-European*, *East Asian Union*), chartered corporate/national concessions on habitable and semi-habitable frontiers (`colony_multi`, `charter`), and synthesized orbital/belt/outer-moon cultures on harsh worlds (`outpost`).

**Era ladder (`NEAR_FUTURE_ERAS`):** `1` Pre-Industrial · `18` Early Industrial · `30` Atomic & Early Space · `42` Cislunar & Orbital · `54` Interplanetary Fusion · `68` Deep-System Synthesis · `82` Transhuman Core.

### Sword & Planet (`SWORD_AND_PLANET_PACK`)
Models Barsoomian planetary romance across an uplifted solar system:
- **Habitability Uplift** (`applyHabitabilityBoost`): when active (enabled by default in `swordAndPlanet`), warm and temperate inner/mid-zone rocky planets and major moons receive breathable/filterable atmospheres and habitable `HI 1–2` scores. Dry Mars-like bodies keep modest hydrographics so their surface archetype remains `martian` rather than snapping to `terran`.
- **Multi-State Polities**: lifted worlds (`HI <= 3`) generate multiple competing romantic city-states and dynastic houses (`Jeddakdom`, `Principality`, `House`, `League`) instead of collapsing into single colonial administrations.

**Era ladder (`SWORD_AND_PLANET_ERAS`):** `1` Wasteland Tribes · `8` Drying-Sea Clans · `16` Bronze & Red Steel · `24` Canal Dynasties · `32` Radium & Sky-Barge · `44` Precursor Citadel · `65` Starfarer Relics.

---

## System Culture Regimes

In System view (**Create → System Culture & Society**), the **Culture Regime** selector determines both the active setting pack and how cultures branch across bodies:

| Regime | Resolution when `Auto` | Effective Setting Pack | Society Pattern |
| :--- | :--- | :--- | :--- |
| `nearFuture` | Standalone systems & `isSolPreset` | `nearFuture` | Cradle nations + multi-sponsor frontier charters + synthesized outer outposts |
| `swordAndPlanet` | `grimdark` fringe system with shipyard/port | `swordAndPlanet` | Habitability uplift + synthesized native cultures + competing houses/jeddakdoms |
| `sectorColony` | Sector system (default) | Parent sector pack (or `astralTrek`) | Metropole-aligned core + synthesized colonial branches & allied charters |
| `shattered` | `grimdark` non-capital without port | Parent sector pack (or `grimdark`) | Low-tech survivor enclaves (`belowFloor`), syndicates, and uninhabited ruins |

---

## Sector Premises

[Premises](Premises.md) are the other half of the political layer and stay independent of the pack: the setting decides which peoples exist and how they are named, while a premise decides how their empires relate — one culture per empire, one empire per culture, at war, a dominant land share, or a neutral zone. The two presets, **Neutral Zone** and **Besieged Sector**, read the same way in every pack because they are combinations of those rules, not setting content. See [Premises](Premises.md) for the rules, presets and persistence.

See also: [Astral Cartographer](Astral-Cartographer.md) · [Premises](Premises.md) · [Development](Development.md) · [Culture sets](Culture-sets.md) · [Save format](Save-Format.md).
