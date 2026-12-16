# Plan — Astral Spaceports

Updated: 2026-12-16. **Status: shipped.**

Every inhabited star system has a spaceport. Its tier follows the system's development instead of
being tied to a coastal or river port (`burg.port`, which remains the legacy shipyard flag).

## Rule

`spaceportTierFor(burg)` in `src/model/physical/astral-spaceports.ts` returns `undefined` for a
removed or uninhabited system (no population points), else a `DevelopmentTier`:

| Tier | Development | Meaning |
| :--- | ---: | :--- |
| `outpost` | below 34 | frontier landing field / outpost |
| `station` | 34–77 | orbital station (Fission & Orbital through Advanced Interstellar) |
| `major` | 78+ | major galactic starport |

Development is read from the system's map cell, falling back to its culture, then `0`.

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

`astral-spaceports.test.ts` covers thresholds, inhabited/uninhabited handling, cell/culture
fallback and labels; `system-developments.test.ts` covers seeded tiers and anchors;
`astral-naming.test.ts` covers the tiered trait; `draw-systems.dom.test.ts` covers the tiered tick.
