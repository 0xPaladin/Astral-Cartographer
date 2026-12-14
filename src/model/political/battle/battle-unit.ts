import type { GroundClass, GroundRole, SpaceClass, SpaceUnitStats, UnitCategory } from "@/data/roster-content";

/** What the tactical engine needs from a unit; the adapter maps rosters into this shape. */
export interface BattleUnit {
  name: string;
  type: string;
  crew: number;
  attack: number;
  defense: number;
  speed: number;
  range: number;
  morale: number;
  /** Roster category, used by the matchup table once magic lands. */
  category?: UnitCategory;
  /** Ground class and role; medieval units leave these out. */
  groundClass?: GroundClass;
  groundRole?: GroundRole;
  armor?: number;
  penetration?: number;
  suppression?: number;
  indirectRange?: number;
  rateOfFire?: number;
  antiAir?: number;
  recon?: number;
  electronicWarfare?: number;
  stealth?: number;
  ammo?: number;
  /** Space role and its tactical stats; land units leave these out. */
  spaceClass?: SpaceClass;
  spaceRole?: SpaceUnitStats["role"];
  shield?: number;
  shieldRegen?: number;
  pointDefence?: number;
  salvo?: number;
  heat?: number;
  /** Display/raising fields carried by stock military units; the engine does not read them. */
  icon?: string;
  rural?: number;
  urban?: number;
  separate?: number;
  power?: number;
}
