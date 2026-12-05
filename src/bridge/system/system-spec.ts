import { createRng } from "@/model/physical/astral-system/rng";
import type { CelestialBody } from "@/model/system/solar-system";
import { createDefaultOrogenSpec, EARTH_SOLAR_CONSTANT_WM2, type OrogenQuality, type OrogenSpec } from "../orogen-spec";

/** A body closer than this to a K or M primary is taken to be tidally locked. */
export const LOCKED_PERIOD_DAYS = 60;

/** How much greenhouse gas an atmosphere's class stands for, in W/m² of radiative forcing. */
const ATMOSPHERE_GREENHOUSE_WM2: Record<string, number> = {
  Trace: -25,
  Inert: -15,
  Filterable: 0,
  Breathable: 0,
  Toxic: 10,
  Corrosive: 20,
  Crushing: 30
};

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** No seasons and no Coriolis-driven circulation on a body that always shows one face. */
export function isProbablyLocked(body: CelestialBody, primarySpectral: string | undefined): boolean {
  const period = body.astro.kind === "planet" ? (body.astro.periodDays ?? Infinity) : Infinity;
  const cold = primarySpectral?.[0] === "M" || primarySpectral?.[0] === "K";
  return cold && period < LOCKED_PERIOD_DAYS;
}

/** The Orogen spec a habitable body is generated from: its sun, air, water, day and year, not Earth's. */
export function bodySpec(
  systemSeed: string,
  body: CelestialBody,
  quality: OrogenQuality,
  primarySpectral?: string,
  yearLengthDays: number = body.orbit.periodDays ?? 365.25
): OrogenSpec {
  const seed = `${systemSeed}/${body.id}`;
  const astro = body.astro;
  const hydro = clamp(astro.hydrographics, 0, 100);
  const locked = isProbablyLocked(body, primarySpectral);
  const tilt = locked ? 0 : Math.round(createRng(`${seed}/tilt`).range(15, 32));
  const rotation = locked
    ? 96 // synchronous in reality; Orogen's circulation can only approximate a slow rotator
    : Math.round(createRng(`${seed}/rotation`).range(18, 30) * 10) / 10;
  return createDefaultOrogenSpec(seed, {
    quality,
    terrainDetail: quality,
    plates: { landCoverage: clamp(1 - hydro / 100, 0.08, 0.92) },
    climate: {
      greenhouseWm2: clamp(ATMOSPHERE_GREENHOUSE_WM2[astro.atmosphere] ?? 0, -30, 30),
      precipScale: clamp(0.5 + 0.7 * (hydro / 100), 0.5, 1.5),
      solarConstantWm2: clamp(Math.round(EARTH_SOLAR_CONSTANT_WM2 * astro.insolation), 300, 3000),
      tiltDeg: tilt,
      rotationPeriodHours: clamp(rotation, 1, 240),
      yearLengthDays: clamp(yearLengthDays, 0.5, 100000)
    }
  });
}

/** A hostile body opened as a terraformed water world: its sun and year, seeded Earth-like air and water. */
export function terraformBodySpec(
  systemSeed: string,
  body: CelestialBody,
  quality: OrogenQuality,
  yearLengthDays: number = body.orbit.periodDays ?? 365.25
): OrogenSpec {
  const seed = `${systemSeed}/${body.id}/terraformed`;
  const rng = createRng(`${seed}/terraform`);
  return createDefaultOrogenSpec(seed, {
    quality,
    terrainDetail: quality,
    plates: { landCoverage: rng.range(0.22, 0.38) },
    climate: {
      greenhouseWm2: rng.range(-4, 6),
      precipScale: rng.range(0.8, 1.2),
      solarConstantWm2: clamp(Math.round(EARTH_SOLAR_CONSTANT_WM2 * body.astro.insolation), 300, 3000),
      tiltDeg: rng.range(15, 32),
      rotationPeriodHours: Math.round(rng.range(18, 30) * 10) / 10,
      yearLengthDays: clamp(yearLengthDays, 0.5, 100000)
    }
  });
}
