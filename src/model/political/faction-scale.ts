import { isAstralView } from "@/renderers/view-mode";
import type { DowntimeScale } from "@/types/pathfinder-downtime";

/** Scales a faction can be set to, from a local branch to a galaxy-spanning power. */
export const FACTION_SCALES: readonly DowntimeScale[] = [1, 10, 100, 1000, 10000];

export const FACTION_WORLD_SCALE: DowntimeScale = 10;
export const FACTION_SECTOR_SCALE: DowntimeScale = 1000;

/** World-map factions are 10x; Astral sector factions are 1000x. */
export function defaultFactionScale(): DowntimeScale {
  return isAstralView() ? FACTION_SECTOR_SCALE : FACTION_WORLD_SCALE;
}

/** Coerce a stored or user-entered value to one of the supported scale steps. */
export function normalizeFactionScale(value: unknown): DowntimeScale | undefined {
  const scale = Number(value);
  return FACTION_SCALES.find(step => step === scale);
}

/** Generic building and room nouns per scale, before the setting pack reskins them. */
export const FACTION_SCALE_WORDS: Record<
  DowntimeScale,
  { building: string; buildings: string; room: string; rooms: string }
> = {
  1: { building: "Building", buildings: "Buildings", room: "Room", rooms: "Rooms" },
  10: { building: "Facility", buildings: "Facilities", room: "Module", rooms: "Modules" },
  100: { building: "Compound", buildings: "Compounds", room: "Wing", rooms: "Wings" },
  1000: { building: "Complex", buildings: "Complexes", room: "Section", rooms: "Sections" },
  10000: { building: "Megastructure", buildings: "Megastructures", room: "District", rooms: "Districts" }
};
