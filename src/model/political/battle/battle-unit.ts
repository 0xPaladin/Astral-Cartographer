import type { UnitCategory } from "@/data/roster-content";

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
}
