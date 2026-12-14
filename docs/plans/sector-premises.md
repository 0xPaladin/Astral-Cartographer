# Plan — Sector Premises

**Created:** 2026-12-14. **Status:** Proposed, no implementation yet.

**Companions:** [setting-content.md](setting-content.md), [automation-scripts.md](automation-scripts.md),
[system-society-roadmap.md](system-society-roadmap.md), [sector-persistence.md](sector-persistence.md).
**User docs to follow:** [Setting packs](../wiki/Setting-Packs.md), [Astral Cartographer](../wiki/Astral-Cartographer.md),
[Scripting](../wiki/Scripting.md).

---

## 1. Goal

A **premise** is the situation a sector is generated into, under a setting: which powers exist, how big they are,
what they think of each other, what space lies between them, and whether they are at war. It is the "sub-setting"
asked for: a situation inside a setting, not a new setting. The setting still supplies the fiction (culture pool,
name bases, vocabulary, technology band); the premise supplies the geopolitics.

The first two premises are the ones asked for:

- **The Neutral Zone** (Astral Trek): a human power, two semi-hostile neighbours, and an unclaimed demilitarized
  corridor between them.
- **The Besieged Sector** (Grimdark): a large Imperial block, one large hostile empire that is the obvious threat,
  and a few small opportunists on the flanks.

A premise is not a setting (it does not change the culture set or the tech band) and not a system regime (which
decides how one star system's cultures branch). It is a sector-scale cast, applied while the sector generates.

## 2. Locked decisions

| # | Decision | Why |
|---|---|---|
| 1 | **Premises are engine features applied inside generation**, not post-generation scripts. | Provinces, development, fleets, zones, world tags and history all generate after `states`; moving borders afterwards would leave every one of them stale. |
| 2 | **A premise never changes the setting's content.** | The setting owns cultures, name bases, vocabulary, goods and the development band. A premise only chooses among them and shapes the map. |
| 3 | **Data-driven registry, like setting packs.** | One `SectorPremise` record per situation; generators get hooks, not per-premise branches. |
| 4 | **Deterministic.** | All rolls seed from the map seed and the premise id; no draw-time randomness. |
| 5 | **The result is ordinary state.** | Cells, diplomacy, campaigns and zones are saved as they always were. The only new save field is the premise id in `options.generation`. |
| 6 | **Default is no premise; old maps load unchanged.** | The schema default is `""`, so no migration is needed. |
| 7 | **Scripting is the authoring tier, not the generator.** | Policy in scripts, math in primitives (the scripting plan's rule). Phase 5 exposes the primitives so a premise can be written as a script pack; the shipped premises stay data. |

## 3. Current state (verified)

- **Setting packs** are a fixed interface: culture set, name bases, vocabulary, goods, system population scale,
  economy mode, development band and eras (`src/data/settings/types.ts:72`). Choosing a setting also sets the
  culture set (`src/shell/shell-state.ts:1184`) and writes `options.generation.setting` (`:4382`).
- **Cultures** come from the set's list, each with an `odd` inclusion chance and a habitat `sort`
  (`src/model/society/cultures-generator.ts:1167` AstralTrek, `:1262` Grimdark, `generate()` `:2210`).
- **Development** clamps each culture to the setting band and rolls unclaimed cells from the feral band
  (`src/model/society/development-generator.ts:131`, feral branch at `152`).
- **Empires** are one state per capital (`src/model/political/states-generator.ts:472`), sized by an expansionism
  roll of 1 to 1 + Size Variety (`449`, `483`) and a multi-source expansion (`588`). Independent Systems leave
  neutral land through the same expansion, with a quota (`618`-`630`). Relations roll by distance (`857`), wars
  start from random rivals (`934`).
- **Model primitives already exist**: `States.setExpansionism` (`1467`), `setRelation` (`1474`), `recalculate`
  (`1503`), `setCells` (`1903`), `Zones.add` (`src/model/political/zones-generator.ts:89`).
- **Pipeline order** (`src/model/generation-pipeline.ts:39`): `burgs`, `realmHubs`, `states`, `development`,
  `stateStatistics`, `stateForms` (alerts are computed here), `provinces`, `military`, `zones`, `history`.
- **The shell** has the Sector Civilizations section (`src/shell/tabs/create-tab.ts:297`) and applies sector options
  in `applySectorOptionsToFmg` (`src/shell/shell-state.ts:4346`).
- **Scripting** registers 29 verbs; none generate, resize, release land, declare war, add a zone or set a culture.
  `@on` fires only on `! emit` inside the same script, and the Play Mode host wires no capability runner. The literal
  argument and loop-record defects found in review are fixed in `d01fea65`.
- **Precedent**: system culture regimes resolve their own effective pack and culture set per star system
  (`src/model/system/system-society.ts:840`, `860`). A premise is the sector-scale analogue.

## 4. Architecture

```text
options.generation.premise ──► SectorPremise registry (src/data/premises/)
                                     │
        ┌────────────────────────────┼─────────────────────────────┐
        ▼                            ▼                             ▼
  Cultures.generate          Burgs / States.generate        Development / Zones
  required cultures first    cast, quotas, buffer, war      buffer tech, zone, invasion
                                     │
                                     ▼
                           ordinary pack state (cells.state,
                           diplomacy, campaigns, zones)
```

### 4.1 The premise record (`src/data/premises/`)

```ts
interface SectorPremise {
  id: string;                       // "trek-neutral-zone"
  label: string;
  blurb: string;
  settings: string[];               // setting pack ids it applies to
  requiredCultures?: string[];      // exact culture names, selected before the odds
  cast: PremiseRole[];
  buffer?: PremiseBuffer;
  war?: { attacker: string; defender: string };  // role ids
}

interface PremiseRole {
  id: string;                       // "anchor" | "rival" | "opportunist"
  count: number;
  match: { ancestry?: string; base?: string[]; excludes?: string[] };  // culture filter
  size: { min: number; max: number };            // share of claimed land
  relations: Record<string, string>;             // role id → RELATIONS key
}

interface PremiseBuffer {
  between: [string, string | string[]];          // role id, or role ids
  width: number;                                 // cells on each side of the shared border
  systems: "independent" | "uninhabited";
  development: "border" | "feral" | number;
  zone: { name: string; type: string };
}
```

Files: `types.ts`, `trek-neutral-zone.ts`, `grimdark-besieged.ts`, `index.ts` (`SECTOR_PREMISES`,
`getPremise(id)`, `premisesForSetting(id)`).

### 4.2 Option, state and UI

- `options.generation.premise: z.string().default("")` in `src/model/options/options-schema.ts`.
- Shell state `civPremise`, written by `applyCivOptionsToFmg` (`src/shell/shell-state.ts:4382`) and carried in the
  state envelope (`src/bridge/world-persistence.ts:903`).
- **Create → Sector Civilizations**: a **Premise** select under **Setting**, listing `premisesForSetting(civSetting)`
  plus "None", with the premise's blurb below it. Changing the setting resets a premise that does not belong to it.
- Recipes already snapshot `options.generation`, so a rebuilt world keeps its premise.

### 4.3 Generation hooks

A new model module `src/model/political/premises.ts` holds the seeded logic; generators only call it.

1. **Required cultures** — `Cultures.generate` selects a premise's `requiredCultures` before the `odd` draw.
2. **Capital pinning** — a new pipeline step after `realmHubs` and before `states`: when no capital's culture
   matches the anchor, promote the best burg of that culture (`burg.capital = 1`) and demote the weakest other
   capital so the empire count is kept.
3. **Casting and quotas** — inside `States.generate`, after `createStates()`: assign roles to states (anchor first,
   the rival farthest from it, opportunists around the pair), seeded and matched by `culture.ancestry` / `base`.
   Return each role's land quota.
4. **Expansion** — `expandStates` caps each state's claimed cells at its quota (the same pattern as the free-burg
   neutral quota) and skips cells of an existing premise zone, so a neutral band is never re-claimed.
5. **Relations and war** — after `generateDiplomacy()`: write the role matrix with `States.setRelation`, and for a
   `war` call a new `States.declareWar(attacker, defender)` primitive: an open campaign, `Enemy` both ways, a
   chronicle line. Alerts, military spending and invasion zones follow downstream.
6. **The buffer** — inside `States.generate`, right after expansion and before normalize, naming and neighbours, so
   areas and state names reflect it: find cells where the cast sides touch, take a band of `width` cells into both
   sides, release it to state 0 with `States.setCells(0, band)`, and store it as a zone (`Zones.add`) whose cells
   block future expansions. No regrowth happens during generation; `recalculate()` reads the zone and skips its cells.
7. **Development** — `generateAstral` gives cells inside the buffer the premise's rule: `"border"` keeps the average
   development of the states bordering the zone, instead of the feral roll.
8. **Zones** — `Zones.generate` marks the premise zone's cells used, so disease and famine avoid it. The forced war
   feeds the existing Invasion zones through the campaign path (`zones-generator.ts:162`).

Because the hooks sit inside `States.generate` and the pipeline, everything after them (state forms and alerts,
provinces, routes, development, religions, markets, fleets, zones, history, world tags) sees the shaped map.

## 5. The first two premises

### 5.1 `trek-neutral-zone` — The Neutral Zone (Astral Trek)

| Role | Count | Match | Share of land | Relations |
|---|---|---|---|---|
| `anchor` | 1 | `ancestry: "Human"` | 28–34% | `Suspicion` to both neighbours |
| `neighbour` | 2 | any non-human | 12–16% each | `Suspicion` to the anchor, `Neutral` to each other |

Buffer between `anchor` and `[neighbour, neighbour]`: 2 cells, systems independent, development `border`, zone
"Neutral Zone". No war.

Reads as: the human power on one side, two wary powers on the other, an unclaimed high-tech corridor between them,
and border systems whose world tags roll from `border` and low `unstable` rather than war.

### 5.2 `grimdark-besieged` — The Besieged Sector (Grimdark)

| Role | Count | Match | Share of land | Relations |
|---|---|---|---|---|
| `hegemon` | 1 | `ancestry: "Human"` (`grimdark-gothic`) | 32–38% | `Enemy` to the threat, `Suspicion` to the opportunists |
| `threat` | 1 | any non-human | 26–32% | `Enemy` to the hegemon, `Neutral` to the opportunists |
| `opportunist` | 3 | any, excluding the two above | 3–5% each | `Suspicion` to the hegemon, `Neutral` to the threat |

`war: { attacker: "threat", defender: "hegemon" }`. No buffer: the front is the war.

Reads as: the Imperial block, the hostile empire pressing it, three small powers trading on the chaos. The open
campaign raises both alerts, military budgets and invasion zones, and makes the border systems eligible for the
"Battleground" and "Civil War" tags, whose requirements read a border and war alert.

## 6. Phases

| Phase | Scope | Key files | Acceptance | Size |
|---|---|---|---|---|
| **0 — Scaffolding** | Premise types and registry with a `none` entry, `options.generation.premise`, shell state, Create select, envelope persistence. No generation change. | `src/data/premises/*`, `options-schema.ts`, `shell-state.ts`, `create-tab.ts`, `world-persistence.ts` | Choosing a premise is saved with the map; none changes the current output. | S |
| **1 — Cast and sizes** | Required cultures, capital pinning, role casting, per-state quotas in `expandStates`. | `cultures-generator.ts`, `generation-pipeline.ts`, `states-generator.ts`, `premises.ts` | With a fixed seed the anchor is the expected culture, shares fall within the role bands, and a map without a matching state warns and skips. | M |
| **2 — Neutral space** | Border band, release to neutral, zone as the storage, block on recalculate, buffer development. | `premises.ts`, `states-generator.ts`, `development-generator.ts`, `zones-generator.ts` | The band is unclaimed, the zone exists, border development stays in band, and `States.recalculate()` does not re-claim it. | M |
| **3 — Relations and war** | Role matrix, `States.declareWar`, chronicle line, forced campaign; verify alerts, fleets and invasion zones follow. | `states-generator.ts`, `premises.ts` | Relations match the premise exactly; the besieged sector has an open campaign, alert 3+, invasion zones and a war chronicle entry. | S |
| **4 — The first two premises and docs** | The two data files filled in, Create blurbs, wiki page `Premises.md`, updates to `Setting-Packs.md` and `Astral-Cartographer.md`. | `src/data/premises/*`, `docs/wiki/*` | Both premises generate and read as described in section 5. | M |
| **5 — Scripting surface** | Verbs `sector.premise.apply`, `world.state.setExpansionism`, `world.state.setCulture`, `world.state.declareWar`, `world.state.carveBuffer between width zone`, `world.culture.require`, `sector.generate`; a `sector:generated` event delivered to pinned scripts' `@on`. | `src/bridge/scripting/*`, `src/shell/scripting/*`, `src/shell/shell-state.ts` | A premise can be authored as a script pack, run dry, exported and replayed; the built-in data premises are unchanged. | M |
| **6 — Parked** | Play Mode capability host, per-system premise flavour, more premises (Verse's Junction/Cage/Anvil/Maw). | — | — | — |

Phase 5 depends on the script fixes already landed (`d01fea65`); phases 1-4 do not.

## 7. Tests

- **Data**: every premise's `settings` exist; every cast match resolves at least one culture in each listed setting;
  role sizes leave room for a buffer; every relation is a `RELATIONS` key.
- **Casting** (scenario, fixed seed): anchor culture and ancestry, role order, distinct states, fallback when the
  culture or the states are missing.
- **Sizes** (scenario): each role's land share inside its band ±5 points; sum plus buffer below 100%.
- **Buffer** (scenario): cells unclaimed, zone present and named, border development in band, re-expansion skips it.
- **War** (scenario): campaign open, `Enemy` both ways, alerts raised, invasion zones exist, chronicle line present,
  and the military and world tags reflect it.
- **Persistence**: `.map` and `.sector.gz` round-trip the premise id and its results; an old map without the field
  opens with no premise.
- **Shell**: the select filters by setting, resets on an incompatible setting, and writes `generation.premise`.
- **Scripting** (Phase 5): each new verb in commit, plan and sandbox; `sector:generated` reaches a pinned `@on`;
  a premise script pack exports and imports.
- Playwright only when asked; premise checks are scenario tests.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Downstream state goes stale | All hooks run inside generation before development, state forms, provinces, fleets and zones. The premise never runs after `AstralMode.enter`. |
| Non-determinism across saves | RNG seeded from `${seed}/premise/${id}`; no `Math.random`; results are ordinary state, so a load never re-runs the premise. |
| Culture or capital missing | Required cultures are selected first; a missing culture or too few states skips the premise with a logged warning rather than generating a half-cast. |
| Neutral band re-claimed by editors | The band is a zone; `expandStates` skips zone cells while a premise is set. |
| Scope creep into scripting | Phases 1-4 ship the engine and the two premises; Phase 5 only exposes primitives. |
| Size variety fights the quotas | Quotas cap, they do not force growth; the tests assert tolerances, and a role that cannot reach its minimum is accepted rather than faked. |

## 9. Out of scope

- A visual premise editor or node graph.
- Premises at system scale (culture regimes already cover systems).
- Changing a setting's cultures, bases, vocabulary or technology band.
- Deleting systems inside a neutral zone (the plan keeps them as independents).
- The Play Mode capability host and app-event delivery beyond `sector:generated`.
- New `.map` records: the premise id rides in the settings block.

## 10. Open choice

The buffer keeps its systems as independents by default, so the corridor is unclaimed rather than uninhabited. If the
intent is truly empty space, the premise's `systems: "uninhabited"` can remove or hide them in Phase 2; the plan
recommends the unclaimed reading because it leaves the systems editable and the economy intact.
