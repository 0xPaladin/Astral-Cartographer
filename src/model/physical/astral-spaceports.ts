// Every inhabited Astral star system has a spaceport; its tier follows FMG's burg class and
// population band. See docs/plans/astral-spaceports.md.

import type { DevelopmentTier } from "@/types/development";

export type SpaceportTier = DevelopmentTier;

/** FMG's default city class starts at 5 population points; towns sit above villages (2). */
export const SPACEPORT_MAJOR_POPULATION = 5;
export const SPACEPORT_STATION_POPULATION = 2;

const MAJOR_CLASSES = new Set(["capital", "city"]);
const STATION_CLASSES = new Set(["town"]);
const OUTPOST_CLASSES = new Set(["village", "hamlet"]);

/** The spaceport tier for a settlement class, falling back to FMG's population bands for custom classes. */
export function spaceportTierForBurgClass(
  group: string | undefined,
  population: number,
  capital = false
): SpaceportTier {
  if (capital || (group && MAJOR_CLASSES.has(group))) return "major";
  if (group && STATION_CLASSES.has(group)) return "station";
  if (group && OUTPOST_CLASSES.has(group)) return "outpost";
  if (population >= SPACEPORT_MAJOR_POPULATION) return "major";
  if (population > SPACEPORT_STATION_POPULATION) return "station";
  return "outpost";
}

export interface SpaceportBurg {
  i?: number;
  removed?: boolean;
  population?: number;
  group?: string;
  capital?: number;
}

/** The spaceport tier of a sector system, or undefined when it has no inhabitants. */
export function spaceportTierFor(burg: SpaceportBurg): SpaceportTier | undefined {
  if (!burg?.i || burg.removed || (burg.population ?? 0) <= 0) return undefined;
  return spaceportTierForBurgClass(burg.group, burg.population ?? 0, Boolean(burg.capital));
}

/** Display label for a spaceport tier. */
export function spaceportTierLabel(tier: SpaceportTier): string {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}
