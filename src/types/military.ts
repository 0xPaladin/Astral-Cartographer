import type { GroundClass, GroundRole, SpaceClass } from "@/data/roster-content";

export type MilitaryUnit = {
  icon: string;
  name: string;
  rural: number;
  urban: number;
  crew: number;
  power: number;
  type: string;
  separate: number;
  /** Astral fleets: the ship class this branch raises. */
  spaceClass?: SpaceClass;
  /** Ground branch: the class this branch raises. */
  groundClass?: GroundClass;
  /** Ground branch: overrides the class's tactical role. */
  groundRole?: GroundRole;
  /** Ground class by development: the last entry at or below the map's development wins. */
  groundVariants?: { development: number; class: GroundClass }[];
  biomes?: number[];
  states?: number[];
  cultures?: number[];
  religions?: number[];
  goods?: number[]; // ids of the goods that equip it
};
