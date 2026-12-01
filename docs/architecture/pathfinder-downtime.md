# Pathfinder downtime

Settlement-level Pathfinder 1e downtime data for a burg: local organizations built from teams, and buildings built from rooms. The full design is in [pathfinder-burg-organizations.md](../plans/pathfinder-burg-organizations.md).

## Catalogs

All reference data lives in `src/data/pathfinder-downtime.ts`:

- `PF_CAPITAL_COSTS` - purchase and earned cost of one point of `gp`, `goods`, `influence`, `labor` and `magic`
- `PF_TEAMS_CATALOG` - the 22 standard teams, keyed by id
- `PF_ORGANIZATIONS_CATALOG` - the 14 standard organizations, keyed by id; each organization's create cost equals the sum of its team recipe
- `PF_ROOMS_CATALOG` - the 77 standard rooms plus the Furnishings and Fortification augmentations
- `PF_BUILDINGS_CATALOG` - the 59 standard buildings, keyed by id; `referenceCost` equals the sum of the component rooms and their augmentations

`getPfTeam`, `getPfOrganization`, `getPfRoom` and `getPfBuilding` look an entry up by id.

Every create cost follows `gp = 20 * goods + 30 * influence + 20 * labor + 100 * magic`. The source summary lists Labyrinth at 370 gp, but its 15 Goods and 15 Labor total 600 gp; the catalog uses 600 gp, which also balances Noble Villa and Palace against their reference costs.

## Types

`src/types/pathfinder-downtime.ts` defines both layers:

- Catalog shapes: `PfTeamDef`, `PfOrganizationDef`, `PfRoomDef`, `PfBuildingDef`, `DowntimeCapitalCost`
- Burg state shapes: `BurgOrganization`, `BurgTeamInstance`, `BurgBuilding`, `BurgRoomInstance`, `BurgDowntimeState`, `DowntimeCapitalPool`

`Burg.downtime` stores the state in `pack.burgs`, so it serializes with the rest of the map. A burg with no organizations, buildings or saved capital drops the field.

## Model

`BurgDowntime` in `src/model/political/burg-downtime.ts` owns the state and the Pathfinder math. It never touches the DOM.

- Organizations: `addOrganization`, `updateOrganization`, `removeOrganization`. Adding from a catalog template expands its team recipe. `createBuildingTemplateId` also constructs and links an HQ.
- Teams: `addTeam`, `upgradeTeam`, `setTeamCapital`, `removeTeam`.
- Buildings: `addBuilding`, `updateBuilding`, `removeBuilding`. A building template expands its room recipe and keeps Furnishings/Fortification flags.
- Rooms: `addRoom`, `upgradeRoom`, `setRoomCapital`, `toggleRoomAugmentation`, `removeRoom`.
- Upgrades return `DowntimeUpgradeDelta`: the non-negative change in each capital type and in days.
- Removing with `{ sell: true }` credits half the create cost to `burg.downtime.capital` when a capital pool is tracked.

## Synergy

`calculateOrganizationBreakdown(burg, organizationId)` and `calculateBurgBreakdown(burg)` return contributions plus modifiers and Take-10 totals per capital type.

- A team keeps its full earnings bonus when its organization links any building in the burg. Without one, the bonus is halved and rounded down.
- A private organization contributes nothing from its teams or its share of linked buildings. A private building contributes no room earnings.
- A room uses the capital selected on its instance, restricted to the room's valid earnings types. Furnishings add 5.
- A broken building or room halves the affected room bonus, rounded down.
- Bell Tower, Courtyard and Storefront earn the building's primary capital type. They contribute only when another room already generates capital; a valid `targetCapital` overrides the primary type.
- `calculateBurgBreakdown` counts every building once, so a building shared by several organizations is not double counted. Organization breakdowns still show their own linked buildings.

## Earnings

For `gp`, Take 10 is `(10 + modifier) / 10` gp a day. For the other capitals, points are `floor((10 + modifier) / 10)` when the check reaches 20, and their earned cost is paid per point. `resolveCheck(capitalType, modifier, roll)` resolves a given d20; `rollCapitalChecks(breakdown)` rolls one for each capital type.

Economy sync with `burg.adjustments` and the editor arrive in later phases.