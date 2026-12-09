# Plan — System society roadmap

Updated: 2026-12-09. **Status: Stats Phases 1–3 and Region Phases 1–4 shipped; Stats Phase 4 next.**
Source plans: [system-society-population.md](system-society-population.md),
[system-society-stats.md](system-society-stats.md),
[system-region-generation.md](system-region-generation.md).

## 1. The order

Build the stat contract, then the canonical world, then the stat integration, then the surface
bridge and authoring. In short:

**Stats Phase 2 → Regions Phase 1–4 → Stats Phase 3–5 → Regions Phase 5 → Authoring.**

| # | Phase | Plan | Depends on | Status | Commit gate |
| ---: | :--- | :--- | :--- | :--- | :--- |
| 1 | Stat context & persistence | Stats 2 | shipped Stats 1 | **shipped** | Profile fields on `SystemOriginContext`, `SystemSociety`, bodies/polities; save schemas; old saves estimate |
| 2 | Region graph foundation | Regions 1 | — | **shipped** | Types, seeded points, Delaunay adjacency, suitability, counts; deterministic tests |
| 3 | Placement & ownership | Regions 2 | Regions 1 | **shipped** | Burgs with congestion pressure; culture/state growth; routes; population distribution |
| 4 | System integration | Regions 3 | Regions 1–2, Stats 2 | **shipped** | `BodySociety.detail`/counts/region map; regime defaults; read-only sector worlds |
| 5 | Region renderer & inspector | Regions 4 | Regions 3 | **shipped** | Flat Voronoi preview, overlays, selection; no cell dependency |
| 6 | Top-down stat seeding | Stats 3 | Regions 3–4 | **shipped** | Sector policy → region/surface inputs; visible `Sector policy` line; deviations |
| 7 | Bottom-up measurement | Stats 4 | Stats 3, Regions 3–4 | **next** | Measured body/polity profiles; region estimates replaced by surfaces; system aggregates |
| 8 | Stat readouts & sheets | Stats 5 | Stats 4, Regions 4 | planned | Systems/States/Economy/Stability read the facade with source badges |
| 9 | Surface bridge | Regions 5 | Regions 3–4, Stats 4 | planned | Region → surface seeding; surface → region summary; measured profiles |
| 10 | Authoring | Stats 6 + Regions 6 | all above | planned | Promote/edit/regenerate/persist region maps and policies |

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

## 5. Shipped foundations (next: Stats Phase 4)

**Stats Phases 1–3** and **Region Phases 1–4** are shipped:

- `extractSystemOriginContext` snapshots `profile` and `policy` from the active sector state.
- `SystemSociety`, `BodySociety`, `SystemPolityRecord`, `BeltSociety`, `StructureSociety` and the
  society override carry optional profile/policy fields.
- `SystemModel.sectorProfile`/`sectorPolicy` carry the snapshot into `generateSystemSociety`, and the
  system profile starts from it.
- `.map` and `.sector.gz` schemas accept the optional fields; old records load with them absent.
- `world-regions.ts`, `region-generator.ts` and `BodySociety.regionMap` produce the canonical
  region-level world with burgs, cultures, states, routes and population.
- `region-map-layout.ts`, the SVG renderer and the World Regions dialog preview the map with
  Terrain/Culture/State tints and read-only region/burg cards.
- Top-down regimes seed generated cultures, states and burgs from the sector policy, with a visible
  `Sector policy` stability line; bottom-up regimes stay unseeded.
- Tests cover snapshots, persistence, determinism, placement, ownership, population, routes,
  layout/hit-testing, SVG output, the dialog panel and top-down policy seeding.

Next is **Stats Phase 4**: measure the world after its economy run, store body/polity profiles and
aggregate the system; surface measurements replace the estimates.

## 6. Working agreement

- One phase per commit; commit and push at the end of each.
- No phase starts from a dirty worktree.
- Model phases run the full unit suite; UI phases run their targeted tests plus `tsc` and lint.
- A phase that changes persistence gets a round-trip test before the commit.
- Do not silently change requested counts or authored data; report clamps and deviations.