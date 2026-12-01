// Kingmaker kingdom sheet model: CRUD on state.kingdom plus derived values.
// Read-only over pack; see docs/plans/kingdom-sheet.md. Warfare (Appendix 3) out of scope.

import type { SizeTier } from "@/data/kingmaker";
import {
  ABILITY_RUINS,
  BASE_CONTROL_DC,
  GOVERNMENTS,
  KINGDOM_SKILLS,
  LEADERSHIP_ROLES,
  PROFICIENCY_LIMITS,
  SETTLEMENT_TYPES,
  sizeTier,
  unrestPenalty as unrestPenaltyOf
} from "@/data/kingmaker";
import { Pack } from "@/model/graph/pack-generator";
import type { KingdomAbility, KingdomSheet, KingdomSkill, ProficiencyRank } from "@/types/kingdom";
import {
  scoreFromSelections,
  seededProficiencies,
  kingdomHexArea as seedHexArea,
  settlementsOf as seedSettlements,
  kingdomSize as seedSize,
  suggestKingdom
} from "./kingdom-seed";

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(rank: ProficiencyRank | undefined, level: number): number {
  return rank ? level + 2 : 0;
}

/** Status bonus from invested leadership roles whose key ability matches (+1, +2 at 8, +3 at 16) */
export function investedStatusBonus(sheet: KingdomSheet, ability: KingdomAbility): number {
  const bonus = sheet.level >= 16 ? 3 : sheet.level >= 8 ? 2 : 1;
  const invested = Object.entries(sheet.leaders).some(
    ([role, leader]) => leader?.invested && LEADERSHIP_ROLES[role as keyof typeof LEADERSHIP_ROLES].ability === ability
  );
  return invested ? bonus : 0;
}

class KingdomModule {
  has(stateId: number): boolean {
    return Boolean(pack.states[stateId]?.kingdom);
  }

  get(stateId: number): KingdomSheet | undefined {
    return pack.states[stateId]?.kingdom;
  }

  /** Create a sheet from FMG-derived suggestions plus user overrides */
  create(
    stateId: number,
    overrides: Partial<Pick<KingdomSheet, "name" | "charter" | "government" | "heartland" | "fameInfamy">> = {}
  ): KingdomSheet {
    const state = pack.states[stateId];
    if (!state || state.removed) throw new Error(`Cannot create a kingdom sheet for state ${stateId}`);
    const { sheet } = suggestKingdom(stateId);
    const kingdom = { ...sheet, ...overrides } as KingdomSheet;
    // identity selections drive abilities, feats and proficiencies: recompute if any were overridden
    if (overrides.charter || overrides.government || overrides.heartland) {
      kingdom.abilities = scoreFromSelections(kingdom.charter!, kingdom.government!, kingdom.heartland!);
      kingdom.feats = [GOVERNMENTS[kingdom.government!].feat];
      kingdom.proficiencies = seededProficiencies(kingdom.government!);
    }
    state.kingdom = kingdom;
    Pack.markChanged();
    return kingdom;
  }

  remove(stateId: number): void {
    const state = pack.states[stateId];
    if (state?.kingdom) {
      delete state.kingdom;
      Pack.markChanged();
    }
  }

  /** FMG-derived suggestions for the sheet, without touching the state */
  suggest(stateId: number): ReturnType<typeof suggestKingdom> {
    return suggestKingdom(stateId);
  }

  /** The state's burgs as Kingmaker settlements */
  settlementsOf(stateId: number): ReturnType<typeof seedSettlements> {
    return seedSettlements(stateId);
  }

  /** Re-derive territory and relations from the map; user-owned values (RP, Ruin, XP…) are kept */
  syncFromMap(stateId: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const { sheet: fresh, hexes } = suggestKingdom(stateId);
    sheet.hexes = Object.fromEntries(hexes.map(hex => [hex.id, hex]));
    sheet.relations = fresh.relations ?? [];
    Pack.markChanged();
  }

  // --- derived ---

  /** Kingdom Size: claimed hexes, derived from the state's area (one 12-mile hex ≈ 124.71 mi²) */
  size(stateId: number): number {
    return seedSize(pack.states[stateId]);
  }

  hexArea(): number {
    return seedHexArea();
  }

  tier(stateId: number): SizeTier {
    return sizeTier(this.size(stateId));
  }

  controlDc(stateId: number): number {
    const level = clampLevel(pack.states[stateId]?.kingdom?.level ?? 1);
    return (BASE_CONTROL_DC[level] ?? 14) + this.tier(stateId).dcMod;
  }

  resourceDice(stateId: number): { count: number; die: string } {
    const sheet = pack.states[stateId]?.kingdom;
    const level = clampLevel(sheet?.level ?? 1);
    const count = Math.max(0, level + 4 + (sheet?.bonusDice ?? 0) - (sheet?.penaltyDice ?? 0));
    return { count, die: this.tier(stateId).die };
  }

  storage(stateId: number): number {
    return this.tier(stateId).storage;
  }

  /** Settlement Consumption total (armies are out of scope); Farmland and event modifiers come later */
  consumption(stateId: number): number {
    return seedSettlements(stateId).reduce((sum, settlement) => sum + settlement.consumption, 0);
  }

  abilityMod(score: number): number {
    return abilityMod(score);
  }

  proficiencyBonus(rank: ProficiencyRank | undefined, level: number): number {
    return proficiencyBonus(rank, level);
  }

  skillModifier(sheet: KingdomSheet, skill: KingdomSkill): number {
    const ability = KINGDOM_SKILLS[skill].ability;
    const ruin = sheet.ruins[ABILITY_RUINS[ability]];
    // Unrest tiers are already signed (−1…−4); Ruin penalties are magnitudes
    return (
      abilityMod(sheet.abilities[ability]) +
      proficiencyBonus(sheet.proficiencies[skill], sheet.level) +
      investedStatusBonus(sheet, ability) -
      ruin.penalty +
      unrestPenaltyOf(sheet.unrest)
    );
  }

  /** Whether the kingdom may gain a proficiency rank at its current level */
  canGainRank(sheet: KingdomSheet, rank: ProficiencyRank): boolean {
    if (rank === "trained") return true;
    if (rank === "expert") return sheet.level >= PROFICIENCY_LIMITS.expertFrom;
    if (rank === "master") return sheet.level >= PROFICIENCY_LIMITS.masterFrom;
    return sheet.level >= PROFICIENCY_LIMITS.legendaryFrom;
  }

  /** Settlement type by real population, with its rules entry */
  settlementType(people: number): { type: keyof typeof SETTLEMENT_TYPES; consumption: number } {
    if (people <= SETTLEMENT_TYPES.village.maxPopulation)
      return { type: "village", consumption: SETTLEMENT_TYPES.village.consumption };
    if (people <= SETTLEMENT_TYPES.town.maxPopulation)
      return { type: "town", consumption: SETTLEMENT_TYPES.town.consumption };
    if (people <= SETTLEMENT_TYPES.city.maxPopulation)
      return { type: "city", consumption: SETTLEMENT_TYPES.city.consumption };
    return { type: "metropolis", consumption: SETTLEMENT_TYPES.metropolis.consumption };
  }
}

function clampLevel(level: number): number {
  return Math.min(20, Math.max(1, Math.floor(level)));
}

export const Kingdom = new KingdomModule();
