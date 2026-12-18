# Plan — System society roadmap

Updated: 2026-12-10. **Status: Stats Phases 1–5, Region Phases 1–6, Region Economy, and Wildland System Economy shipped; stat-policy authoring optional.**
Source plans: [system-society-population.md](system-society-population.md),
[system-society-stats.md](system-society-stats.md),
[system-region-generation.md](system-region-generation.md).

## 1. The order

Build the stat contract, then the canonical world, then the stat integration, then the surface
bridge and authoring. In short:

**Stats Phase 2 → Regions Phase 1–4 → Stats Phase 3–5 → Regions Phase 5 → Authoring.** All shipped.

| # | Phase | Plan | Depends on | Status | Commit gate |
| ---: | :--- | :--- | :--- | :--- | :--- |
| 1 | Stat context & persistence | Stats 2 | shipped Stats 1 | **shipped** | Profile fields on `SystemOriginContext`, `SystemSociety`, bodies/polities; save schemas; old saves estimate |
| 2 | Region graph foundation | Regions 1 | — | **shipped** | Types, seeded points, Delaunay adjacency, suitability, counts; deterministic tests |
| 3 | Placement & ownership | Regions 2 | Regions 1 | **shipped** | Burgs with congestion pressure; culture/state growth; routes; population distribution |
| 4 | System integration | Regions 3 | Regions 1–2, Stats 2 | **shipped** | `BodySociety.detail`/counts/region map; regime defaults; read-only sector worlds |
| 5 | Region renderer & inspector | Regions 4 | Regions 3 | **shipped** | Flat Voronoi preview, overlays, selection; no cell dependency |
| 6 | Top-down stat seeding | Stats 3 | Regions 3–4 | **shipped** | Sector policy → region/surface inputs; visible `Sector policy` line; deviations |
| 7 | Bottom-up measurement | Stats 4 | Stats 3, Regions 3–4 | **shipped** | Measured body/polity profiles; region estimates replaced by surfaces; system aggregates |
| 8 | Stat readouts & sheets | Stats 5 | Stats 4, Regions 4 | **shipped** | Systems/States/Economy/Stability read the facade with source badges |
| 9 | Surface bridge | Regions 5 | Regions 3–4, Stats 4 | **shipped** | Region → surface seeding; surface → region summary; measured profiles |
| 10 | Authoring | Regions 6 | all above | **shipped** | Promote/edit/regenerate/persist region maps; stat-policy editing optional |
| 11 | Region economy | [region-economy.md](region-economy.md) | Regions 1–6, Stats 4–5 | **shipped** | Auto snapshot and region split, ports, role prosperity, System Goods/Regions editors |
| 12 | Wildland system economy | [wildland-system-economy.md](wildland-system-economy.md) | 11 | **shipped** | Qualitative niches, gated big-ticket offworld trade, regional corruption, dynamic surface bridge & sheets |

**Proposed next:** [system-developments.md](system-developments.md) — location-anchored developments on regions, belts, structures and orbits, usable with or without a kingdom. Phases 1–4 shipped; the catalog/economy conversion is in [development-economy.md](development-economy.md).

After each phase: run `tsc`, the relevant unit tests and `npm run lint`, then **commit and push**
before starting the next phase.

## 2. Why Stats 2 first

Stats Phase 1 already shipped the profile contract (`StatProfile`, `PolityPolicy`, snapshots,
aggregation). Phase 2 is small and does the one thing that must happen before other code starts
depending on it:

- add optional profile/policy fields to `SystemOriginContext`, `SystemSociety`, `BodySociety`,
  `SystemPolityRecord`, belts and structures;
- persist them in `.map` and `.sector.gz`;
- keep old saves working with estimates.

Doing that first means the region generator and the stat integration use the same contract instead
of inventing a second set of fields.

## 3. Why not finish all stats first

Stats phases 3–5 depend on what a world *is*. If they are built now, they work only against full
surface maps. Then the RegionMap arrives and every estimate/measurement path has to be built twice.
Building Regions 1–4 first gives stats a canonical world to estimate, a surface to measure and a
renderer to inspect.

## 4. Why not regions before Stats 2

Regions 1–2 are pure and could start immediately, but Stats 2 is a small change that prevents the
region model from growing its own profile fields. It is cheaper to settle the contract first.

## 5. Shipped foundations (stat-policy authoring optional)

**Stats Phases 1–5** and **Region Phases 1–6** are shipped:

- The sector state snapshot flows into system society, top-down worlds are seeded from its policy,
  and bottom-up worlds are measured after their economy run.
- `forSystemBurg`/`forState` feed the Systems/States editors, Economy Overview and Stability
  Overview with source labels and target/local/deviation values.
- The RegionMap, its generator, renderer and World Regions dialog provide the canonical region-level
  world.
- The surface bridge seeds culture centres and state capitals, then summarizes measured areas,
  people and ownership back into the regions.
- Authoring promotes a generated map, regenerates it with a chosen detail and burg count, edits
  culture/state ownership and burg names, and persists the authored map in a `societyOverride`.
- Tests cover snapshots, persistence, determinism, placement, ownership, population, routes,
  layout/hit-testing, SVG output, the dialog, policy seeding, measurement, aggregation, stat
  readouts, the region/surface bridge and authored-map persistence.

Editing the stat policy itself remains optional; promoted region maps are the shipped authoring
surface.

## 6. Working agreement

- One phase per commit; commit and push at the end of each.
- No phase starts from a dirty worktree.
- Model phases run the full unit suite; UI phases run their targeted tests plus `tsc` and lint.
- A phase that changes persistence gets a round-trip test before the commit.
- Do not silently change requested counts or authored data; report clamps and deviations.