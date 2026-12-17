import type { CultureType } from "@/data/culture-types";

export interface Era {
  level: number; // the level it begins at
  name: string;
}

/** The eras, 1–100; 0 is no development, where nobody lives */
export const DEFAULT_ERAS: readonly Era[] = [
  { level: 1, name: "Paleolithic" },
  { level: 3, name: "Mesolithic" },
  { level: 6, name: "Neolithic" },
  { level: 9, name: "Copper Age" },
  { level: 12, name: "Bronze Age" },
  { level: 15, name: "Late Bronze Age" },
  { level: 18, name: "Iron Age" },
  { level: 21, name: "Classical Age" },
  { level: 24, name: "Late Antiquity" },
  { level: 27, name: "Early Middle Ages" },
  { level: 30, name: "High Middle Ages" },
  { level: 33, name: "Commercial Revolution" },
  { level: 36, name: "Late Middle Ages" },
  { level: 40, name: "Renaissance" },
  { level: 45, name: "Age of Discovery" },
  { level: 50, name: "Scientific Revolution" },
  { level: 60, name: "Enlightenment" },
  { level: 70, name: "Industrial Revolution" },
  { level: 80, name: "Machine Age" },
  { level: 90, name: "Space Age" },
  { level: 100, name: "Post-human" }
];

/** Sci-fi & Verse eras (TL0–TL6), swapped into options.map.eras in Astral view */
export const ASTRAL_ERAS: readonly Era[] = [
  { level: 1, name: "Neolithic (TL0)" },
  { level: 6, name: "Feudal Agrarian (TL1)" },
  { level: 15, name: "Late Feudal (TL1+)" },
  { level: 24, name: "Early Industrial (TL2)" },
  { level: 34, name: "Fission & Orbital (TL3)" },
  { level: 44, name: "Interplanetary (TL3+)" },
  { level: 54, name: "Interstellar (TL4)" },
  { level: 66, name: "Advanced Interstellar (TL4+)" },
  { level: 78, name: "Galactic (TL5)" },
  { level: 90, name: "Post-Scarcity Transhuman (TL5+)" },
  { level: 97, name: "Singularity Architect (TL6)" }
];

/** Near-future solar system era ladder: orbital industrialization through deep-system fusion */
export const NEAR_FUTURE_ERAS: readonly Era[] = [
  { level: 1, name: "Pre-Industrial" },
  { level: 18, name: "Early Industrial" },
  { level: 30, name: "Atomic & Early Space" },
  { level: 42, name: "Cislunar & Orbital" },
  { level: 54, name: "Interplanetary Fusion" },
  { level: 68, name: "Deep-System Synthesis" },
  { level: 82, name: "Transhuman Core" }
];

/** Planetary-romance / Sword & Planet era ladder: canal dynasties, radium skiffs, precursor citadels */
export const SWORD_AND_PLANET_ERAS: readonly Era[] = [
  { level: 1, name: "Wasteland Tribes" },
  { level: 8, name: "Drying-Sea Clans" },
  { level: 16, name: "Bronze & Red Steel" },
  { level: 24, name: "Canal Dynasties" },
  { level: 32, name: "Radium & Sky-Barge" },
  { level: 44, name: "Precursor Citadel" },
  { level: 65, name: "Starfarer Relics" }
];

/** Cosmic Supers era ladder: street-level origins through celestial ascendance */
export const COSMIC_SUPERS_ERAS: readonly Era[] = [
  { level: 1, name: "Feral Tribes (TL0)" },
  { level: 10, name: "Industrial Underworld (TL2)" },
  { level: 24, name: "Atomic Age of Capes (TL3)" },
  { level: 34, name: "Orbital Watch (TL3+)" },
  { level: 44, name: "Interstellar Age (TL4)" },
  { level: 54, name: "Galactic Community (TL4+)" },
  { level: 66, name: "Cosmic Concord (TL5)" },
  { level: 78, name: "Post-Scarcity Transcendents (TL5+)" },
  { level: 90, name: "Celestial Ascendant (TL6)" }
];

export const DEFAULT_DEVELOPMENT = 33; // a culture's level when none is set: Commercial Revolution
export const WILDLANDS_DEVELOPMENT = 3; // foragers
export const POST_SCARCITY_DEVELOPMENT = 90; // matter-from-energy threshold (TL5+)
export const STRATIFIED_SUPPRESSED_CAP = 32; // TL2 ceiling enforced on subject worlds in a stratified regime

/** The astral ladder before the SWN-specific tier names were replaced; used to migrate saved maps */
export const LEGACY_ASTRAL_ERAS: readonly Era[] = [
  { level: 1, name: "Neolithic (TL0)" },
  { level: 6, name: "Feudal Agrarian (TL1)" },
  { level: 15, name: "Late Feudal (TL1+)" },
  { level: 24, name: "Early Industrial (TL2)" },
  { level: 34, name: "Fission & Orbital (TL3)" },
  { level: 44, name: "Interplanetary (TL3+)" },
  { level: 54, name: "Interstellar Postech (TL4)" },
  { level: 66, name: "Advanced Postech (TL4+)" },
  { level: 78, name: "Galactic Pretech (TL5)" },
  { level: 90, name: "Post-Scarcity Transhuman (TL5+)" },
  { level: 97, name: "Singularity Architect (TL6)" }
];

/** How a way of life adds to its culture's development */
export const CULTURE_TYPE_DEVELOPMENT: Record<CultureType, number> = {
  Generic: 0,
  River: 2,
  Naval: 3,
  Lake: 1,
  Highland: -2,
  Nomadic: -3,
  Hunting: -4
};

/** Whether two era ladders are the same list (level and name); a missing list counts as the reference */
export function isSameEraList(eras: readonly Era[] | undefined, reference: readonly Era[]): boolean {
  if (!eras?.length) return true;
  return (
    eras.length === reference.length &&
    eras.every((era, i) => era.level === reference[i].level && era.name === reference[i].name)
  );
}

/** A development level as a whole number inside the given band */
export function clampDevelopment(level: number, min = 1, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(level)));
}
