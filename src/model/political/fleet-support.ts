// Astral fleet support: what a polity's worlds base and its capacity keeps, in standard hulls.
// A standard hull is STANDARD_HULL_POWER of fleet force, so a destroyer is 0.86 of one and a
// cruiser 1.14. See docs/plans/astral-fleet-support.md.

import { SPACE_POPULATION_SCALE } from "@/data/battle-options";
import type { SpaceClass, UnitType } from "@/data/roster-content";
import { SPACE_CLASSES } from "@/data/space-classes";
import { minmax } from "@/utils/number-utils";
import { astralFleetClass } from "./military-units";

export const STANDARD_HULL_POWER = 42;
export const HULLS_PER_ROOT_BILLION = 115; // standard hulls a system of one billion bases
export const UPKEEP_PER_HULL = 4; // capacity a day that keeps a standard hull
export const STANDARD_WARTIME_ALERT = 4; // the alert where the footing is 1
export const FOOTING_MIN = 0.5; // peacetime keeps half the establishment
export const FOOTING_MAX = 2; // total war surges to twice
export const NAVAL_OVERCAP_PENALTY = 1.5;

/** War alert as a footing of the establishment */
export function footingOf(alert = 1): number {
  return minmax(Math.sqrt(Math.max(0, alert) / STANDARD_WARTIME_ALERT), FOOTING_MIN, FOOTING_MAX);
}

/** Σ √(people ÷ 1 billion) over a polity's systems: support grows with the square root of people */
export function rootBillions(people: readonly number[]): number {
  return people.reduce((total, count) => total + Math.sqrt(Math.max(0, count) / 1e9), 0);
}

/** The standard hulls a polity's systems base at the standard wartime footing */
export function establishmentOf(rootBillions: number): number {
  return HULLS_PER_ROOT_BILLION * rootBillions;
}

/** The surge premium: progressive above the establishment, 1 within it */
export function fleetPremium(fielded: number, establishment: number): number {
  const over = establishment > 0 ? Math.max(0, fielded / establishment - 1) : 0;
  return 1 + NAVAL_OVERCAP_PENALTY * over * over;
}

/** The capacity a day a fielded fleet costs its polity */
export function fleetUpkeep(fielded: number, establishment: number): number {
  return fielded * UPKEEP_PER_HULL * fleetPremium(fielded, establishment);
}

/**
 * What a polity fields: its establishment at its footing, or what its military priority pays for,
 * surge premium included — never more than either.
 */
export function fleetFielded(input: {
  establishment: number;
  footing: number;
  /** the military priority a day; at or below the army's need it fields nothing */
  militaryCapacity: number;
  /** the army's own need a day, met before the fleet */
  armyNeed: number;
}): number {
  const target = input.establishment * input.footing;
  const spare = input.militaryCapacity - input.armyNeed;
  if (spare <= 0) return 0;
  const affordable = spare / UPKEEP_PER_HULL;
  if (affordable <= input.establishment) return affordable;
  const pays = (fielded: number) => fleetUpkeep(fielded, input.establishment) <= spare;
  if (pays(target)) return target;
  let low = input.establishment;
  let high = target;
  for (let guard = 0; guard < 24; guard++) {
    const mid = (low + high) / 2;
    if (pays(mid)) low = mid;
    else high = mid;
  }
  return low;
}

/** Standard hulls of one ship of a class */
export function hullsOfClass(cls: SpaceClass): number {
  return SPACE_CLASSES[cls]?.hulls ?? 1;
}

/** Ships and standard hulls across a military list: fleet regiments with space-classed units only */
export function fleetHulls(
  military: readonly { n?: number; u?: Record<string, number> }[],
  types: Record<string, UnitType> = {}
): { ships: number; hulls: number } {
  let ships = 0;
  let hulls = 0;
  for (const regiment of military ?? []) {
    if (!regiment || (regiment.n ?? 0) !== 1 || !regiment.u) continue;
    for (const [key, men] of Object.entries(regiment.u)) {
      const type = types[key];
      const cls = type?.space?.class ?? astralFleetClass(key);
      if (!cls) continue;
      const count = men / (type?.quantity || SPACE_POPULATION_SCALE);
      ships += count;
      hulls += count * hullsOfClass(cls);
    }
  }
  return { ships, hulls };
}
