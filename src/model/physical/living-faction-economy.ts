// Minimal Pathfinder 1e Downtime org defaults, crew/martial classification, and legacy seed helpers.

import type { Alignment } from "@/data/culture-traits";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import type { State } from "@/model/political/states-generator";
import type { EconomyMode } from "@/types/economy";
import type {
  Faction,
  FactionAllegiance,
  FactionCategory,
  FactionHq,
  FactionOutpost,
  FactionPersonnel
} from "@/types/factions";
import { minmax } from "@/utils/number-utils";

export const SEASON_DAYS = 90;

const DEFAULT_CORRUPTION: Record<FactionCategory, number> = {
  commercial: 10,
  underworld: 16,
  martial: 10,
  religious: 8,
  political: 12,
  adventuring: 8
};

const DEFAULT_STABILITY: Record<FactionAllegiance, number> = {
  state_arm: 80,
  chartered: 75,
  autonomous: 70,
  clandestine: 60,
  hostile: 55
};

const MARTIAL_TEAMS = new Set([
  "archers",
  "cavalry",
  "cavalry_archers",
  "elite_archers",
  "elite_guards",
  "elite_soldiers",
  "guards",
  "mercenary_company",
  "brute_squad",
  "fight_club",
  "robbers",
  "soldiers"
]);

export function isMartialCrew(teamId: string): boolean {
  return MARTIAL_TEAMS.has(teamId);
}

/** The economy mode of the polity hosting a faction's HQ (kept as a display tag). */
export function effectiveFactionMode(faction: Faction): EconomyMode {
  if (typeof pack === "undefined") return "market";
  const hostStateId = faction.hq?.burgId
    ? (pack.burgs?.[faction.hq.burgId]?.state ?? 0)
    : (pack.cells?.state?.[faction.hq?.cell ?? -1] ?? 0);
  const state = pack.states?.[hostStateId || faction.patronStateId || 0];
  return state?.i ? effectiveEconomyMode(state as State) : "market";
}

export function nodeEconomyMode(node: FactionHq | FactionOutpost): EconomyMode {
  if (typeof pack === "undefined") return "market";
  const hostStateId = node.burgId ? (pack.burgs?.[node.burgId]?.state ?? 0) : (pack.cells?.state?.[node.cell] ?? 0);
  const state = pack.states?.[hostStateId || 0];
  return state?.i ? effectiveEconomyMode(state as State) : "market";
}

export function defaultFactionCorruption(category: FactionCategory, alignment: Alignment): number {
  let rate = DEFAULT_CORRUPTION[category] ?? 10;
  if (alignment === "lawful") rate -= 3;
  else if (alignment === "chaotic" || alignment === "evil") rate += 4;
  return minmax(rate, 0, 100);
}

export function defaultFactionStability(allegiance: FactionAllegiance): number {
  return DEFAULT_STABILITY[allegiance] ?? 70;
}

export function factionCorruptionOf(faction: Faction): number {
  const val = faction.corruption;
  return val !== undefined && Number.isFinite(val)
    ? minmax(val, 0, 100)
    : defaultFactionCorruption(faction.category, faction.alignment);
}

export function factionStabilityOf(faction: Faction): number {
  const val = faction.stability;
  return val !== undefined && Number.isFinite(val) ? minmax(val, 0, 100) : defaultFactionStability(faction.allegiance);
}

/** Legacy personnel seed kept for migration tests and loaded saves. */
export function factionPersonnelSeed(
  node: Pick<FactionHq, "influence" | "burgId"> & Partial<Pick<FactionOutpost, "tier">>,
  isHq: boolean,
  category: FactionCategory,
  type?: string
): FactionPersonnel {
  const influence = minmax(node.influence ?? (isHq ? 70 : 35), 0, 100) / 100;
  const guardMult = type === "dread_host" ? 2 : category === "martial" ? 1.5 : 1;
  if (isHq) {
    return {
      extraStaff: Math.round((16 + influence * 14) * (node.burgId ? 1 : 0.75)),
      extraGuards: Math.round((4 + influence * 8) * guardMult)
    };
  }
  return {
    extraStaff: 4 + (node.tier ?? 1) * 2 + Math.round(influence * 4),
    extraGuards: Math.round((2 + influence * 3) * guardMult)
  };
}

/** Ensure a node carries initialized personnel/adjustments containers for legacy migrations. */
export function seedNodeFactionPersonnel(
  node: FactionHq | FactionOutpost,
  isHq: boolean,
  category: FactionCategory,
  type?: string
): void {
  node.personnel ??= factionPersonnelSeed(node, isHq, category, type);
  node.hostAdjustments ??= {};
}
