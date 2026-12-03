# Vendored Orogen patches

`vendor/orogen/` is a `git subtree` of [raguilar011095/planet_heightmap_generation](https://github.com/raguilar011095/planet_heightmap_generation).
These patches are the fork's deliberate exceptions to "untouched": Orogen does not take change
requests, and a worldbuilding tool needs a few per-planet inputs Orogen fixes to Earth.

Keep every patch small, behaviour-preserving at its default, and covered by a bridge test.

## 0001 — per-run solar constant

- **Why:** Orogen hard-codes Earth's sun (`SOLAR_CONSTANT = 1361 W/m²`). A world in another orbit
  needs another sun, and `greenhouseWm2` (±30 W/m²) is far too narrow to stand in for it.
- **What:** `climateStages` accepts `solarConstantWm2` (default `SOLAR_CONSTANT`); the temperature
  stage derives its three sunlight thresholds from it and passes it to `insolationTable` and
  `dailyInsolation`; the rain stage reads it from `ctx.options`.
- **Files:** `v2/js/climate/climate.js`, `v2/js/climate/temperature.js`, `v2/js/climate/rain.js`.
- **Test:** `src/bridge/orogen-climate.test.ts` (the scales, the forwarded options).
- **Re-apply:** pull the subtree first, then `git apply patches/orogen/0001-planet-solar-constant.patch`;
  if a hunk conflicts, resolve by hand and regenerate the file:

  ```sh
  git diff <subtree-merge-commit> -- vendor/orogen > patches/orogen/0001-planet-solar-constant.patch
  ```