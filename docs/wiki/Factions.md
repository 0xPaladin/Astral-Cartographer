## Organizations & Factions: Pathfinder 1e Downtime and Emergent Power

**Organizations** (data record `Faction`) represent major non-territorial groups operating across and beneath sovereign [States](Economy.md). While states hold cells and draw borders, organizations project influence through **Headquarters (HQs)**, **Branches (Outposts)** in burgs or star systems, Pathfinder 1e **Teams**, **Managers**, and **unlimited Buildings per site**, plus field armies derived at runtime from their martial teams (`FactionArmies`).

**Setting-driven catalog (Phases 1–5):** A shared archetype catalog in [organizations.ts](../../src/data/organizations.ts) backs both Sector and System creation. It adds **Megacorporation**, **Trade League**, **Research Institute**, **Intelligence Agency**, **Labor Combine**, **Media Network**, **Colonial Company**, **AI Collective**, **Xeno Order** and **Machine Order**; Pathfinder 1e organizations are represented as starting packages. Every shipped setting supplies its own labels, package names, defaults, name patterns and native additions through `SettingPack.organizations` — including Rogue Trader Dynasties in Astral Imperium and Forge-Cults in Grimdark — while Fantasy hides the sci-fi-only archetypes. Sector creation seeds the selected archetype package; System creation uses the same archetypes plus a starting-package selector, and blank names fall back to the pack's name patterns. Both overview tables, add forms, category filters and Manage Organization use the active setting's resolved labels and icons, with descriptions and catalog notes in the add rows; hidden or empty catalogs still allow custom organizations, and existing organizations with hidden archetypes show fallback labels. Starting package rosters are calibrated against the Pathfinder 1e downtime engine so reskins change presentation and defaults, never global rules.

Organizations across **both market and non-market states** (Command and Post-Scarcity) use unified **Pathfinder 1e *Ultimate Campaign* Downtime rules** grounded directly in **`gp`** and the five **Capitals** (`gp`, `Goods`, `Influence`, `Labor`, `Magic`):

- **No upstream extraction or cross-ledger waterfalls**: organizations do not draw from state budgets, province graft, or host system/burg economies, pay charter tithes, maintain stashes, or write automatic economic/stability modifiers onto host cities or states.
- **Direct tabletop tracking & scale**: track raw **Capitals**, add/move **Teams**, hire **Managers**, and add **unlimited Buildings & Rooms** at any site while choosing a multiplier **Scale** (`1×`–`10000×`) and setting **Corruption (%)** and **Stability (%)** directly.

---

### Categories and the 10 Major Archetypes

Procedural generation spawns at most one of each of **10 epic archetypes** (`EPIC_FACTION_IDS` in [factions-catalog.ts](../../src/data/factions-catalog.ts)) across **6 categories** (legacy types map through `LEGACY_FACTION_ALIASES`):

| Category | Archetypes | Typical Allegiance | Typical HQ |
| :--- | :--- | :--- | :--- |
| **1. Commercial** | `merchant_consortium` (Grand Merchant Consortium) | Chartered | Major Port or Trade Hub |
| **2. Adventuring** | `adventurer_guild` (Adventurers' Conclave), `arcane_college` (Arcane Conclave), `ranger_wardens` (Frontier Warden Order) | Autonomous or Chartered | Major or Frontier Burg |
| **3. Underworld** | `shadow_syndicate` (Shadow Brotherhood) | Clandestine | Port or Major Burg |
| **4. Religious** | `holy_order` (Crusader Knightly Order), `heretical_cult` (Apocalyptic Cult) | Chartered or Clandestine | Temple Burg or Ruin Marker |
| **5. Political** | `noble_league` (Claimant Confederacy) | Autonomous | Secondary Capital or Major Burg |
| **6. Martial** | `mercenary_company` (Iron Free Company), `dread_host` (Dread Sovereign Host) | Autonomous or Hostile | Prominent Burg or Wilderness Marker |

---

### Setting Archetypes and Starting Packages

The shared catalog keeps the ten procedural archetypes above and adds ten setting-driven archetypes. Archetypes define identity, category, defaults, icons, name patterns and a default starting package; starting packages separately define the Pathfinder teams, building template/rooms and optional capital a new organization receives. Packs can relabel, hide or add archetypes and packages without changing mechanics.

| Setting Archetype | Category | Default Scale | Starting Package / Facility |
| :--- | :--- | :---: | :--- |
| **`megacorp`** (Megacorporation) | Commercial | `1000×` | Corporate Combine — office/corporate guildhall |
| **`trade_league`** (Trade League) | Commercial | `1000×` | Trade League — trade shop / storefront |
| **`research_institute`** (Research Institute) | Adventuring | `100×` | Science institute — university classrooms, archive, offices and observation dome |
| **`intelligence_agency`** (Intelligence Agency) | Political | `100×` | Security directorate — bureau |
| **`labor_combine`** (Labor Combine) | Political | `100×` | Labor combine — guildhall |
| **`media_network`** (Media Network) | Political | `1000×` | Media network — theater |
| **`colonial_company`** (Colonial Company) | Commercial | `1000×` | Colonial Outpost — waterfront dock, storage, office and workstation |
| **`ai_collective`** (AI Collective) | Adventuring | `1000×` | Machine assembly — library / archive |
| **`xeno_order`** (Xeno Order) | Religious | `100×` | Xeno order — temple |
| **`ai_order`** (Machine Order) | Religious | `100×` | Machine order — shrine |

- **Pack additions:** Astral Imperium adds **Rogue Trader Dynasty** (`rogue_trader`, using the trade-league package) and Grimdark adds **Forge-Cult** (`forge_cult`, using the machine-order package).
- **Calibration:** Starting packages are checked against generated Pathfinder downtime output in `organization-packages.test.ts`. Legacy PF organizations yield `2.8–8.9` Take-10 gp per scale; every shipped setting's archetype packages yield positive net output within `2.5–9.0` gp per scale, with positive headcount and at least one facility. Outlier rosters were tuned directly—research institutes use a university subset and colonial companies a waterfront outpost subset—rather than changing downtime rules.
- **Creation:** Blank names use the resolved pack name pattern; custom organizations remain available with a blank archetype/package. System organizations record `archetypeId` and slice link to the shared Sector `Faction`.

---

### Scale, Corruption, Stability, and Reach

Every organization keeps its Pathfinder scale alongside editable cohesion/risk values and geopolitical behavior:

* **Scale (`scale`, `1×`–`10000×`)**: Multiplies team headcount, manager wages, building/capital gp values, and Take-10 / rolled gp earnings; **does not** multiply d20 check modifiers or non-gp capital point counts (`Goods`, `Influence`, `Labor`, `Magic`). Standard world maps default to `10×`, Astral sectors to `1000×`, and `10000×` scales to galaxy-spanning megastructures (`Buildings`, `Facilities` `10×`, `Compounds` `100×`, `Installations` `1000×`, `Megastructures` `10000×`).
* **Corruption (`0–100%`)**: Stored directly on the organization (`faction.corruption`) and seeded by category and alignment if unset; directly editable in both the Overview table and Manage Organization header.
* **Stability (`0–100%`)**: Stored directly on the organization (`faction.stability`) and seeded by allegiance if unset; directly editable in both the Overview table and Manage Organization header. Low stability (`< 40%`) blocks autonomous `expand_network` agendas and makes unmanaged rooms vulnerable to seasonal disrepair.
* **Expansion scope (`expansionScope`)**: `local`, `province`, `state`, `culture`, `religion`, or `global` — guides where autonomous expansion looks for new branches.
* **Expansionism (`0.2–2.0`)** and **Sovereign ambition**: Shape Living World agenda choices and whether conquering a seat promotes the organization into a sovereign state.

---

### Sites, Unlimited Buildings, Teams, and Managers

#### HQ & Branches
Every organization anchors on one **HQ** (`FactionHq`) and zero or more **Branches / Outposts** (`FactionOutpost`):
* **Urban Sites**: Tied to a `burgId` (a burg in Standard view, or a star system in Astral view). Click the site link in Manage Organization to jump straight to its **Burg Editor** or **System Editor**.
* **Wilderness Sites**: Anchored to a danger marker (`dungeon`, `lair`, `ruins`, `cave`, etc.) without needing a burg entry.
* **Active vs. Pillaged**: Sites can be toggled between `Active` and `Pillaged`. Pillaged sites and their holdings are skipped from active downtime earnings.

#### Unlimited Buildings & Rooms per Site
Each active HQ and branch holds `node.buildings: BurgBuilding[]` (older single-`node.building` saves migrate automatically):
* **Add as many buildings as needed** at any HQ or branch from the 59+ Pathfinder templates or as a blank custom building.
* **Rename, switch templates, relocate between sites, or delete** individual buildings at any time.
* **Building Room Editor**: Click any building's name or room count to open the resizable room editor — rename the building, add or swap rooms, mark rooms `Internal` (excluded from income checks), or toggle `F` (**Furnished**, `+5` check bonus), `D` (**Fortified**), and `B` (**Broken**, halved bonus).

#### Teams & Managers
* **Teams**: Assign Pathfinder crews (`bureaucrats`, `cutpurses`, `guards`, `soldiers`, `laborers`, etc.) to any active site, adjust counts, move teams between sites, change capital output, or toggle `Internal`. Teams at a site with at least one building keep their full bonus; without a building at that site, their check bonus is halved (`floor(bonus / 2)`). Martial teams (`guards`, `soldiers`, `archers`, `cavalry`, etc.) also project runtime `ArmyBlock[]` forces via `FactionArmies`.
* **Managers**: Assign managers to a site or a specific building and toggle them active/inactive. Active managers charge scaled daily wages (`wageGp × scale`) against net Take-10 gp and mark the holding **Protected** (`🛡️`) rather than **Unmanaged** (`⚠`).

---

### Downtime Capitals, Action Buttons, and Seasonal Simulation

Every organization maintains a 5-part **Capitals Pool** (`faction.capital`):

| Capital | Scaled Create Value | Scaled Earned Cost | Daily Check Rule (`resolveDowntimeDay`) |
| :--- | :---: | :---: | :--- |
| **`gp`** | `1 gp` | — | `(roll + modifier) / 10 × scale` gp earned |
| **`Goods`** | `20 × scale gp` | `10 × scale gp` | `floor((roll + modifier) / 10)` points if `total >= 20` |
| **`Influence`** | `30 × scale gp` | `15 × scale gp` | `floor((roll + modifier) / 10)` points if `total >= 20` |
| **`Labor`** | `20 × scale gp` | `10 × scale gp` | `floor((roll + modifier) / 10)` points if `total >= 20` |
| **`Magic`** | `100 × scale gp` | `50 × scale gp` | `floor((roll + modifier) / 10)` points if `total >= 20` |

* **Action Buttons (Manual Resolution)**: In **Manage Organization**, click **`▶ Take 10 Day`** to resolve all checks at roll `10`, or **`🎲 Roll Day`** to roll a `d20` per capital modifier. Both deduct active manager wages, spend earned capital gp costs up to what the pool can afford, update **Capitals** (and mirror `capital.gp` to `treasury`), and print the check breakdown beneath the pool.
* **Minimal Season Tick (`Living.stepFactionEmpire`)**: When Living World advances a season (`90` days), each active organization advances `seasonsActive`, runs `SEASON_DAYS` (`90`) of Take-10 downtime resolution into `faction.capital`, marks one intact room broken if `attritionStatus === "unmanaged"` and `stability < 40`, and strips any legacy `Faction:` / `Chartered Faction Tithes` lines.

---

### Agendas, Suppression, and Ascension

Living World agendas (`expand_network`, `build_work`, `subvert`, `crusade_or_raid`, `ascend`) remain runnable on top of the simplified org model:
* **Network Expansion**: When stability is at least `40%` and `capital.gp` reaches `60 gp` (new branch) or `80 gp` (tier upgrade), `expand_network` spends gp directly from `capital.gp` and opens a seeded branch in range.
* **Armies, Suppression & Ascension**: Martial teams drive `FactionArmies` regiments for raids, clashes, and state suppression campaigns (`suppress_faction` against hostile or clandestine organizations; lawful/chartered orgs are ineligible). Razing an outpost marks it `Pillaged`; razing an HQ relocates to the strongest surviving outpost or dissolves the organization. Ambitious entrenched organizations can still ascend into sovereign states or spawn as remnant insurgencies on state collapse.

Schedules and background context live in [`docs/plans/factions.md`](../plans/factions.md), [`docs/plans/faction-suppression.md`](../plans/faction-suppression.md), and [`docs/plans/pathfinder-burg-organizations.md`](../plans/pathfinder-burg-organizations.md).

---

### User Interface and Tools

* **Organizations Overview** (_Tools → Factions / Organizations_ or _Sector → Editors → Peoples → Organizations_): a full-width flex **add organization** row (name, resolved archetype + icon/description, HQ, `+ Create`, setting note); filter by search text, resolved category, allegiance, or alignment; sort columns; edit **Scale**, **Corruption (%)**, and **Stability (%)** inline; inspect **Staff**, **Buildings**, **Rooms**, **Treasury (gp)**, and **Take 10 / d**; and export CSV.
* **System Organizations (10×)**: a resizable full-width dialog with one row per organization (no branch rows) and the same columns as the Sector overview plus a **Parent** column. Its add row uses the same resolved archetype catalog plus a **Starting package** selector that defaults from the archetype. Every organization uses the same sector data/editor; local records are linked to a Sector organization automatically. **Slice settings** edits the local anchor, parent link and split.
* **Manage Organization (`openOutpostsDialog`)**:
  * Header with resolved category/archetype badges, the organization **leader** line (click to open the character sheet), **Scale**, inline **Corruption (%)**, inline **Stability (%)**, active staff/building/room/protection badges.
  * **Pathfinder 1e Downtime** card: editable `gp`, `Goods`, `Influence`, `Labor`, `Magic` inputs, daily check modifiers, manager wages, `Net Take 10/d`, **`▶ Take 10 Day`** and **`🎲 Roll Day`** action buttons, and result log.
  * **`HQ & Branches` tab**: overview of HQ and branch sites, building summaries, team/manager counts, `Active`/`Pillaged` toggle, `+ Branch`, and burg/system jump links.
  * **`Buildings & Teams` tab**: teams table (`+ Team`, site move, count, capital/`Internal`, bonus), unlimited buildings table (`+ Building` from template or blank custom, site move, template swap, cost, room count button → **Building Room Editor**, delete), and active/inactive **Managers** assignment across sites and buildings, plus free-hand **Notes**.
* **Map Layer (`#factions`, Hotkey: `Shift+F`)**: Draws HQ icons, branch markers (with 💀 badge when pillaged), and faction field forces.
