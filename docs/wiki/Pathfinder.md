# Pathfinder kingdoms and organizations

This fork adds two independent **Pathfinder** layers on top of a generated map:

- **Kingdoms** — a Pathfinder 2e *Kingmaker* kingdom sheet for a state, with a monthly turn loop, territory, events and settlement building.
- **Organizations** — Pathfinder 1e *downtime* organizations, teams, buildings and rooms inside a burg.

Both are optional and local to their entity. They never change the generated map or run the Living World simulation. The full rules live in the repository under `docs/plans/`; this page is the in-app overview.

> **Rule-system pill:** every Pathfinder dialog has a `Pathfinder ▾` pill in its top-right corner. Switching to `FATE` shows the parallel FATE sheet instead. Pathfinder and FATE data are stored separately and switching never deletes anything.

---

## Kingdoms (Pathfinder 2e Kingmaker)

### Opening the sheet

Open the **States editor** and click the pencil in the **kingdom** column, immediately left of the notes icon. A dimmed pencil means the state has no kingdom yet; clicking it opens the creation bar.

1. Check the suggested name (taken from the state).
2. Click **Found Kingdom**.

Charter, government, heartland, reputation, ability scores, trained skills, feats, Ruins and starting Unrest are seeded from the map. Everything remains editable in the **Overview** tab.

### What the sheet tracks

- **Size** is the number of the state's provinces (one province = one kingdom "hex"); it is never stored, so claiming provinces on the map changes Size and its tier.
- **Level / XP**, Control DC, Resource Dice, RP, the five commodity stocks (Food, Lumber, Luxuries, Ore, Stone) and their storage caps.
- **Unrest**, the four **Ruins** (Corruption, Crime, Decay, Strife), **Fame/Infamy**, and the four ability scores with their 16 skills.
- **Eight leadership roles**, the kingdom's feats, relations and trade agreements.
- **Provinces**: terrain, water, derived features, deposits, cleared state and improvements.
- **Settlements**: each burg's Urban Grid, structures and growth.

### Tabs

| Tab | What it does |
| :--- | :--- |
| **Overview** | Identity selects, Unrest/Fame, ability scores aligned with their Ruins, personnel, per-turn income and stock, skills and feats. |
| **Territory** | Province table. Hover a row to outline that province on the map. |
| **Settlements** | Burg table with type, population, Consumption, growth gate and a pencil to open the **Settlement Editor**. |
| **Turn** | The manual monthly turn: Upkeep → Commerce → Activity → Event, with a phase stepper and turn log. |
| **Events** | Resolve the event rolled this turn, track continuous events, trigger an event as GM, or browse the event reference. |

### The turn loop

Kingdom turns are **manual bookkeeping** — click through the phases when the table is ready; nothing runs on a timer.

1. **Upkeep** — adjust Unrest (including Overcrowded settlements), choose a Ruin for high-Unrest consequences, roll Resource Dice into RP, gather Work Site commodities, pay Consumption with Food, RP or Unrest.
2. **Commerce** — Collect Taxes or skip for Unrest −1, then trade commodities.
3. **Activity** — spend Leadership/Region/Civic activities. Activities with deterministic outcomes auto-apply; choices and map-level actions show their printed outcome for manual use.
4. **Event** — DC 16 flat check with a −5 carryover, resolve the event, apply XP (event XP, surplus RP up to 120, Size milestones) and level up.

Claiming provinces, clearing provinces and similar map changes stay in the **States/Provinces editors**; the kingdom sheet records the bookkeeping, not the map geometry.

### Settlement building

Open a settlement from either place:

- **Kingdom Sheet → Settlements → pencil** in the burg's row;
- **Burg editor → Kingdom settlement → Manage**.

The **Settlement Editor** contains:

- a 3×3-block **Urban Grid**, each block holding 2×2 lots, with Rubble and empty lots;
- **borders** per side (land/water, fixed once the first structure exists; water only where the province has a river, lake or swamp), wall and bridge status, and the Paved Streets / Sewer / Streetlamps flags;
- a **Build** panel filtered to structures the kingdom qualifies for, with cost, rank, DC, effects and item bonus, plus **Repair**, **Upgrade** and **Demolish** on the selected structure;
- a **growth checklist** (kingdom level, block fill, Overcrowding) and the **Grow** action.

Building rules that matter in play:

- Structures cost RP and commodities **before** the construction check and use one **Civic** activity.
- A failed check keeps the payment as a credit for a retry next turn; a critical failure fills the lots with **Rubble**.
- Damaged structures stop providing their effects until repaired.
- Village → Town needs kingdom level 3 and all four lots of its block; Town → City needs level 9 and two lots in each of four blocks; City → Metropolis needs level 15 and two lots in every block and adds a second grid. The first growth to each type awards milestone XP (60/80/120).
- Overcrowding (fewer Residential lots than blocks with structures) adds Unrest in Upkeep.

Structures also grant **item bonuses** to kingdom checks. Identical structures stack up to the settlement type's cap; different structures take the higher bonus; overlapping settlements take the higher single-settlement bonus. Capital structures apply kingdom-wide, other settlements only within their influence radius (islands have none until bridged).

### Saving and removing

- The kingdom lives on `state.kingdom`; settlement grids live on `burg.kingdom`. Both are saved with the map.
- **Sync from map** refreshes territory and relations without touching RP, Ruin, XP or structures.
- **Remove sheet** deletes the kingdom and its settlement grids. The map itself is unchanged.
- Locked states keep their sheet through regeneration; unlocked states are regenerated like any other state data.

---

## Organizations and buildings (Pathfinder 1e downtime)

Organizations are per-burg and separate from both kingdoms and map-wide [Factions](Factions.md). They cover a thieves' guild, an artisans' guild, a tavern with backroom crews, a cabal or a mercenary company.

Open the **Burg editor** and use the **Organizations** row: a live summary plus **Manage**. The dialog has tabs for organizations, buildings and managers; the full reference is on [Burg organizations and buildings](Burg-organizations.md).

- **14 organization templates** fill in their teams; custom organizations are allowed.
- Teams earn Pathfinder capital (gp, Goods, Influence, Labor, Magic); linking an HQ building keeps their full earnings, otherwise the team bonus is halved.
- **59 building structures** plus 6 mobile templates (ships and caravans), with rooms, furnishings, fortifications and upgrade paths.
- Managers cost a daily wage, protect against attrition and delay Capital Attrition; the Income table shows **Net Take 10** after wages.
- Create costs are Pathfinder reference values used for the 50% sale credit; they are not charged from a burg treasury.

Downtime data lives on `burg.downtime` and is saved with the map. Locked burgs keep it through regeneration; removing a burg removes its content.

---

## Quick workflows

**Start a kingdom**

1. States editor → kingdom pencil → **Found Kingdom**.
2. Review the seeded Overview; adjust charter, government, heartland and free boosts.
3. Open **Territory** and check which provinces are cleared and what they produce.
4. Open **Turn** and walk the first Upkeep → Commerce → Activity → Event.

**Build up a capital**

1. Kingdom Sheet → **Settlements** → pencil on the capital.
2. Set borders while the grid is empty; build Residential and production structures first.
3. Watch Consumption, storage and Overcrowding in the header.
4. Fill the block, then use the **Growth** checklist to become a Town.

**Run a local guild**

1. Burg editor → **Organizations** → add a Thieves' Guild.
2. Link a Guildhall as its HQ.
3. Add teams and managers and review the organization's Income table.

---

## Related pages

- [Burg organizations and buildings](Burg-organizations.md) — the full PF1e downtime reference.
- [User Interface](User-Interface.md) — the map editors, including States and Provinces.
- Repository design notes: `docs/architecture/kingdom-sheet.md`, `docs/plans/kingdom-sheet.md`, `docs/plans/kingmaker-kingdom-rules.md` and `docs/plans/pathfinder-burg-organizations.md`.