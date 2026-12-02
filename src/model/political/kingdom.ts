// Kingmaker kingdom sheet model: CRUD on state.kingdom plus derived values.
// Read-only over pack; see docs/plans/kingdom-sheet.md. Warfare (Appendix 3) out of scope.

import type { KingdomFeatDef, SizeTier } from "@/data/kingmaker";
import {
  ABILITY_LABELS,
  ABILITY_RUINS,
  BASE_CONTROL_DC,
  GOVERNMENTS,
  KINGDOM_FEATS,
  KINGDOM_SKILLS,
  LEADERSHIP_ROLES,
  PROFICIENCY_LIMITS,
  SETTLEMENT_TYPES,
  SKILL_LABELS,
  sizeTier,
  unrestPenalty as unrestPenaltyOf
} from "@/data/kingmaker";
import { Pack } from "@/model/graph/pack-generator";
import type { Commodity, KingdomAbility, KingdomSheet, KingdomSkill, ProficiencyRank, RuinKind } from "@/types/kingdom";
import {
  provinceYield,
  scoreFromSelections,
  seededProficiencies,
  settlementsOf as seedSettlements,
  kingdomSize as seedSize,
  suggestKingdom,
  territoryOf,
  workedCommodity
} from "./kingdom-seed";

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(rank: ProficiencyRank | undefined, level: number): number {
  return rank ? level + 2 : 0;
}

/** Trained-skills cap: 6 at level 1, +1 per skill increase gate (levels 3, 5, 7…) */
export function trainedCap(sheet: KingdomSheet): number {
  return PROFICIENCY_LIMITS.maxTrainedAtLevel1 + Math.max(0, Math.floor((sheet.level - 1) / 2));
}

/** Unmet prerequisite text, or null when the feat can be taken */
export function featEligible(sheet: KingdomSheet, feat: KingdomFeatDef): string | null {
  if (feat.level > sheet.level) return `Requires kingdom level ${feat.level}`;
  if (!feat.prerequisites || feat.prerequisites === "—") return null;
  for (const part of feat.prerequisites.split(",").map(p => p.trim())) {
    const trainedSkill = part.match(/^trained in (\w+)$/i);
    if (trainedSkill) {
      const skill = (Object.keys(SKILL_LABELS) as KingdomSkill[]).find(
        candidate => SKILL_LABELS[candidate].toLowerCase() === trainedSkill[1].toLowerCase()
      );
      if (!skill) return `Requires trained in ${trainedSkill[1]}`;
      if (!sheet.proficiencies[skill]) return `Requires trained in ${SKILL_LABELS[skill]}`;
      continue;
    }
    const trainedCount = part.match(/^trained in at least (\d+) skills?$/i);
    if (trainedCount) {
      const trained = Object.keys(sheet.proficiencies).length;
      if (trained < Number(trainedCount[1])) return `Requires training in at least ${trainedCount[1]} skills`;
      continue;
    }
    const abilityScore = part.match(/^(Culture|Economy|Loyalty|Stability) (\d+)$/i);
    if (abilityScore) {
      const ability = abilityScore[1].toLowerCase() as KingdomAbility;
      if (sheet.abilities[ability] < Number(abilityScore[2]))
        return `Requires ${ABILITY_LABELS[ability]} ${abilityScore[2]}`;
    }
  }
  return null;
}

/** Status bonus from invested leadership roles whose key ability matches (+1, +2 at 8, +3 at 16) */
export function investedStatusBonus(sheet: KingdomSheet, ability: KingdomAbility): number {
  const bonus = sheet.level >= 16 ? 3 : sheet.level >= 8 ? 2 : 1;
  const invested = Object.entries(sheet.leaders).some(
    ([role, leader]) => leader?.invested && LEADERSHIP_ROLES[role as keyof typeof LEADERSHIP_ROLES].ability === ability
  );
  return invested ? bonus : 0;
}

/** What the kingdom earns each turn from its provinces, plus its upkeep baseline */
export interface KingdomIncome {
  rp: { count: number; die: string; expected: number };
  commodities: Record<Commodity, { perTurn: number; potential: number; storage: number }>;
  consumption: number;
  /** Consumption cancelled by Farmland in settlement influence */
  foodOffset: number;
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
    const { sheet: fresh, provinces } = suggestKingdom(stateId);
    sheet.provinces = Object.fromEntries(provinces.map(province => [province.id, province]));
    sheet.relations = fresh.relations ?? [];
    Pack.markChanged();
  }

  /** Edit the treasury: resource points (non-negative integer) */
  setRp(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.rp = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    Pack.markChanged();
  }

  /** Edit a commodity stockpile, clamped to the kingdom's storage cap */
  setCommodity(stateId: number, commodity: Commodity, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const cap = this.storage(stateId);
    sheet.commodities[commodity] = Math.min(cap, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
    Pack.markChanged();
  }

  /** Edit Unrest */
  setUnrest(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.unrest = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    Pack.markChanged();
  }

  /** Edit one Ruin's points and/or penalty */
  setRuin(stateId: number, kind: RuinKind, patch: { points?: number; penalty?: number }): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const ruin = sheet.ruins[kind];
    if (patch.points != null && Number.isFinite(patch.points)) ruin.points = Math.max(0, Math.floor(patch.points));
    if (patch.penalty != null && Number.isFinite(patch.penalty)) ruin.penalty = Math.max(0, Math.floor(patch.penalty));
    Pack.markChanged();
  }

  /** Edit Fame/Infamy points (max 3) */
  setFame(stateId: number, value: number): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    sheet.famePoints = Math.min(3, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
    Pack.markChanged();
  }

  /** Change charter, government, heartland or reputation; abilities recompute, the government feat swaps */
  setIdentity(
    stateId: number,
    identity: Partial<Pick<KingdomSheet, "charter" | "government" | "heartland" | "fameInfamy">>
  ): void {
    const sheet = this.get(stateId);
    if (!sheet) return;
    const oldGovernment = sheet.government;
    if (identity.charter && identity.charter !== sheet.charter) {
      sheet.charter = identity.charter;
      sheet.abilities = scoreFromSelections(sheet.charter, sheet.government!, sheet.heartland!);
    }
    if (identity.heartland && identity.heartland !== sheet.heartland) {
      sheet.heartland = identity.heartland;
      sheet.abilities = scoreFromSelections(sheet.charter!, sheet.government!, sheet.heartland);
    }
    if (identity.government && identity.government !== sheet.government) {
      sheet.government = identity.government;
      sheet.abilities = scoreFromSelections(sheet.charter!, sheet.government, sheet.heartland!);
      // swap the government's bonus feat if the old one is still the granted entry
      if (oldGovernment) {
        const oldFeat = GOVERNMENTS[oldGovernment].feat;
        const index = sheet.feats.indexOf(oldFeat);
        if (index >= 0) sheet.feats.splice(index, 1);
        if (!sheet.feats.includes(GOVERNMENTS[sheet.government].feat))
          sheet.feats.push(GOVERNMENTS[sheet.government].feat);
      }
    }
    if (identity.fameInfamy) sheet.fameInfamy = identity.fameInfamy;
    Pack.markChanged();
  }

  /** Set a skill's rank (untrained/trained). Returns an error reason, or null on success */
  setSkillRank(sheet: KingdomSheet, skill: KingdomSkill, rank: string): string | null {
    if (rank !== "untrained" && rank !== "trained") return `Unknown rank ${rank}`;
    if (rank === "untrained") {
      delete sheet.proficiencies[skill];
      Pack.markChanged();
      return null;
    }
    const trained = Object.keys(sheet.proficiencies).length;
    const cap = trainedCap(sheet);
    if (!sheet.proficiencies[skill] && trained >= cap) {
      return `At most ${cap} skills can be trained at level ${sheet.level}`;
    }
    sheet.proficiencies[skill] = "trained";
    Pack.markChanged();
    return null;
  }

  /** Add a kingdom feat if the kingdom qualifies. Returns an error reason, or null on success */
  addFeat(sheet: KingdomSheet, featId: string): string | null {
    const feat = KINGDOM_FEATS.find(candidate => candidate.id === featId);
    if (!feat) return `Unknown feat ${featId}`;
    const repeatable = featId === "kingdomAssurance" || featId === "skillTraining";
    if (!repeatable && sheet.feats.includes(featId)) return `${feat.name} is already taken`;
    const unmet = featEligible(sheet, feat);
    if (unmet) return unmet;
    sheet.feats.push(featId);
    Pack.markChanged();
    return null;
  }

  /** Remove the first entry of a feat */
  removeFeat(sheet: KingdomSheet, featId: string): void {
    const index = sheet.feats.indexOf(featId);
    if (index >= 0) {
      sheet.feats.splice(index, 1);
      Pack.markChanged();
    }
  }

  // --- derived ---

  /** Kingdom Size: the state's claimed provinces (one province = one kingdom hex) */
  size(stateId: number): number {
    return seedSize(pack.states[stateId]);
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

  /** Per-turn income: Resource Dice, Work Site commodities, Farmland offset and storage caps */
  income(stateId: number): KingdomIncome {
    const sheet = this.get(stateId);
    const storage = this.storage(stateId);
    const perTurn: Record<Commodity, number> = { food: 0, lumber: 0, luxuries: 0, ore: 0, stone: 0 };
    const potential: Record<Commodity, number> = { food: 0, lumber: 0, luxuries: 0, ore: 0, stone: 0 };
    // settlements per province: farmland feeds each burg living in its province (at least 1)
    const settlementsByProvince = new Map<number, number>();
    for (const burg of pack.burgs) {
      if (!burg || burg.removed || burg.state !== stateId) continue;
      const provinceId = pack.cells.province[burg.cell];
      settlementsByProvince.set(provinceId, (settlementsByProvince.get(provinceId) ?? 0) + 1);
    }
    let foodOffset = 0;
    for (const province of territoryOf(stateId)) {
      const stored = sheet?.provinces[province.id];
      const improvements = stored?.improvements ?? province.improvements;
      const worked = workedCommodity(province, improvements);
      if (worked) perTurn[worked] += provinceYield(province, worked);
      for (const deposit of province.deposits ?? []) {
        const commodity = deposit.commodity;
        if (commodity === "lumber" || commodity === "ore" || commodity === "stone") {
          potential[commodity] += provinceYield(province, commodity);
        }
      }
      if (improvements.includes("farmland")) {
        const provinceId = Number(province.id.split(":")[1]);
        foodOffset += Math.max(1, settlementsByProvince.get(provinceId) ?? 0);
      }
    }
    const dice = this.resourceDice(stateId);
    const sides = Number(dice.die.split("d")[1]) || 4;
    const commodities = Object.fromEntries(
      (Object.keys(perTurn) as Commodity[]).map(commodity => [
        commodity,
        { perTurn: perTurn[commodity], potential: potential[commodity], storage }
      ])
    ) as Record<Commodity, { perTurn: number; potential: number; storage: number }>;
    return {
      rp: { ...dice, expected: dice.count * ((sides + 1) / 2) },
      commodities,
      consumption: this.consumption(stateId),
      foodOffset
    };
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
