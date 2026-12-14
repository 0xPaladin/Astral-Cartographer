// Cover layers for ground fire: terrain, entrenchment and field works. See docs/domain/battles.md#ground-battles.

import type { BattleEra } from "@/data/battle-options";
import { COVER } from "./battle-balance";
import type { Terrain } from "./battlefield";

export const MODERN_COVER = {
  wood: 0.6,
  urban: 0.55,
  entrenchment: 0.4, // share of the losses a fully dug-in battalion still takes
  floor: 0.3
};

/** Share of incoming shots that tell on a battalion, by the ground it stands on and how well it is dug in. */
export function groundCover(
  terrain: Pick<Terrain, "wood" | "burg">,
  dugIn: number,
  era: BattleEra,
  shot: boolean
): number {
  if (era === "medieval") return shot && (terrain.wood || terrain.burg) ? COVER : 1;
  const layer = terrain.burg ? MODERN_COVER.urban : terrain.wood ? MODERN_COVER.wood : 1;
  const entrenched = 1 - Math.min(Math.max(dugIn, 0), 1) * (1 - MODERN_COVER.entrenchment);
  return Math.max(layer * entrenched, MODERN_COVER.floor);
}
