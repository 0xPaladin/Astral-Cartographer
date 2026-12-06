import type { BattleSession } from "@/model/battle/battle";
import type { BattleType } from "@/model/political/battle/battle-rules";
import { type Battlefield, Battlefields } from "@/model/political/battle/battlefield";

export interface FieldOptions {
  /** The sector chart is at light-year scale; its ground cannot be read at metre scale. */
  astral?: boolean;
}

/** Walls or an assault make a siege; every other interactive battle starts as a field battle. */
export function defineBattleType(
  session: Pick<BattleSession, "assault" | "modifiers">,
  options: FieldOptions = {}
): BattleType {
  if (options.astral) return "field"; // no metre-scale walls on a sector chart
  return session.assault || session.modifiers.walls > 0 ? "siege" : "field";
}

export function createField(type: BattleType, x: number, y: number, options: FieldOptions = {}): Battlefield {
  if (options.astral) return Battlefields.createEmpty("sky"); // an abstract orbital field
  if (type === "naval") return Battlefields.createEmpty("sea");
  if (type === "air") return Battlefields.createEmpty("sky");
  return Battlefields.createMapField(x, y);
}
