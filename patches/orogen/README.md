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

## 0002 — per-run rotation period and year length

- **Why:** Orogen hard-codes Earth's rotation (`OMEGA_ROT = 7.292e-5 s⁻¹`) and year
  (`SECONDS_PER_YEAR = 3.156e7`). A body's Coriolis terms and its seasons must follow its own.
- **What:** `climateStages` accepts `rotationPeriodHours` (default 24) and `yearLengthDays` (default
  365.25) and hands them to the stages; `derivedCirculation` and `windDrivenOcean` compute their
  rotation, `columnWaterRain` its Coriolis and its month, and `energyBalanceTemperature` its
  seasonal harmonic, from the run's values. Behaviour at the defaults is unchanged.
- **Files:** `v2/js/climate/climate.js`, `circulation.js`, `ocean.js`, `temperature.js`, `rain.js`.
- **Test:** `src/bridge/orogen-climate.test.ts` (forwarding) and the real pipeline suite.
- **Re-apply:** after 0001, apply `patches/orogen/0002-planet-rotation-and-year.patch`; regenerate it
  with `git diff <commit-with-0001> -- vendor/orogen` if a hunk conflicts.

Apply the patches **in order**. The 0001 patch is against the subtree merge; 0002 is against the tree
with 0001 applied.