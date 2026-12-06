import type { BattleSession } from "@/model/battle/battle";
import type { BattleType } from "@/model/political/battle/battle-rules";
import { type Battlefield, Battlefields } from "@/model/political/battle/battlefield";

/** Walls or an assault make a siege; every other interactive battle starts as a field battle. */
export function defineBattleType(session: Pick<BattleSession, "assault" | "modifiers">): BattleType {
  return session.assault || session.modifiers.walls > 0 ? "siege" : "field";
}

export function createField(type: BattleType, x: number, y: number): Battlefield {
  if (type === "naval") return Battlefields.createEmpty("sea");
  if (type === "air") return Battlefields.createEmpty("sky");
  return Battlefields.createMapField(x, y);
}
