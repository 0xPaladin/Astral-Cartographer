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

The state shape is designed for `Burg.downtime` in `pack.burgs`, so it will serialize with the rest of the map. Wiring it onto `Burg`, the model, economy sync and editor arrive in later phases.