# Burg organizations and buildings

A burg can host **Pathfinder 1e downtime** organizations and buildings. This is separate from the map-wide [Factions](Factions.md): it is a local layer for a thieves' guild, a tavern with backroom crews, an artisans' guild, a cabal in a caster's tower, or a mercenary company in a barracks.

Open it from the **Burg Editor**: the **Organizations** row shows a live summary and a **Manage** button. The dialog has three tabs.

The data is saved with the map. Locked burgs keep their organizations and buildings when burgs are regenerated; removing a burg removes its downtime content.

## Organizations and teams

Create an organization from one of the 14 standard templates, or a custom organization. A template fills in its teams:

| Organization | Teams | Recommended headquarters |
| :--- | :--- | :--- |
| Artisans' Guild | 1 bureaucrats, 2 craftspeople, 2 laborers | Guildhall, Exotic Artisan, Smithy, Tannery |
| Bounty Hunters | 1 archers, 1 bureaucrats, 1 driver | Jail, Barracks, Watchtower |
| Brute Squad | 1 robbers, 2 soldiers | Tavern, Black Market, Barracks |
| Cabal | 4 apprentices, 1 mage, 1 sage | Caster's Tower, Magical Academy, Library |
| Caravan Crew | 2 drivers, 1 guards, 1 laborers | Stable, Inn, Trade Shop |
| Cult | 4 acolytes, 2 guards, 1 priest | Shrine, Temple, Monastery, Cathedral |
| Entourage | 1 bureaucrats, 1 driver, 2 lackeys | Mansion, Noble Villa, Palace |
| Fight Club | 1 driver, 1 guards, 1 laborers, 1 lackeys, 1 scofflaws | Arena, Tavern, Dance Hall |
| Hunting Party | 1 archers, 1 laborers, 1 lackeys | Stable, Inn, House |
| Mercenary Company | 1 elite archers, 2 elite soldiers, 1 priest | Barracks, Fort, Garrison |
| Ship Crew | 1 laborers, 1 sailors | Pier, Waterfront |
| Theater Company | 5 apprentices, 1 bureaucrats, 1 craftspeople, 1 laborers | Theater, Dance Hall, Bardic College |
| Thieves' Guild | 2 cutpurses, 1 robbers, 1 scofflaws, 1 soldiers | Guildhall, Black Market, Tavern |
| Vagabonds | 1 acolyte, 1 apprentice, 1 cutpurses, 2 drivers, 1 guards, 1 laborers, 1 scofflaws | Tavern, Inn, Tenement |

The quick-create bar adds the organization and its template teams. Link a headquarters building from the organization card after it is created.

Each organization card lets you:

- rename it;
- link one or more **HQ buildings** with the multi-select;
- mark it **Private**, which stops its teams and linked buildings contributing to its income;
- enable **Sync to economy**;
- remove it, or sell it for half its create cost when a capital pool is tracked;
- add teams, choose each team's capital output, upgrade it along its Pathfinder upgrade path, or remove it.

### Building synergy

A team's listed earnings assume it works from a building owned by the organization:

- **With at least one linked HQ building**, every team keeps its full earnings.
- **Without a linked building**, each team's bonus is halved and rounded down.

Rooms keep their own earnings and stack with the teams. A Tavern's bar and common room add their bonuses alongside a crew of scofflaws, for example.

## Buildings and rooms

Create a building from one of the 59 standard templates, or a custom building. A template fills in its rooms, including Furnishings and Fortification where the standard building has them. You can also link the new building to an organization right away.

Each building card lets you:

- rename it;
- mark it **Broken**, halving every room's earnings, or **Private**, zeroing them;
- remove it, or sell it for half its create cost when a capital pool is tracked;
- add rooms, choose each room's capital output, toggle **Furnishings**, **Fortification** or **Broken**, upgrade it along its Pathfinder upgrade path, or remove it.

### Room rules

- **Furnishings** adds `+5` to that room's check.
- **Fortification** is a defensive improvement and does not add earnings.
- **Broken** halves the room's bonus, rounded down. A broken building halves all its rooms.
- **Bell Tower**, **Courtyard** and **Storefront** earn the building's main capital type. They only contribute when another room already generates capital.
- Context-dependent rooms use the room's selected output when that output is already active in the building; otherwise they follow the building's strongest active output.
- A room with no earnings, such as an Armory, Cell or Office, contributes nothing.

## Capital and income

The system tracks the five Pathfinder capital types: **gp**, **Goods**, **Influence**, **Labor** and **Magic**.

| Capital | Create cost | Earned cost |
| :--- | :--- | :--- |
| gp | 1 gp | — |
| Goods | 20 gp | 10 gp |
| Influence | 30 gp | 15 gp |
| Labor | 20 gp | 10 gp |
| Magic | 100 gp | 50 gp |

The **Capital & Income** tab shows the combined check modifier for each capital type.

- **Take 10** earns `(10 + modifier) / 10` gp a day.
- For the other capitals, each point is earned at `floor((10 + modifier) / 10)` when the check reaches 20, and its earned cost is paid per point. A modifier below 10 earns no capital points.
- **Roll 1d20** resolves the same checks with one roll per capital type.
- Choose 1, 7, 14 or 30 days for a Take 10 projection.
- **Bank income** adds the projection to the settlement's capital pool. For non-gp capital it also deducts the earned gp cost.

The create costs are Pathfinder reference values. The dialog uses them for the 50% sale credit; it does not charge them from a burg treasury.

## Economy sync

Enable **Sync to economy** on an organization to write a line named `Downtime: <Organization>` into the burg's system-owned `simAdjustments`. The value is the organization's Take-10 gp a day.

The line appears in the **Burg Economy** dialog beside public works and troubles, merges with your own adjustments, and takes effect when production is regenerated. Turning sync off, renaming the organization, or removing it updates or removes the line cleanly without touching your own adjustments.

## Building a settlement

A simple workflow:

1. Open the burg's **Organizations** row and create a Thieves' Guild with a Guildhall headquarters.
2. Add or upgrade teams to fit the story. The full bonuses apply because the guild has a building.
3. Create a Tavern as a second building, link a few scofflaws, and watch the room and team earnings stack.
4. Open **Capital & Income**, take 10 over 7 days, and bank the result into the capital pool.
5. Turn on **Sync to economy** for the guild, regenerate production, and inspect the Burg Economy to see its daily income.