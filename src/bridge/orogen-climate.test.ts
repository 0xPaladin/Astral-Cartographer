import { insolationTable } from "@orogen/v2/js/climate/insolation.js";
import { describe, expect, it } from "vitest";
import { climateOptionsFor } from "./orogen-runner";
import { createDefaultOrogenSpec, EARTH_SOLAR_CONSTANT_WM2, EARTH_TILT_DEG } from "./orogen-spec";

describe("Orogen planetary constants (vendored patch)", () => {
  it("scales daily insolation with the run's solar constant", () => {
    const lat = Float64Array.from([0, 45, -45]);
    const earth = insolationTable(lat, EARTH_TILT_DEG, 12);
    const dim = insolationTable(lat, EARTH_TILT_DEG, 12, EARTH_SOLAR_CONSTANT_WM2 / 2);
    for (let i = 0; i < earth.length; i++) expect(dim[i]!).toBeCloseTo(earth[i]! / 2, 6);
  });

  it("forwards the spec's sun, tilt, day and year to Orogen, with Earth's values when absent", () => {
    expect(climateOptionsFor(createDefaultOrogenSpec("plain"))).toEqual({
      greenhouseWm2: 0,
      precipScale: 1,
      solarConstantWm2: EARTH_SOLAR_CONSTANT_WM2,
      tiltDeg: EARTH_TILT_DEG,
      rotationPeriodHours: 24,
      yearLengthDays: 365.25
    });

    const spec = createDefaultOrogenSpec("mars", {
      climate: {
        solarConstantWm2: 590,
        tiltDeg: 0,
        greenhouseWm2: -10,
        precipScale: 0.6,
        rotationPeriodHours: 96,
        yearLengthDays: 687
      }
    });
    expect(climateOptionsFor(spec)).toEqual({
      greenhouseWm2: -10,
      precipScale: 0.6,
      solarConstantWm2: 590,
      tiltDeg: 0,
      rotationPeriodHours: 96,
      yearLengthDays: 687
    });
  });

  it("keeps a spec without the new fields hashing as before", () => {
    const plain = createDefaultOrogenSpec("hash-stable");
    expect(plain.climate.solarConstantWm2).toBeUndefined();
    expect(plain.climate.tiltDeg).toBeUndefined();
  });
});
