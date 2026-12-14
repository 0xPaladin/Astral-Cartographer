import { type BattleEra, DEFAULT_SPACE_DOCTRINE, type SpaceDoctrine } from "@/data/battle-options";
import type { BattleSession } from "@/model/battle/battle";
import type { BattleType } from "@/model/political/battle/battle-rules";
import { type Battlefield, Battlefields } from "@/model/political/battle/battlefield";

export interface FieldOptions {
  /** The sector chart is at light-year scale; its ground cannot be read at metre scale. */
  astral?: boolean;
  /** A space battle: an empty field with stars, not ground. */
  space?: boolean;
  /** Modern/future battles choose a meeting, hasty defence or urban type instead of a plain field. */
  era?: BattleEra;
  seed?: number;
}

/** Walls or an assault make a siege; modern ground otherwise picks its type from the approach. */
export function defineBattleType(
  session: Pick<BattleSession, "assault" | "modifiers">,
  options: FieldOptions = {}
): BattleType {
  if (options.astral) return "field"; // no metre-scale walls on a sector chart
  if (session.assault || session.modifiers.walls > 0) return "siege";
  if (options.era && options.era !== "medieval") {
    if (session.modifiers.defenderAmbushed) return "ambush";
    if (session.modifiers.defenderEncamped || session.modifiers.defenderTerrain) return "hastyDefence";
    return "meeting";
  }
  return "field";
}

/** The doctrine picks the space battle type; the tactical screen never asks the author for a raw type. */
export function defineSpaceType(doctrine: SpaceDoctrine = DEFAULT_SPACE_DOCTRINE): BattleType {
  return doctrine === "missile" ? "missile" : "void";
}

export function createField(type: BattleType, x: number, y: number, options: FieldOptions = {}): Battlefield {
  if (options.space || options.astral) return Battlefields.createSpace(options.seed);
  if (type === "naval") return Battlefields.createEmpty("sea");
  if (type === "air") return Battlefields.createEmpty("sky");
  return Battlefields.createMapField(x, y);
}
