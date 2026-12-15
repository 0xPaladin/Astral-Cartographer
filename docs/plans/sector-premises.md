# Plan — Sector Premises

**Created:** 2026-12-14. **Status:** Phases 0–5 shipped; phase 6 parked.

**Companions:** [setting-content.md](setting-content.md), [automation-scripts.md](automation-scripts.md),
[system-society-roadmap.md](system-society-roadmap.md), [sector-persistence.md](sector-persistence.md).
**User docs to follow:** [Setting packs](../wiki/Setting-Packs.md), [Astral Cartographer](../wiki/Astral-Cartographer.md),
[Scripting](../wiki/Scripting.md).

---

## 1. Goal

A **premise** is a set of generic generation rules that shape how a sector's powers come out, on top of the setting
and the existing count options. The rules are orthogonal and optional:

- **One culture per empire** — an empire's land is one people; its borders follow the culture map.
- **One empire per culture** — every people seats exactly one empire, never two and never none: one Federation, one
  Imperium, one Tau, and every living culture has its empire.
- **At war** — a chosen share of the empires is at war; the largest pair draws first blood.
- **Dominant power** — one empire holds a chosen share of the land.
- **Neutral zone** — an unclaimed band between the largest power and its neighbours, or along every border.

The counts keep deciding how many: **Species / Cultures**, **Empires**, **Independent Systems**, **Galactic
Sectors %**, **Size Variety** and **Star Systems** still mean what they meant. The premise decides how the powers
relate to each other inside those numbers. Named **presets** — "Neutral Zone", "Besieged Sector" — are stored
combinations of the rules, not special cases: any ruleset can be built by hand, and the same rules apply in every
setting.

A premise is not a setting (it does not change the culture pool, name bases, vocabulary or technology band) and not a
system regime (which decides how one star system's cultures branch). It is a sector-scale set of constraints,
applied while the sector generates.

## 2. Locked decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Rules are generic; nothing is setting-specific.** | The setting supplies the fiction; a rule such as "one culture per empire" means the same in Trek, Grimdark and Verse. |
| 2 | **Rules are orthogonal and optional.** | Each reads the world the earlier steps produced and changes only its own concern; any subset composes. |
| 3 | **Rules never add a culture, a free system or a star system.** | The counts stay the author's, except that one empire per culture seats exactly one empire for every living culture; it may therefore seat more empires than the slider asks. Every other rule only caps or shapes. |
| 4 | **Presets are data over rules.** | "Neutral Zone" and "Besieged Sector" fill the toggles; the saved state is the ruleset, so an author can tweak a preset. |
| 5 | **Rules apply inside generation**, before development, state forms, provinces, fleets, zones and history. | Everything downstream must see the shaped map, or it goes stale. |
| 6 | **Deterministic.** | All choices seed from the map seed and the rule; no draw-time randomness. |
| 7 | **The result is ordinary state.** | Cells, diplomacy, campaigns and zones save as they always did. The only new settings field is the ruleset in `options.generation.premise`, which travels with recipes and world envelopes like the other generation requests. |
| 8 | **Default is no rules; old maps load unchanged.** | The schema default is `{}`, so no migration is needed. |
| 9 | **Scripting is the authoring tier, not the generator.** | Phase 5 exposes the primitives so a ruleset can be applied from a script; the engine stays TypeScript. |

## 3. Current state (verified)

- **Setting packs** are a fixed interface: culture set, name bases, vocabulary, goods, system population scale,
  economy mode, development band and eras (`src/data/settings/types.ts:72`). Choosing a setting also sets the
  culture set (`src/shell/shell-state.ts:1184`) and writes `options.generation.setting` (`:4382`).
- **Cultures** come from the set's list, each with an `odd` inclusion chance and a habitat `sort`
  (`src/model/society/cultures-generator.ts:1167` AstralTrek, `:1262` Grimdark, `generate()` `:2210`).
- **Development** clamps each culture to the setting band and rolls unclaimed cells from the feral band
  (`src/model/society/development-generator.ts:131`, feral branch at `152`).
- **Empires** are one state per capital (`src/model/political/states-generator.ts:472`), sized by an expansionism
  roll of 1 to 1 + Size Variety (`449`, `483`) and a multi-source expansion (`588`). Several capitals may share a
  culture today, which is how one people ends up with several empires. Expansion already prefers the state's own
  culture (`cultureCost`, `644`) but may enter another culture's land. Free burgs leave neutral land through the
  same expansion, with a quota (`618`-`630`).
- **Relations** roll by distance (`857`), wars start from random rivals (`934`), and state forms, titles and taxes
  are defined later in the same pass (`defineStateForms`, `1100`; alerts at `1255`).
- **Model primitives already exist**: `States.setForm` (`1425`), `setCulture` (`1448`), `setExpansionism` (`1467`),
  `setRelation` (`1474`), `recalculate` (`1503`), `setCells` (`1903`), `Zones.add`
  (`src/model/political/zones-generator.ts:89`).
- **Pipeline order** (`src/model/generation-pipeline.ts:39`): `burgs`, `realmHubs`, `states`, `development`,
  `stateStatistics`, `stateForms` (alerts are computed here), `provinces`, `military`, `zones`, `history`.
- **The shell** has the Sector Civilizations section (`src/shell/tabs/create-tab.ts:297`) and applies sector options
  in `applySectorOptionsToFmg` (`src/shell/shell-state.ts:4346`).
- **Scripting** registered 29 verbs before Phase 5; none generated, resized, released land, declared war or set a
  state's form. `@on` fired only on `! emit` inside the same script, and the Play Mode host wired no capability
  runner. Phase 5 adds the premise verbs and `sector:generated` (§17).
- **Precedent**: system culture regimes resolve their own effective pack and culture set per star system
  (`src/model/system/system-society.ts:840`, `860`). A premise is the sector-scale analogue.

## 4. Architecture

```text
options.generation.premise (rules) ──► Cultures / States / Development / Zones
      oneCulturePerEmpire                   expansion follows culture
      oneEmpirePerCulture                   one capital kept per culture
      dominantPower                         a land-share quota for one empire
      atWar                                 wars built to a participant share
      neutralZone                           a released, blocked band + a zone
                                              │
                                              ▼
                                    ordinary pack state
```

### 4.1 The rules (`src/data/premises/`)

```ts
interface PremiseRules {
  oneCulturePerEmpire?: boolean;
  oneEmpirePerCulture?: boolean;
  dominantPower?: { share: number };          // share of claimed land, 0.2–0.5
  atWar?: { share: number };                  // share of living empires at war, 0–1
  neutralZone?: {
    between: "largest-borders" | "largest-pair" | "every-border";
    width: number;                            // cells into each side, 1–5
    systems: "independent" | "uninhabited";
    development: "border" | "feral" | number;
    name?: string;                            // default "Neutral Zone"
  };
}

interface PremisePreset {
  id: string;
  label: string;
  blurb: string;
  rules: PremiseRules;
}
```

Files: `types.ts`, `presets.ts` (`neutral-zone`, `besieged`), `index.ts` (`PREMISE_PRESETS`, `getPreset(id)`).
The rules are the state; the presets are only chips in the UI.

### 4.2 Option, state and UI

- `options.generation.premise: PremiseRules` in `src/model/options/options-schema.ts`, all fields optional,
  default `{}`.
- Shell state `civPremise: PremiseRules`, written by `applyCivOptionsToFmg` (`src/shell/shell-state.ts:4382`) and
  carried in the state envelope (`src/bridge/world-persistence.ts:903`).
- **Create → Sector Civilizations**: a **Premise** fold under the counts:
  - preset chips: None, Neutral Zone, Besieged Sector (the list comes from the registry);
  - toggles and sliders: One culture per empire; One empire per culture; At war (0–100%); Dominant power (share);
    Neutral zone (width, between);
  - a caption saying the rules combine with the counts above, and that editing a toggle makes it custom.
- Recipes already snapshot `options.generation`, so a rebuilt world keeps its ruleset.

### 4.3 How each rule works

1. **One culture per empire** — in `expandStates`, a state may claim only cells of its own culture
   (`next.c ?? culture` compared with `cells.culture[e]`, the comparison the culture cost already makes), and the
   border smoothing in `normalize` moves a cell only into an empire of its own culture. Free burgs and the neutral
   lands keep their own culture rule. Without the next rule, a culture with several capitals still seats several
   empires; they split that culture's land. Burgs on a claimed cell join its empire even if a rare burg carries
   another culture; a strict burg pass is a later option.
2. **One empire per culture** — before `createStates` seats its empires, every living culture is given exactly one
   *surface* capital: its most populous capital is kept and the rest are demoted to ordinary burgs; a culture with no
   capital promotes its most populous surface burg to capital. The kept capital founds the culture's one empire, and
   with one culture per empire the demoted capitals sit inside its borders. The rule seats one empire for every living
   culture, so ten species mean ten empires: the Empires slider does not cap this rule. A culture with no burg at all
   cannot seat an empire and is skipped with a logged warning. Realm capitals (sky, underdark, …) are left to their
   realms; the rule seats surface empires, which is what the sector shell generates.
3. **At war** — when `atWar` is set, `generateDiplomacy` skips its random war declarations (relations still roll),
   and the rule then declares wars deterministically: the two largest empires first, then the largest unengaged
   empire paired with its largest free neighbour. When one more belligerent is needed to reach an odd target, that
   empire joins the largest belligerent instead. The target is the share of living empires at war (round to the
   nearest empire; any positive share is at least one war). A new `States.declareWar(attacker, defender)` primitive
   opens a campaign, sets `Enemy` both ways and writes the chronicle line. A share of `0` means no wars.
4. **Dominant power** — the empire seated on the largest land (then the most people; ties by id) gets a land quota
   of `share` of the land: its frontier is cheaper than the others' (a step of 1 against the base 10, growth ×10) and
   the normal growth limit does not stop it, while the quota does. The rest grow naturally, so the sector reads as
   one large block among a spread of smaller powers without changing the number of empires. If the dominant's
   accessible land is smaller than the quota, it takes what it can.
5. **Neutral zone** — inside `States.generate`, right after expansion and before naming and neighbours, the chosen
   sides (`largest-borders` the largest empire and its neighbours; `largest-pair` the two largest when they meet;
   `every-border` every pair of neighbours) are scanned for their shared border cells. A band of `width` cells is
   taken into each side (a capital keeps its seat), released to state 0, and stored as a zone. Every later claimer,
   states included, skips its cells, so a recalculation cannot eat the band; `Zones.generate` keeps the
   zone and lets troubles flow around it. Systems inside become independent; `development: "border"` gives the band
   the average development of the bordering empires, a number sets it, and `"feral"` keeps the feral roll.

Because the rules run inside `States.generate` and the pipeline, everything after them (state forms and alerts,
provinces, routes, development, religions, markets, fleets, zones, history, world tags) sees the shaped map.

## 5. Blending with the existing options

| Existing option | With the rules |
|---|---|
| **Empires** | Still the maximum number of capitals, except one empire per culture, which seats exactly one empire for every living culture and so may seat more than the slider asks. One culture per empire can leave an empire smaller than the roll would give; dominant power lifts one empire to its share. |
| **Species / Cultures** | Still the number of peoples. One culture per empire makes the borders follow the culture map; one empire per culture makes each people seat a single empire, with none left out. |
| **Independent Systems** | Sets the share of land left unclaimed: cultures and systems still fill the map, but states stop short, so the systems in the unclaimed land stay independent. A neutral zone is never claimed. |
| **Size Variety** | Still spreads the empires that are not the dominant one. |
| **Galactic Sectors %, Star Systems** | Unchanged. |
| **Setting** | Unchanged: cultures, name bases, vocabulary, technology band and era ladder still come from the pack. |

No rule adds a culture, a free system or a star system; one empire per culture may seat more empires than the
slider asks so that every living culture has its one empire.

## 6. The first two presets

| Preset | Rules | Reads as |
|---|---|---|
| **Neutral Zone** | `oneCulturePerEmpire`, `oneEmpirePerCulture`, `atWar: 0`, `neutralZone: { between: "largest-borders", width: 2, systems: "independent", development: "border" }` | Each people seats one empire, no wars, and an unclaimed corridor between the largest power and its neighbours. In Trek that is the human power and its wary neighbours; in any setting it is the same rule with that setting's peoples. |
| **Besieged Sector** | `oneEmpirePerCulture`, `dominantPower: 0.35`, `atWar: 0.67` | One large block, two thirds of the empires at war, the largest pair first, and the smaller powers caught around them. The Imperial flavour comes from the setting, not the rules. |

The Besieged Sector deliberately leaves `oneCulturePerEmpire` off: an empire that may claim only its own people
cannot grow to a third of the sector, so the besieger crosses peoples while `oneEmpirePerCulture` keeps the roster
one empire per people. Turning the culture rule on as well is a custom mix: it reads as homogeneous empires with a
smaller dominant block (the accepted degradation below).

The presets apply in any setting; the setting decides which cultures fill them and how the words read.

## 7. Phases

| Phase | Scope | Key files | Acceptance | Size |
|---|---|---|---|---|
| **0 — Rules scaffolding** ✅ | `PremiseRules` schema and registry, `options.generation.premise`, shell state, the Premise fold with toggles and preset chips, envelope persistence. No generation change. | `src/data/premises/*`, `options-schema.ts`, `shell-state.ts`, `create-tab.ts`, `world-persistence.ts` | A ruleset is kept in the generation requests (options, recipes, envelopes); an empty ruleset changes nothing. | M |
| **1 — Culture and uniqueness** ✅ | `oneCulturePerEmpire` in `expandStates` and `normalize`; `oneEmpirePerCulture` before `createStates`, including capital promotion for a culture that has none. | `states-generator.ts`, `premises.ts` | Every empire's cells share its culture; every living culture seats exactly one surface empire; a culture with no capital gets one promoted; a culture with no burg is skipped with a warning. | M |
| **2 — Sizes and war** ✅ | `dominantPower` quota; `atWar` share with the war-skipping diplomacy flag and `States.declareWar`. | `states-generator.ts`, `premises.ts` | The dominant empire's share sits in band; the war participant share matches the setting including 0, 1/3, 2/3 and 1. | M |
| **3 — Neutral zone** ✅ | Border band selection, release, zone storage, block on all claimers, buffer development. | `premises.ts`, `states-generator.ts`, `development-generator.ts`, `zones-generator.ts` | The band is unclaimed, the zone exists, border development stays in band, and `States.recalculate()` does not re-claim it. | M |
| **4 — Presets and docs** ✅ | The two presets, Create blurbs, wiki page `Premises.md`, updates to `Setting-Packs.md` and `Astral-Cartographer.md`. | `src/data/premises/*`, `docs/wiki/*` | Both preset combinations generate and read as described in section 6; any rule can be toggled independently. | S |
| **5 — Scripting surface** ✅ | `sector.setPremise(rules)`, `world.state.setForm`, `world.state.declareWar`, `world.state.carveZone between width`, `sector.generate`; a `sector:generated` event delivered to pinned scripts' `@on`. | `src/bridge/scripting/*`, `src/shell/scripting/*`, `src/shell/shell-state.ts` | A ruleset can be applied from a script, run dry, exported and replayed. | M |
| **6 — Parked** | Uniform government form (all monarchies, all republics), uniform culture type, uninhabited buffers, relations rules, Play Mode capability host. | — | — | — |

Phase 5 depends on the script fixes already landed (`d01fea65`); phases 0–4 do not.

## 8. Tests

- **Rules data**: every rule key round-trips through the schema; presets contain only known rules; an empty ruleset
  equals the current output.
- **One culture per empire** (scenario, fixed seed): every living state's land cells all carry the state's culture;
  the same count of empires and cultures as without the rule.
- **One empire per culture** (scenario, fixed seed): every living culture seats exactly one surface empire; no two
  living empires share a culture; a culture without a capital has its most populous burg promoted; a culture without
  a burg is skipped with a warning; the count follows the cultures, not the slider.
- **At war**: participant share equals the target for 0, 1/3, 2/3 and 1; `Enemy` relations both ways; a campaign is
  open for every war; no random wars are added when the rule is on.
- **Dominant power**: the dominant empire's land share sits in band ±5 points; the other empires keep their natural
  size variety rather than a fixed share.
- **Neutral zone**: the band is state 0, the zone is saved and named, systems inside are independent, and
  `States.recalculate()` leaves the band unclaimed; the free share leaves it unclaimed.
- **Blends** (scenario): each rule alone and all five together, on a Trek and a Grimdark sector; counts and culture
  set are identical to the same seed without rules.
- **Persistence**: `.map` and `.sector.gz` round-trip the ruleset and its results; an old map without the field
  opens with no rules.
- **Shell**: presets fill the toggles, editing one makes it custom, and the ruleset is written to
  `generation.premise`.
- **Scripting** (Phase 5): the new verbs in commit, plan and sandbox; `sector:generated` reaches a pinned `@on`.
- Playwright only when asked; premise checks are scenario tests.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Rules fight each other | Each rule degrades gracefully: a culture with no room leaves a small empire, a dominant share that cannot be reached is accepted, a zone narrower than a cell is skipped. Tests cover the five together. |
| Counts move | No rule adds a culture, free system or star system; one empire per culture may seat more empires than the slider asks, and the tests assert the cultures count per seed. |
| A culture has no burg | The rule cannot seat an empire without a settlement; it skips that culture with a logged warning instead of founding a burg. |
| Downstream state goes stale | All rules run inside generation before development, state forms, provinces, fleets and zones; nothing runs after `AstralMode.enter`. |
| Non-determinism across saves | RNG seeded from `${seed}/premise/${rule}`; results are ordinary state, so a load never re-runs the rules. |
| Neutral band re-claimed by editors | The band is a zone; `expandStates` skips zone cells while a premise is set. |
| UI growth | The rules share one fold with the counts; presets are one row of chips. |
| Size variety fights the dominant quota | The quota caps, it does not force growth; the tests assert tolerances. |

## 10. Out of scope

- A visual premise editor or node graph.
- Premises at system scale (culture regimes already cover systems).
- Setting-specific premise content or lore: presets are generic combinations.
- Uniform government form, uniform culture type and relations rules (parked in Phase 6).
- Deleting systems inside a neutral zone (the plan keeps them as independents).
- The Play Mode capability host and app-event delivery beyond `sector:generated`.

## 11. Open choices

- **"One type of empire"** is **one empire per culture**: no repeated people, so there is one Federation, one
  Imperium, one Tau, and every living culture seats its empire. A uniform government form (all monarchies, all
  republics) and a uniform culture type are different rules and stay parked.
- **Buffer systems**: kept independent by default, so the corridor is unclaimed rather than uninhabited; an
  `"uninhabited"` option can remove or hide them later.
- **Relations**: no rule sets `Suspicion` or `Rival`; the existing diplomacy already weights neighbours toward
  suspicion and rivalry, and `atWar` covers open war.

---

## 12. Phase 0 completion record (done)

**Shipped (2026-12-14):** the ruleset type and preset registry (`src/data/premises/types.ts`, `presets.ts`,
`index.ts`), the shared schema (`src/model/options/premise-schema.ts`), `options.generation.premise` (default
`{}`), the shell's `civPremise` through Create, generation, recipes and envelopes, and the Create **Premise** fold:
preset chips, the five rule controls, their value readouts and the preset blurb. No generator reads the rules yet,
so an empty and a filled ruleset both generate the same map.

- **Rules:** one culture per empire; one empire per culture (every living culture seats one, no repeats); at war
  (0–100%); dominant power (20–50%); neutral zone (1–5 cells, between the largest power and its neighbours, the two
  largest, or every border).
- **Presets:** `neutral-zone` and `besieged`, generic combinations that the chips fill the controls with.
- **Persistence:** `options.generation.premise` rides the generation requests: the browser's options, each world
  recipe's civ record and the sector envelope's `civPremise`. A plain `.map` saves the shaped result, as with every
  other generation request; old recipes and maps default to no rules.
- **Tests:** preset/schema bands and failed matches; the options default and repair; recipe round-trip and the old
  recipe default; Create preset, toggle, blurb and generation-options wiring.

**Verification:** `tsc` clean; full unit suite **458 files / 5,461 tests** green; lint clean.

---

## 13. Phase 1 completion record (done)

**Shipped (2026-12-14):**

- `src/model/political/premises.ts`: `Premises.oneCulturePerEmpire()` and `Premises.seatEmpires()`.
- `States.generate` seats one surface empire per living culture before `createStates`: the most populous capital of a
  culture is kept and the rest are demoted; a culture without a capital promotes its most populous surface burg; a
  culture without a burg is skipped with a logged warning. People rank by `burg.population` when it exists, else by
  the settlement score the burg sits on; ties go to the lower id, so the seating is deterministic.
- `expandStates` refuses a state any cell of another culture, and `normalize` moves a cell only into an empire of its
  own culture, so the wildland border cannot leak in.
- Realm capitals stay with their realms: the rule seats surface empires, and the sector shell generates no realm
  burgs.
- Tests: `premises.test.ts` (keep, demote, promote, warn, rule off) and `premises.scenarios.test.ts` (ten cultures
  with the Empires slider at four, all ten seated; homogeneous ownership with both rules and with only the culture
  rule).

**Verification:** `tsc` clean; political suites **36 files / 468 tests**; scenario suites **7 files / 72 tests**;
full unit suite **459 files / 5,463 tests** green; lint clean.

---

## 14. Phase 2 completion record (done)

**Shipped (2026-12-14):**

- `Premises.atWarShare()` and `Premises.declareWars(declareWar)`: with the rule set, `generateDiplomacy` skips its
  random war declarations and the rule declares wars until the asked share of living empires is at war. The two
  largest empires fight first, then the largest unengaged empire against its largest free neighbour; an odd last
  belligerent joins the largest belligerent. A share of 0 starts none; any positive share starts at least one war.
- `States.declareWar(attacker, defender, name?)`: an open campaign on both states, `Enemy` both ways, a chronicle
  line, named after the traditional `<attacker>-<defender>ian War` (the defender's leading vowels trimmed) unless a
  name is given.
- `Premises.dominantQuota(states, land)` and the expansion quota: the empire on the largest land (then the most
  people, then the lower id) is given a share of the land. Its frontier is cheaper (a step of 1 against the base 10,
  growth ×10) and the normal growth limit does not stop it, so the quota caps it; the other empires expand normally.
- Tests: unit coverage of the war selection (largest pair, neighbour, odd target, 0, 1/3, 2/3 and 1, rule off), the
  `declareWar` primitive and the dominant quota; scenario coverage of a 35% dominant block, an exact 2/3 war share
  with enemy symmetry on both sides, and a zero-share peace.

**Verification:** `tsc` clean; political suites **36 files / 473 tests**; scenario suites **7 files / 75 tests**;
full unit suite **459 files / 5,468 tests** green; lint clean.

---

## 15. Phase 3 completion record (done)

**Shipped (2026-12-15):**

- `Premises.cutNeutralZone()`: the chosen sides' shared border cells are found from the cell graph, since
  `findNeighbors` has not run yet; a band of `width` cells is grown into each side (a capital keeps its seat) and
  released to state 0. The zone carries the type `Neutral Zone` and the rule's name (default "Neutral Zone").
- `expandStates` refuses every claimer, states included, a cell of an existing zone, and `normalize` skips
  them, so `States.recalculate()` cannot re-claim the band. The band is cut once; an existing zone is reused.
- `Zones.generate` keeps the premise zone and marks its cells used, so disease, famine and the other trouble zones
  flow around it.
- `Development.generateAstral` gives zone cells the rule's development: `"border"` averages the development of the
  states bordering the zone, a number sets it, and `"feral"` leaves the feral roll.
- Systems inside the band stay independent (`systems: "independent"`); `"uninhabited"` remains parked.
- Test: a scenario cuts a two-cell `largest-borders` zone, asserts the band is state 0, the zone is named and kept,
  the peopled band cells carry border development (at least 40 on the Trek set), and a recalculation leaves the band
  unclaimed.

**Verification:** `tsc` clean; political suites **36 files / 473 tests**; scenario suites **7 files / 76 tests**;
full unit suite **459 files / 5,468 tests** green; lint clean.

---

## 16. Phase 4 completion record (done)

**Shipped (2026-12-15):**

- Scenario coverage for both presets, generated from `PREMISE_PRESETS` rather than hand-copied rules:
  - **Neutral Zone** seats one empire per culture, starts no war or enemy relation, and cuts a named neutral zone
    whose cells stay unclaimed, whose sides include the largest empire, and whose peopled cells carry border
    development.
  - **Besieged Sector** seats one empire per culture, gives the largest empire at least 30% of the land, and puts
    exactly `round(0.67 × empires)` at war with enemy relations on both sides; the rest stay at peace.
- The Besieged preset drops `oneCulturePerEmpire`: with the culture rule on, the dominant empire may claim only its
  own people's land, which capped it near 15% on the test seeds and read as a spread instead of one block.
  `oneEmpirePerCulture` still keeps the roster unique; the besieger crosses peoples. §6 records the reason.
- `docs/wiki/Premises.md` covers the rules, presets, blending with the counts and persistence.
- `Setting-Packs.md` gains a Sector Premises section, `Astral-Cartographer.md` a Sector Premises subsection, and
  `Home.md` lists the page.
- No UI change: the Create fold already renders the registry chips, toggles and blurbs.

**Verification:** `tsc` clean; lint clean; political + premise data **37 files / 476 tests**; scenario suites
**7 files / 78 tests**; full unit suite **459 files / 5,468 tests** green.

---

## 17. Phase 5 completion record (done)

**Shipped (2026-12-15):**

- `sector.setPremise rules` (`src/bridge/scripting/sector-capabilities.ts`): takes a preset id (`neutral-zone`,
  `besieged`), a JSON ruleset string, or a ruleset object from code; validates with `premiseRulesSchema` and stores it
  through the shell host. Plan and sandbox runs record the op without storing.
- `sector.generate`: starts a sector regeneration from the stored options and premise. The script run returns before
  the map finishes; the result arrives through the normal generation state.
- `world.state.setForm`, `world.state.declareWar` and `world.state.carveZone`: model-backed capabilities at sector,
  2D and globe scales. `carveZone` reuses the neutral-zone band logic (`Premises.cutZoneBetween`), releases the
  `width`-cell band into each side, and stores it as a `Neutral Zone` the next expansion skips.
- `sector:generated`: `generateSector` delivers the event to every pinned script's `@on` with `seed`, `systems`,
  `empires` and `zones`. Handlers can query, call other scripts and mutate the map; a failing handler is logged and
  the other pinned handlers still run.
- Host seam: `sector.setPremise` and `sector.generate` are optional `ScriptBridgeHost` methods, implemented by the
  shell adapter; a detached host reports "Sector generation is not attached".
- Tests: the five verbs in commit, plan and sandbox; preset id, JSON and object premise inputs; unknown premise
  rejection; `sector:generated` reaching a pinned handler, honouring `when`, and skipping non-matching scripts;
  a shell-mount generation whose pinned handler changes `civPremise`.
- Docs: `Scripting.md` adds the new verb families, the premise examples and the app event; `Premises.md` adds the
  scripting section.

**Verification:** `tsc` clean; lint clean; bridge/shell scripting + political **43 files / 503 tests**; shell-mount
**30 tests**; scenario suites **7 files / 78 tests**; full unit suite **460 files / 5,474 tests** green.
