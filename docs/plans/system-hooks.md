# Plan — System Hooks: every system gets a reason

**Created:** 2026-12-16. **Status:** Phases 1–4 and 6 shipped (the 79-hook catalog; shared extended `ChartFacts`; deterministic quota-aware roll pass, `burg.systemHook` storage and journal; Reason column/search/CSV in Star Systems overview, Reason block in System Editor, `systemTip`, and dynamic `{good}` readings for `major-exporter`; Phase 5 chart icon stays optional/pending).

**Companions:** [world-tags.md](world-tags.md) (the storage and roll precedent this follows), [astral-anomalies.md](astral-anomalies.md) (the anomaly families the rolls read), [sector-premises.md](sector-premises.md).

---

## 1. Goal

Every star system gets **one hook** — the reason it is on the chart. Sector and province capitals already have
one (administration); the hook layer gives the rest of the chart a function: what the system produces, holds,
teaches, remembers or hides.

The hook is the fourth layer of a system's identity, and answers a different question than each of the others:

| Layer | Question | State |
|---|---|---|
| World tags (two) | *What is it like there?* — the trope, with play material | shipped |
| Installations / developments | *What is physically built?* | shipped |
| Anomaly markers | *What is nearby in the void?* | shipped |
| **The hook (one)** | ***Why is this system here at all?*** | this plan |

The catalog is generic (no proper nouns, same flavor guard as the tags), fact-aware (rolls read the chart like
the tags' requirements do), and quota-aware: institutional hooks — a fleet anchorage, a university, a holy world —
are capped per state, religion, culture or sector, so one empire ends up with a coherent portfolio of reasons
instead of uniform noise.

## 2. Locked decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One hook per system.** | The reason is singular; world tags stay the second dimension. |
| 2 | **Storage follows world tags.** `burg.systemHook?: string`, seeded-until-touched: a system without a stored id reads a seeded roll; Roll or Pick writes the id through the `Burgs` model and rides the edit journal. | The seed is the storage, exactly like world tags and the star class. |
| 3 | **Fact-aware and quota-aware rolls; picks are never gated.** | Same contract as world tags, plus institution caps (§4.2). |
| 4 | **Caps count stored picks as claims.** A derived roll never exceeds a quota that stored hooks already claim. Derived rolls recompute when neighbours claim; stored hooks never shift. | Deterministic per world state; a GM's pick is stable forever. |
| 5 | **Anomaly cross-preference.** A hook naming an anomaly family gets a weight multiplier when an anomaly of that family sits within reach (the same `hasAnomalyNear` reach). | The hook layer explains the chart, never contradicts it. |
| 6 | **Capitals are not exempt.** Capital status stays the seat (the ring, the capital fact); the hook answers what the system *does* beyond governing. No "Seat of Government" entry — that fact already exists. | Avoids duplicating a fact the chart already shows. |
| 7 | **The UI says "Reason"; the code says hook.** The overview column, the editor block and the tooltip line read naturally; ids and fields stay technical. | User-facing vocabulary vs stable pointers. |
| 8 | **Generic wording, the flavor guard extended to this catalog.** | Same licensing and register discipline as the tags and goods. |
| 9 | **Coverage is guaranteed.** Enough hooks carry no requirements that every chart finds one; a system that fits nothing rolls from the uncapped fallback pool. | "Every system gets a reason" is the feature. |
| 10 | **Astral only.** Fantasy burgs get nothing, like world tags. | The concepts are interstellar. |

## 3. Current state (verified)

- **A system is a burg.** The sector chart is an FMG map; `systemsOf()` reads `pack.burgs` through `toSystem`
  (`src/model/physical/astral-naming.ts`). A system's identity today: the seeded star class, population points,
  installation flags (`port, citadel, plaza, temple, shanty, walls`) behind the developments layer, state or
  province capital status, and the two world tags.
- **World tags are the precedent**: `burg.worldTags?: string[]` stored on touch, seeded roll
  (`${mapSeed}/astral/worldtags/${burgId}`), `Burgs.setWorldTags` / `rollWorldTags` through the edit journal
  (`JOURNAL_METHODS.Burgs`), fact-gated rolls from a private `ChartFacts` in `src/model/story/world-tags.ts`
  (anomaly, border, capital, highTech, junction, lowTech, outpost, shipyard, unstable).
- **Surfaces to extend**: the Star Systems overview (`Traits` and `Tags` columns, search aliases, CSV —
  `src/controllers/astral-systems.ts`), the System Editor's Tags block (Roll + grouped selects —
  `src/controllers/astral-system-editor.ts`), and `systemTip` ("G-class yellow dwarf. Shipyard, bastion. Click
  to edit").
- **Anomaly families** live in `src/data/astral-markers.ts` (`ANOMALY_FAMILIES`: remnants, plumes, resources,
  lanes, stations, derelicts, voidlife, worlds, raiders, relics, phenomena, wrecks, burials, encounters) and
  `hasAnomalyNear` already reads `pack.markers` for the tags' `anomaly` fact.
- **The read model** `StarSystem` already carries `traits` (installations) and `tags` (world tags); a `hook`
  field slots in beside them.

## 4. Design

### 4.1 The catalog — `src/data/system-hooks.json` + `src/data/system-hooks.ts`

Imported with `with { type: "json" }` like the tags; the `.ts` file gives types, lookup and validation.

```json
"fleet-anchorage": {
  "name": "Fleet Anchorage",
  "group": "military",
  "icon": "⚓",
  "reading": "A navy's home port; the docks face a war that may come.",
  "requires": ["shipyard"],
  "cap": { "scope": "state", "count": 2 }
}
```

- **`group`** (production, trade, military, governance, faith, knowledge, heritage, society, environment,
  shadow) drives the picker's optgroups.
- **`requires`** reads the extended chart facts (§4.3).
- **`cap`** distributes an institutional hook: `scope` is `state`, `religion`, `culture` or `sector`, with a
  `count`. Absent means unlimited.
- **`boost`** is an array of anomaly families (or `["any"]`) that multiplies the hook's roll weight when a matching
  anomaly sits within the tags' anomaly reach. A preference, never a gate.
- **`reading`** is the one-line legend, written in the anomaly legends' voice. The **key is the pointer**;
  stable kebab-case, never renamed.
- The **`{good}`** token in `major-exporter`'s reading interpolates the system's leading produced good at read
  time (Phase 6 shipped: ranked by `units × value` from `burg.production`, falling back to `pack.cells.good`,
  then `"one export"`).

Where a concept exists in both layers the hook names the *function* and the tag the *trope*: tag `trade-hub` ↔
hook `toll-gate`, tag `major-spaceyard` ↔ hook `fleet-anchorage`. A system may carry either without the other.

### 4.2 The model — `src/model/astral/system-hooks.ts`

- `systemHookFor(burgId)` → `{ burgId, id, hook }` using the stored id when it resolves, else the seeded roll. `nextHook(burgId)` — the Roll
  button's next legal pick that differs. `eligibleHooks(burgId)` — the pool a roll draws from.
- **The roll is a pass, not a per-burg draw.** Systems are visited in a fixed order — population descending,
  id ascending — and each takes a seeded pick (`${mapSeed}/astral/systemhooks/${burgId}`) from its eligible
  pool (requires satisfied, quotas not exhausted by earlier claims, stored ids pre-claimed). Anomaly boosts
  multiply weights (`4×` when a matching anomaly family sits within reach). The pass is a pure function of the world state and the seed, so the same map reads the
  same hooks on every open; a neighbour's stored claim shifts only *derived* hooks, never a stored one.
- `Burgs.setSystemHook(burgId, id)` — validates a known, requirement-free-for-GM (picks are never gated) id,
  writes `burg.systemHook`, joins `JOURNAL_METHODS.Burgs`. `Burgs.rollSystemHook(burgId)` writes the next pick.
- Unknown stored ids fall back to the derived roll, never throw on load.
- `hookReadingHtml(hook)` — the one formatter all surfaces render (icon + name + reading), `.astral-hook`
  component next to `.astral-tag` in `src/shell/styles/tag.css`.

### 4.3 Chart facts — extracted and extended

`ChartFacts` moves from `world-tags.ts` to a shared `src/model/astral/chart-facts.ts`; world tags keep their
nine-fact vocabulary, hooks add:

| Fact | Reads |
|---|---|
| `stateCapital` / `provinceCapital` | state capital (`burg.capital` or `state.capital`) vs non-state-capital province seat (`province.burg`) |
| `core` | at or above the setting's core threshold or a capital (the inverse of `outpost`) |
| `war` | the empire has an open campaign (`end === undefined`) or an active `Enemy` diplomacy relation |
| `independent` | the system holds no state (or its state is removed) |
| `temple`, `bastion`, `market` | the installation flags (`burg.temple`, `burg.citadel`); `market` a market center burg (`pack.markets`) |
| `minority` | the burg's culture differs from its active state's culture |
| `founder` | the burg is its culture's most populous non-removed system (tie-broken by lowest id) |

### 4.4 Surfaces

- **Star Systems overview:** a **Reason** column (icon + name) beside Traits and Tags; hook names join the
  search aliases and the CSV export.
- **System Editor:** a **Reason** block above the Tags block — a Roll button and one grouped select (by
  `group`); the body renders the reading. A refused pick reverts through `tryEdit`'s error tip.
- **Tooltip:** `systemTip` gains the hook name — "G-class yellow dwarf. Fleet Anchorage. Shipyard, bastion.
  Click to edit".
- **Chart (Phase 5):** the hook's emoji renders as a small tag on the system marker, opposite the port tick,
  zoom-gated; a Display chip toggles it.

## 5. The catalog (79 hooks, brainstormed)

Requirements are compact: `req`; caps `scope count`; boosts `↑family`. `stateCapital`/`provinceCapital`
abbreviate to `capital`/`province`.

### production — the system feeds the sector

| id | name | icon | reading | rules |
|---|---|---|---|---|
| forge-world | Forge World | 🔨 | Industry outpaces people; the arms and hulls of a dozen systems come from here. | req highTech · cap state 3 |
| agriworld | Agriworld | 🌾 | It feeds states that cannot feed themselves. | cap state 2 |
| major-exporter | Major Exporter | 💼 | Everything else here is logistics; {good} is the point. | — |
| mining-concern | Belt Mining Concern | ⛏️ | The belts are worked; ore goes out, credit comes back. | ↑resources |
| fuel-skimming | Fuel Skimming | 🧪 | Farms of gas and ice; every fleet in reach tops off here. | ↑resources · cap state 2 |
| refinery-world | Refinery World | 🛢️ | Raw things arrive, finished things leave. | — |
| shipbreakers | Shipbreakers | ♻️ | The sector's dead hulls come here to die twice. | ↑wrecks ↑derelicts |
| deep-vein | Deep Vein Colony | ⛏️ | One rich seam and the settlement clinging to it. | req outpost |
| vintner-world | Vintner World | 🍇 | One delicacy grown nowhere else — patents, theft and wars over cuttings. | req highTech |

### trade — the system moves things

| id | name | icon | reading | rules |
|---|---|---|---|---|
| trade-junction | Trade Junction | 🤝 | Lanes cross here; the market never closes. | req junction · cap state 3 · ↑lanes |
| way-station | Way Station | 🛎️ | The long lane's rest stop: fuel, repairs, gossip. | ↑stations |
| free-port | Free Port | 🏴 | No tariffs, no questions, no flags. | req independent |
| shadow-port | Shadow Port | 🌑 | Manifests are optional; the manifests are lies. | req unstable |
| toll-gate | Toll Gate | 🧾 | Whoever holds the span collects the toll. | req junction · ↑lanes |
| exchange-house | Exchange House | 🏦 | Vaults, clearing houses, and credit that never sleeps. | req highTech · cap state 2 |
| bonded-depot | Bonded Depot | 📦 | The sector's customs warehouse; everything legal waits here. | — |
| beast-market | Beast Market | 🐄 | Live cargo, quarantine pens and the trade in bloodlines. | — |

### military — the system is held

| id | name | icon | reading | rules |
|---|---|---|---|---|
| fleet-anchorage | Fleet Anchorage | ⚓ | A navy's home port; the docks face a war that may come. | req shipyard · cap state 2 |
| shipyard-world | Shipyard World | 🛠️ | Hulls are born here. | req shipyard · cap state 3 |
| fortress-world | Fortress World | 🏰 | Walls face the neighbour; everyone knows which one. | req border |
| listening-post | Listening Post | 📡 | Antennae pointed across the line. | req border |
| penal-legion | Penal Legion Depot | 🎖️ | The desperate are recruited, trained, and never seen again. | req unstable |
| munitions-depot | Munitions Depot | 💥 | A state's arsenal, stored where it hopes nobody looks. | cap state 3 |
| proving-grounds | Proving Grounds | 🎯 | Weapons tested in the open, far from home. | cap state 2 |
| blockade-point | Blockade Point | ⛔ | In war, fleets sit here and starve the lane. | req war |
| picket-station | Picket Station | 🚨 | The frontier's early warning, and usually its first loss. | req outpost |

### governance — the system decides

| id | name | icon | reading | rules |
|---|---|---|---|---|
| bureau-world | Bureau World | 🗂️ | Records, courts, licences; the paperwork of a dozen stars. | req capital |
| treaty-port | Treaty Port | ⚖️ | Two flags share the docks; neither trusts the other. | req border |
| neutral-ground | Neutral Ground | 🕊️ | Embassies, armistice talks, assassins in the corridors. | req independent |
| exiles-seat | Exile's Seat | 🛋️ | A deposed court keeps its claims and its correspondence. | — |
| prison-world | Prison World | ⛓️ | Sentences end here; sometimes people do too. | req outpost |
| quarantine-station | Quarantine Station | 🏥 | The cordon's gate; what passes, passes slowly. | — |
| vassal-court | Vassal Court | 🪶 | A client power's seat, watched by its patron's attachés. | req province |

### faith — the system is sacred

| id | name | icon | reading | rules |
|---|---|---|---|---|
| holy-world | Holy World | 🛕 | The creed's heart; the devout cross a dozen systems for it. | req temple · cap religion 1 |
| pilgrim-destination | Pilgrim Destination | 🙏 | A relic is kept here, and the roads know it. | ↑relics |
| monastery-retreat | Monastery Retreat | 🧘 | Vows, silence, and walls that keep the sector out. | req lowTech |
| schism-site | Schism Site | ✡️ | The heresy was named here; the naming is not forgiven. | cap sector 3 |
| tomb-world | Tomb World | 🪦 | The dead outnumber the living, and the dead are the industry. | ↑burials |
| oracles-seat | Oracle's Seat | 🔮 | Prophecy is dispensed; petitioners pay in more than credit. | cap sector 2 |
| mission-frontier | Mission Frontier | ✝️ | Catechists and converts, far up the lane. | req lowTech |

### knowledge — the system thinks

| id | name | icon | reading | rules |
|---|---|---|---|---|
| university-world | University World | 🎓 | The sector's academy; every state sends its children — and its spies. | req highTech · cap state 2 |
| research-station | Research Station | 🔬 | Something here is under study, and the study is classified. | ↑any |
| data-archive | Data Archive | 💾 | The vaults that remember what states would rather forget. | ↑relics |
| deep-sky-observatory | Deep-Sky Observatory | 🔭 | The long watch: asteroids found, threats charted. | — |
| plague-college | Plague College | 🩺 | Medicine learned the hard way, taught to those who come after. | cap sector 3 |
| conservatory | Conservatory | 🎼 | The sector's high style is trained here. | req highTech |
| navigators-guild | Navigators' Guild | 🧭 | The pilots' brotherhood; charts are kept, and priced. | req junction · cap sector 3 |

### heritage — the system remembers

| id | name | icon | reading | rules |
|---|---|---|---|---|
| precursor-ruins | Precursor Ruins | 🏺 | Works older than any state, still unlooted enough to matter. | ↑relics |
| first-contact-site | First Contact Site | 🛸 | Where two peoples met; the monument is newer than the resentment. | ↑encounters · cap sector 2 |
| fallen-capital | Fallen Capital | 🏚️ | A throne's ruins; scavengers and claimants both know the address. | ↑relics |
| memorial-field | Memorial Field | ☄️ | Wreck fields and monuments; the survivors still argue. | ↑wrecks |
| museum-world | Museum World | 🖼️ | One great collection, guarded better than most treasuries. | req highTech · cap state 2 |
| birthplace-of-a-hero | Birthplace of a Hero | 🌟 | A legend's homeworld; every tavern keeps its relics. | cap sector 5 |
| cradle-of-the-folk | Cradle of the Folk | 👶 | The species' origin world: poor, crowded, sacred. | cap culture 1 |
| working-dig | Working Dig | 🪏 | Archaeologists still lift things out of the ground — some of them twice. | ↑relics |

### society — the system is home

| id | name | icon | reading | rules |
|---|---|---|---|---|
| variant-heartland | Variant Heartland | 🧬 | A people's own corner inside another's empire. | req minority |
| refuge-world | Refuge World | ⛺ | Resettled so often that "native" means the third wave. | — |
| utopian-commune | Utopian Commune | 🌻 | An experiment in living, defended by paperwork or by walls. | req independent |
| nomad-rendezvous | Nomad Rendezvous | 🦌 | The fleets meet here by season; the charts mark the date. | ↑voidlife |
| diaspora-hub | Diaspora Hub | 🧳 | The expatriates' port of call: remittances, news, return tickets. | — |
| festival-world | Festival World | 🎭 | Entertainments bright enough to see from orbit. | ↑stations |
| fashion-capital | Fashion Capital | 👗 | What they wear here, the sector wears next year. | req highTech · cap sector 2 |
| sporting-circuit | Sporting Circuit | 🏆 | The games pass through, and the whole system turns out. | ↑stations |
| broadcast-hub | Broadcast Hub | 📺 | The signals from here tell the sector what to think. | req highTech · cap sector 3 |
| company-town | Company Town | 🏢 | One corporation owns the docks, the wages and the law. | — |

### environment — the system is a place

| id | name | icon | reading | rules |
|---|---|---|---|---|
| garden-world | Garden World | 🌎 | A whole living biosphere, kept whole by treaty. | ↑worlds |
| resort-world | Resort World | 🏖️ | Pleasure under foreign suns, at exchange rates to match. | req core |
| wild-frontier | Wild Frontier | 🏹 | Untouched land, game and silence; the rich keep lodges. | req lowTech |
| phenomenon-tourism | Phenomenon Tourism | ⚡ | They come to watch the void do what it should not. | req anomaly · ↑phenomena |
| terraforming-project | Terraforming Project | 🌱 | The work is the economy; the world is still being decided. | req highTech |
| doomed-world | Doomed World | 💀 | The evacuation is scheduled; speculators circle the date. | cap sector 2 |
| dark-reserve | Dark Reserve | 🌑 | No broadcasts, no drive flares: the silence itself is protected. | cap sector 2 |

### shadow — the system hides something

| id | name | icon | reading | rules |
|---|---|---|---|---|
| pirate-port | Pirate Port | 🏴‍☠️ | Protection is paid to the raiders who collect it. | ↑raiders |
| black-bazaar | Black Bazaar | 🕳️ | Everything has a price, and the price is never only credit. | — |
| cult-stronghold | Cult Stronghold | 🕯️ | A creed's armed wing trains where the state prefers not to look. | req unstable |
| secret-prison | Secret Prison | 🚪 | It does not appear on the charts its own state issues. | cap state 1 |
| forbidden-lab | Forbidden Lab | ☢️ | Research that must not surface, kept where the light doesn't. | req highTech |
| mercenary-hall | Mercenary Hall | 🗡️ | Desperate men, honest contracts, a very busy notary. | — |
| salvage-claim | Salvage Claim | 🛰️ | One rich hulk and the standing fight over who strips it. | ↑derelicts |

Provenance, one line: Traveller trade codes and bases, the classic forge/agri/shrine/fortress/penal/quarantine
world classes, cross-bred with this fork's own anomaly families — deliberately complementary to the SWN tag
catalog's descriptive role.

## 6. Phases

| Phase | Scope | Key files | Acceptance | Size |
|---|---|---|---|---|
| **0 — this plan** ✅ | The design and catalog above. | this file | — | S |
| **1 — Catalog** ✅ | `system-hooks.json` (79) + `system-hooks.ts` + `system-hooks.test.ts`: ids kebab-case, names unique, readings non-empty, glyph icons valid, groups valid, requires from the 18-fact vocabulary (`stateCapital`/`provinceCapital` for `bureau-world`/`vassal-court`), caps valid, boosts known families (`boost: string[]`), 29 uncapped fallback hooks (≥10), the flavor guard. | `src/data/system-hooks.*` | The content tests pass. | L |
| **2 — Shared chart facts** ✅ | `ChartFacts` extracted to `src/model/astral/chart-facts.ts`, vocabulary extended to 19 facts (§4.3); `world-tags.ts` reads the shared module unchanged. | `chart-facts.ts`, `chart-facts.test.ts`, `world-tags.ts` | The tag suites pass unchanged; new facts tested. | S–M |
| **3 — Model** ✅ | The roll pass (order, quotas, 4× anomaly boosts, fallback), `systemHookFor` / `nextHook` / `eligibleHooks` / `hookReadingHtml`, `Burg.systemHook`, `Burgs.setSystemHook` / `rollSystemHook` on the edit journal. | `src/model/astral/system-hooks.ts`, `burgs-generator.ts`, `edit-journal.ts` | Determinism; quotas; stored wins; unknown falls back; the journal round-trip. | M |
| **4 — Surfaces** ✅ | Overview Reason column (icon + name, search + CSV), editor Reason block (Roll + grouped select + `.astral-hook` card), `systemTip` line (`StarSystem.hook`), and `systemHooksMap` batch pass. | `astral-systems.ts`, `astral-system-editor.ts`, `astral-naming.ts`, `tag.css` | Overview, editor, and tooltip tests pass. | M |
| **5 — Chart icon (optional)** | The hook emoji on the system marker, zoom-gated, behind a Display chip. | `src/renderers/astral/system-markers.ts` | Toggling the chip redraws. | S |
| **6 — Dynamic readings (optional)** ✅ | The `{good}` token interpolates each system's leading produced good (`burg.production` by value, `pack.cells.good` deposit fallback, else `"one export"`). | `system-hooks.ts`, `system-hooks.json` | `major-exporter` names each system's own good. | S |
| **7 — Implications (optional)** | 2–4 play bullets per hook (`implications: string[]`), rendered under the reading. | data + formatter | The block reads substantially. | L |
| **Parked** | Mechanical economy effects (a forge-world weight on industry), pack renames, fantasy-burg hooks, hooks driving organizations or characters. | — | — | — |

## 7. Testing

- **Catalog:** the Phase 1 content tests.
- **Model:** same seed, same hooks; quotas respected per scope (two fleet anchorages per state, one holy world
  per religion, one cradle per culture); a boost multiplies but never gates; stored ids win and never shift;
  unknown ids fall back; a roll differs from the current hook; picks are never gated; a neighbour's stored
  claim shifts only derived hooks.
- **Coverage:** on several seeds and settings, every non-removed burg resolves a hook.
- **Journal:** `setSystemHook` is recorded and replays.
- **Shell:** the overview column and search; the editor Roll and select write through `tryEdit`.
- **Standard guard:** no hooks UI outside Astral view; the burg specs pass unchanged.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Content volume (79 readings, later implications) | Phase 1 is the long pole, like the tags; the catalog test only requires what shipped. |
| Quota coupling: one GM pick shifts other systems' derived hooks | Stored hooks never shift; the pass recomputes deterministically; the wiki says so plainly. |
| Quota starvation on tiny charts | Caps are small and scoped; the fallback pool is uncapped; a starved scope just rolls elsewhere. |
| Boost predictability (ruins marker → always precursor ruins) | Boosts are weights, several hooks share a family, and rolls remain seeded. |
| Vocabulary confusion with world tags | The wiki's layer table (§1); hooks name the function, tags the trope. |

## 9. Out of scope

- Multiple hooks per system; a "no reason" null hook (every system gets one — locked decision 1).
- Writing hooks into notes, the sector briefing export.
- Mechanical effects on the economy, the military or generation (parked in Phase 7+).
- Hooks on fantasy-side burgs or a fantasy hook set.

## 10. Open choices

- **Capitals in the roll:** they roll like everyone else (recommended, locked decision 6), with capital-gated
  hooks (`bureau-world`, `vassal-court`) giving their chart presence a *function*. The alternative — capitals
  read "Seat of Government" fixed and roll nothing — stays open until Phase 4 shows how the column reads.
- **Search namespace:** hook names join the overview's plain-text search (recommended) vs a `!hook` prefix
  query.
