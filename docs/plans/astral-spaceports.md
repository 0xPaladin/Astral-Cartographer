# Plan — Astral Spaceports

Updated: 2026-12-16. **Status: shipped.**

Every inhabited star system has a spaceport. Its tier follows FMG's settlement class (`burg.group`:
capital, city, town, village, hamlet) and the population band that class implies, instead of being
tied to development or to a coastal/river port (`burg.port`, which remains the legacy shipyard flag).

## Rule

`spaceportTierFor(burg)` in `src/model/physical/astral-spaceports.ts` returns `undefined` for a
removed or uninhabited system (no population points), else a `DevelopmentTier`:

| Tier | FMG settlement class | Population fallback |
| :--- | :--- | :--- |
| `major` | `capital`, `city` | 5+ points |
| `station` | `town` | over 2 points |
| `outpost` | `village`, `hamlet` | 2 points or fewer |

Capitals count as `major`; custom or missing group names fall back to FMG's default population
bands (city min 5, village max 2, town default).

## Where it shows

- **Sector chart**: `StarSystem.spaceportTier` is set for every inhabited system; `StarSystem.port`
  is true when it has a spaceport. The map's port tick scales with the tier and carries a
  `data-tier` attribute.
- **Star Systems overview**: the port column now reads **Spaceport**, sorts by tier, shows the tier
  in its tooltip, and exports the tier in CSV.
- **System Editor**: the installation icon reads **Spaceport** and its tooltip names the tier.
  Clicking it opens the system's Developments Editor filtered to the `port` tag.
- **System developments**: `seedSystemDevelopments` adds a generated `spaceport` development with
  the derived `tier` to every inhabited system's homeworld region (or belt/structure fallback),
  when no spaceport is already present. Legacy `burg.port` adoption also sets the tier. The
  developments editor's Tier column and editor already support the value.

Legacy `burg.port` stays the shipyard flag for fleet homeports, starbase upkeep and the `shipyard`
chart fact (so the `shipyard` hooks keep meaning a real military shipyard, not every spaceport).
Households and worlds keep reading `SystemOriginContext.port` from the legacy flag.

## Tests

`astral-spaceports.test.ts` covers the settlement classes, population fallback, inhabited/uninhabited
handling and labels; `system-developments.test.ts` covers seeded tiers and anchors;
`astral-naming.test.ts` covers the tiered trait; `draw-systems.dom.test.ts` covers the tiered tick.
