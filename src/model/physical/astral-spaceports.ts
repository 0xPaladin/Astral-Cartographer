// Every inhabited Astral star system has a spaceport; its tier follows the system's development.
// See docs/plans/astral-spaceports.md.

import type { DevelopmentTier } from "@/types/development";

export type SpaceportTier = DevelopmentTier;

/** Development levels where a spaceport upgrades: orbital station, then major starport. */
export const SPACEPORT_STATION_DEVELOPMENT = 34; // Fission & Orbital (TL3)
export const SPACEPORT_MAJOR_DEVELOPMENT = 78; // Galactic (TL5)

/** The spaceport tier a development level supports. */
export function spaceportTierForDevelopment(development: number): SpaceportTier {
  if (development >= SPACEPORT_MAJOR_DEVELOPMENT) return "major";
  if (development >= SPACEPORT_STATION_DEVELOPMENT) return "station";
  return "outpost";
}

export interface SpaceportBurg {
  i?: number;
  removed?: boolean;
  population?: number;
  cell?: number;
  culture?: number;
}

/** The spaceport tier of a sector system, or undefined when it has no inhabitants. */
export function spaceportTierFor(burg: SpaceportBurg, development?: number): SpaceportTier | undefined {
  if (!burg?.i || burg.removed || (burg.population ?? 0) <= 0) return undefined;
  const cells = typeof pack === "undefined" ? undefined : pack?.cells;
  const cultures = typeof pack === "undefined" ? undefined : pack?.cultures;
  const level =
    development ??
    (burg.cell !== undefined ? cells?.development?.[burg.cell] : undefined) ??
    cultures?.[burg.culture ?? 0]?.development ??
    0;
  return spaceportTierForDevelopment(level);
}

/** Display label for a spaceport tier. */
export function spaceportTierLabel(tier: SpaceportTier): string {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}
