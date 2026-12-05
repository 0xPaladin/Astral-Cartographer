# Plan — System population scale

Updated: 2026-12-04. **Status: shipped.** The Astral system readout now uses a per-setting
population scale instead of FMG's fantasy population units.

## The problem

FMG's `burg.population` is a **population point**, not a head count. On the sample Verse sector the
inhabited burgs range from `0.24` to `51.25` points, with a median of `4.40`:

| stat | points |
| :--- | ---: |
| min | 0.241 |
| 10th percentile | 1.036 |
| median | 4.401 |
| 90th percentile | 10.868 |
| max | 51.252 |

The old Astral conversion multiplied those points by the fantasy units setting (`1000 × 1` by
default), so a median system read about **4,400 people** and the largest about **51,000** — a
village, not a star system. A flat multiplier cannot fix the ends: one large enough to make core
worlds billions would make outposts hundreds of millions.

## The scale

Sci-fi settings use a **quadratic** system scale:

```
system people = peopleAtOne × population points²
```

A shared exponent of 2 spreads the observed point distribution from outposts (tens of thousands) to
core worlds (billions). Each setting chooses `peopleAtOne` and its own core-world threshold in
points:

| Setting | `peopleAtOne` | median system | 90th percentile | largest | core from |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Astral Trek | 1,000,000 | 19.4M | 118M | 2.63B | 10 points |
| Astral Imperium | 2,000,000 | 38.7M | 236M | 5.25B | 8 points |
| Astral Relay | 500,000 | 9.7M | 59M | 1.31B | 8 points |
| Verse | 5,000,000 | 96.8M | 591M | 13.1B | 8 points |
| Grimdark | 3,000,000 | 58.1M | 354M | 7.88B | 6 points |
| Fantasy | — | map units | map units | map units | 10,000 people |

The core threshold stays in **population points**, so the habitable-star roll does not move when a
setting's people scale changes. The star marker ladder now runs from 10,000 to 10 billion people on
a log scale, which gives the setting scales useful variation instead of pinning every capital at
maximum size.

## Where it lives

- `SettingPack.systemPopulation` (`src/data/settings/types.ts`) carries `peopleAtOne`, `exponent`
  and `corePoints`; each sci-fi pack supplies its own values. The fantasy pack omits it.
- `src/model/physical/astral-naming.ts` owns the conversion:
  - `systemPeopleFor(points)` — points → system people
  - `peopleOf(burg)` — the setting-aware readout
  - `systemPointsForPeople(people)` — the inverse for editing
- `isCoreOrCapital` compares the setting's `corePoints` for sci-fi maps and keeps the fantasy
  `10,000`-people threshold when no system scale is present.
- `src/model/political/population-summary.ts` aggregates a state's or province's systems:
  with a system scale the total is the sum of its burgs' `peopleOf`, and the change-population
  dialog scales those burgs' points to the target total. Fantasy keeps its rural/urban units.
- The Units Editor hides the fantasy **1 population point** row when a system scale is active;
  the system value comes from the setting pack, not the map's fantasy multiplier.
- The System Editor still edits the underlying points: it shows `peopleOf` and writes back through
  `systemPointsForPeople` + `Burgs.setPopulationPoints`.
- The fantasy economy, armies, kingdom sheets and Living World keep using the map's population
  points and units. This is a **system readout and star-importance** scale, not an economy rescale.

## Tests

`astral-naming.test.ts` covers the per-setting conversion and its inverse, and the core threshold in
points; `system-markers.test.ts` covers the widened star-size ladder; `settings.test.ts` pins each
pack's scale. The full unit suite stays green.